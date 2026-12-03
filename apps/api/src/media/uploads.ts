import type { Context } from "hono";
import { catalogAssetKeySchema } from "@shoppp/contracts";

import type { ApiEnvironment } from "../http/context";
import { ApiError } from "../http/errors";
import { prepareAuditEvent, recordAuditEvent } from "../iam/audit";
import { actorTypeForPrincipal, requirePermission } from "../iam/permissions";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

function localMediaNotFound(): ApiError {
  return new ApiError(404, "local_media_not_found", "The local media object was not found.");
}

export async function serveLocalCatalogMedia(context: Context<ApiEnvironment>): Promise<Response> {
  if (context.env.ENVIRONMENT !== "development") throw localMediaNotFound();

  let key: string;
  try {
    key = decodeURIComponent(context.req.path.slice("/media/".length));
  } catch {
    throw localMediaNotFound();
  }
  if (
    !catalogAssetKeySchema.safeParse(key).success &&
    !/^catalog-release-media\/sha256\/[0-9a-f]{64}$/.test(key)
  )
    throw localMediaNotFound();

  const object = await context.env.MEDIA.get(key);
  if (!object) throw localMediaNotFound();

  const headers = new Headers({
    "Cache-Control": "public, max-age=0, must-revalidate",
    ETag: object.httpEtag,
  });
  object.writeHttpMetadata(headers);
  return new Response(object.body, { headers });
}

export async function uploadCatalogMedia(context: Context<ApiEnvironment>) {
  const key = decodeURIComponent(context.req.path.slice("/admin/media/".length));
  await requirePermission(context, "catalog.write", {
    id: key,
    type: "media",
  });
  if (
    !key.startsWith("catalog/") ||
    key.startsWith("catalog/store-identity/") ||
    key.startsWith("catalog/theme-media/") ||
    key.includes("..")
  ) {
    throw new ApiError(422, "unsafe_media_key", "Media keys must use the catalog/ prefix.");
  }
  const contentType = context.req.header("Content-Type")?.split(";")[0]?.trim() ?? "";
  if (!ALLOWED_TYPES.has(contentType)) {
    throw new ApiError(415, "unsupported_media_type", "Only JPEG, PNG, WebP, and GIF are allowed.");
  }
  const declaredSize = Number(context.req.header("Content-Length") ?? "0");
  if (!Number.isFinite(declaredSize) || declaredSize < 1) {
    throw new ApiError(422, "invalid_media_size", "A valid Content-Length is required.");
  }
  if (declaredSize > MAX_MEDIA_BYTES) {
    throw new ApiError(413, "media_too_large", "Catalog media must not exceed 10 MiB.");
  }
  const body = await context.req.arrayBuffer();
  if (body.byteLength !== declaredSize) {
    throw new ApiError(422, "media_size_mismatch", "Content-Length does not match the upload.");
  }
  await context.env.MEDIA.put(key, body, {
    httpMetadata: { contentType },
    customMetadata: { uploadedBy: context.get("principal").id },
  });
  const principal = context.get("principal");
  await recordAuditEvent(context.env.DB, {
    action: "catalog.media.upload",
    actorId: principal.id,
    actorType: actorTypeForPrincipal(principal),
    id: crypto.randomUUID(),
    metadata: { contentType, size: body.byteLength },
    requestId: context.get("requestId"),
    result: "succeeded",
    targetId: key,
    targetType: "media",
  });
  return { key, size: body.byteLength };
}

export async function uploadStoreIdentityMedia(context: Context<ApiEnvironment>) {
  await requirePermission(context, "identity.write", { type: "identity_media" });
  return uploadLibraryImage(context, "identity");
}

export async function uploadThemeMedia(context: Context<ApiEnvironment>) {
  await requirePermission(context, "themes.write", { type: "storefront_media" });
  return uploadLibraryImage(context, "theme");
}

async function uploadLibraryImage(context: Context<ApiEnvironment>, owner: "theme" | "identity") {
  const principal = context.get("principal");
  const alt = context.req.query("name")?.trim();
  const width = Number(context.req.query("width"));
  const height = Number(context.req.query("height"));
  if (
    !alt ||
    alt.length > 300 ||
    ![width, height].every((value) => Number.isInteger(value) && value >= 1 && value <= 16_384)
  ) {
    throw new ApiError(
      422,
      "invalid_brand_image",
      "Choose an image up to 16,384 pixels on each side.",
    );
  }
  const size = Number(context.req.header("Content-Length") ?? "0");
  if (!Number.isInteger(size) || size < 1 || size > MAX_MEDIA_BYTES) {
    throw new ApiError(413, "invalid_brand_image_size", "Choose an image under 10 MiB.");
  }
  const bytes = new Uint8Array(await context.req.arrayBuffer());
  if (bytes.byteLength !== size)
    throw new ApiError(422, "media_size_mismatch", "Upload the image again.");
  const signature = (offset: number, text: string) =>
    [...text].every((char, i) => bytes[offset + i] === char.charCodeAt(0));
  const contentType = context.req.header("Content-Type")?.split(";")[0]?.trim();
  const recognized =
    (contentType === "image/png" && signature(0, "\x89PNG\r\n\x1a\n")) ||
    (contentType === "image/jpeg" && signature(0, "\xff\xd8\xff")) ||
    (contentType === "image/webp" && signature(0, "RIFF") && signature(8, "WEBP")) ||
    (contentType === "image/gif" && (signature(0, "GIF87a") || signature(0, "GIF89a")));
  if (!recognized) {
    throw new ApiError(415, "unsupported_brand_image", "Choose a PNG, JPEG, WebP, or GIF image.");
  }
  const id = `${owner === "theme" ? "theme" : "brand"}.${crypto.randomUUID()}`;
  const key = `catalog/${owner === "theme" ? "theme-media" : "store-identity"}/${id}.${contentType!.split("/")[1]}`;
  const { DB, MEDIA } = context.env;
  await MEDIA.put(key, bytes, { httpMetadata: { contentType } });
  try {
    await DB.batch([
      DB.prepare(
        `INSERT INTO ${owner === "theme" ? "theme_media" : "store_identity_media"} (id, r2_key, alt_text, width, height, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(id, key, alt, width, height, new Date().toISOString()),
      prepareAuditEvent(DB, {
        action: owner === "theme" ? "themes.media.upload" : "identity.media.upload",
        actorId: principal.id,
        actorType: actorTypeForPrincipal(principal),
        id: crypto.randomUUID(),
        metadata: { contentType, size },
        requestId: context.get("requestId"),
        result: "succeeded",
        targetId: id,
        targetType: owner === "theme" ? "storefront_media" : "identity_media",
      }),
    ]);
  } catch (error) {
    await MEDIA.delete(key);
    throw error;
  }
  const origin = context.env.MEDIA_PUBLIC_ORIGIN.replace(/\/+$/, "");
  return { id, alt, width, height, key, productName: "", src: `${origin}/${key}` };
}
