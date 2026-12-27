import type { MiddlewareHandler } from "hono";

import type { ApiEnvironment } from "../http/context";
import { ApiError } from "../http/errors";

export interface IdempotencyOptions {
  /** Encrypt cached response payload when AUTH_TOKEN_SECRET is configured (e.g. token-minting endpoints). */
  readonly sensitive?: boolean;
  /** Retention window in milliseconds (default 24h; sensitive endpoints default to 15m). */
  readonly ttlMs?: number;
}

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1_000;
const SENSITIVE_TTL_MS = 15 * 60 * 1_000;

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`shoppp-idempotency-v1:${secret}`),
  );
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

async function encodeCachedBody(
  body: string,
  secret: string | undefined,
  sensitive: boolean,
): Promise<string | null> {
  if (!sensitive) return body;
  if (!secret || secret.length < 32) return null;
  const key = await deriveAesKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { iv, name: "AES-GCM" },
    key,
    new TextEncoder().encode(body),
  );
  return JSON.stringify({
    __shoppp_enc_v1: true,
    ct: toBase64(new Uint8Array(encrypted)),
    iv: toBase64(iv),
  });
}

async function decodeCachedBody(
  stored: string,
  secret: string | undefined,
): Promise<string | null> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return null;
  }
  if (
    parsed &&
    typeof parsed === "object" &&
    "__shoppp_enc_v1" in parsed &&
    (parsed as { __shoppp_enc_v1?: unknown }).__shoppp_enc_v1 === true
  ) {
    if (!secret || secret.length < 32) return null;
    const record = parsed as { ct?: unknown; iv?: unknown };
    if (typeof record.ct !== "string" || typeof record.iv !== "string") return null;
    try {
      const key = await deriveAesKey(secret);
      const iv = fromBase64(record.iv);
      const ct = fromBase64(record.ct);
      const plain = await crypto.subtle.decrypt(
        { iv: iv as BufferSource, name: "AES-GCM" },
        key,
        ct as BufferSource,
      );
      return new TextDecoder().decode(plain);
    } catch {
      return null;
    }
  }
  return stored;
}

export async function cleanupExpiredIdempotencyClaims(
  db: D1Database,
  now = new Date().toISOString(),
): Promise<number> {
  const result = await db
    .prepare(
      `DELETE FROM idempotency_claims
        WHERE id IN (
          SELECT id FROM idempotency_claims
           WHERE state IN ('processing', 'completed', 'failed') AND expires_at <= ?
           LIMIT 500
        )`,
    )
    .bind(now)
    .run();
  return result.meta.changes ?? 0;
}

export function idempotency(
  scope: string,
  options: IdempotencyOptions = {},
): MiddlewareHandler<ApiEnvironment> {
  const sensitive = options.sensitive === true;
  const ttlMs = options.ttlMs ?? (sensitive ? SENSITIVE_TTL_MS : DEFAULT_TTL_MS);

  return async (context, next) => {
    const key = context.req.header("Idempotency-Key");
    if (!key || key.length < 16 || key.length > 160) {
      throw new ApiError(
        400,
        "invalid_idempotency_key",
        "A 16-160 character Idempotency-Key is required.",
      );
    }
    const body = await context.req.raw.clone().text();
    const principal = context.var.principal;
    const credential =
      (principal ? `principal:${principal.subject}` : undefined) ??
      context.req.header("authorization") ??
      (context.req.header("cf-connecting-ip")
        ? `ip:${context.req.header("cf-connecting-ip")}`
        : undefined) ??
      "anonymous";
    const requestHash = await sha256(
      `${context.req.method}:${context.req.path}:${credential}:${body}`,
    );
    const claimId = crypto.randomUUID();
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + ttlMs).toISOString();

    const tryClaim = () =>
      context.env.DB.prepare(
        `INSERT OR IGNORE INTO idempotency_claims
           (id, scope, key, request_hash, state, expires_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'processing', ?, ?, ?)`,
      )
        .bind(claimId, scope, key, requestHash, expiresAt, nowIso, nowIso)
        .run();

    let inserted = await tryClaim();

    if (inserted.meta.changes === 0) {
      // Remove an expired claim if present and retry acquiring once.
      const purged = await context.env.DB.prepare(
        "DELETE FROM idempotency_claims WHERE scope = ? AND key = ? AND expires_at <= ?",
      )
        .bind(scope, key, nowIso)
        .run();
      if ((purged.meta.changes ?? 0) > 0) {
        inserted = await tryClaim();
      }
    }

    if (inserted.meta.changes === 0) {
      const existing = await context.env.DB.prepare(
        "SELECT request_hash, response_status, response_body_json, state, expires_at FROM idempotency_claims WHERE scope = ? AND key = ?",
      )
        .bind(scope, key)
        .first<{
          expires_at: string;
          request_hash: string;
          response_body_json: string | null;
          response_status: number | null;
          state: string;
        }>();
      if (!existing || existing.expires_at <= nowIso) {
        throw new ApiError(409, "idempotency_unavailable", "Idempotency claim is unavailable.");
      }
      if (existing.request_hash !== requestHash) {
        throw new ApiError(
          409,
          "idempotency_payload_mismatch",
          "This idempotency key was already used with a different request.",
        );
      }
      if (
        existing.state === "completed" &&
        existing.response_status !== null &&
        existing.response_body_json !== null
      ) {
        const replayedBody = await decodeCachedBody(
          existing.response_body_json,
          context.env.AUTH_TOKEN_SECRET,
        );
        if (replayedBody === null) {
          throw new ApiError(409, "idempotency_unavailable", "Idempotency claim is unavailable.");
        }
        context.res = new Response(replayedBody, {
          headers: {
            "Cache-Control": "private, no-store",
            "Content-Type": "application/json",
          },
          status: existing.response_status,
        });
        return;
      }
      throw new ApiError(
        409,
        "idempotency_in_progress",
        "A request with this idempotency key is still processing.",
      );
    }

    try {
      await next();
    } catch (error) {
      await context.env.DB.prepare("DELETE FROM idempotency_claims WHERE id = ?")
        .bind(claimId)
        .run()
        .catch(() => {});
      throw error;
    }

    const status = context.res.status;
    if (
      status === 401 ||
      status === 403 ||
      status === 429 ||
      status === 500 ||
      status === 502 ||
      status === 504
    ) {
      await context.env.DB.prepare("DELETE FROM idempotency_claims WHERE id = ?")
        .bind(claimId)
        .run();
      return;
    }

    const responseBody = await context.res.clone().text();
    let validJson = false;
    if (responseBody.length > 0) {
      try {
        JSON.parse(responseBody);
        validJson = true;
      } catch {
        validJson = false;
      }
    }
    if (!validJson) {
      await context.env.DB.prepare("DELETE FROM idempotency_claims WHERE id = ?")
        .bind(claimId)
        .run();
      return;
    }

    const storedBody = await encodeCachedBody(
      responseBody,
      context.env.AUTH_TOKEN_SECRET,
      sensitive,
    );
    if (storedBody === null) {
      await context.env.DB.prepare("DELETE FROM idempotency_claims WHERE id = ?")
        .bind(claimId)
        .run();
      return;
    }
    await context.env.DB.prepare(
      `UPDATE idempotency_claims
         SET response_status = ?, response_body_json = ?, state = 'completed', updated_at = ?
         WHERE id = ?`,
    )
      .bind(status, storedBody, new Date().toISOString(), claimId)
      .run();
  };
}
