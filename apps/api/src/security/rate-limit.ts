import type { Context } from "hono";

import type { ApiEnvironment } from "../http/context";
import { ApiError } from "../http/errors";

export interface RateLimiter {
  limit(input: { key: string }): Promise<{ success: boolean }>;
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function actorKey(context: Context<ApiEnvironment>): Promise<string> {
  const clientIp = context.req.header("cf-connecting-ip")?.trim();
  const credential = clientIp || context.req.header("authorization") || "anonymous";
  return sha256(credential);
}

export async function enforceCheckoutRateLimit(
  context: Context<ApiEnvironment>,
  limiter: RateLimiter | undefined,
): Promise<void> {
  if (!limiter) {
    if (context.env.ENVIRONMENT !== "development") {
      throw new ApiError(503, "checkout_rate_limit_unavailable", "Checkout is temporarily unavailable.");
    }
    return;
  }
  const result = await limiter.limit({ key: `checkout:${await actorKey(context)}` });
  if (!result.success) {
    context.header("Retry-After", "60");
    throw new ApiError(
      429,
      "checkout_rate_limited",
      "Too many checkout attempts. Wait before trying again.",
    );
  }
}

export async function enforceAnalyticsRateLimit(
  context: Context<ApiEnvironment>,
  limiter: RateLimiter | undefined,
): Promise<void> {
  if (!limiter) {
    if (context.env.ENVIRONMENT !== "development") {
      throw new ApiError(
        503,
        "analytics_rate_limit_unavailable",
        "Analytics submission is temporarily unavailable.",
      );
    }
    return;
  }
  const result = await limiter.limit({ key: `analytics:${await actorKey(context)}` });
  if (!result.success) {
    context.header("Retry-After", "60");
    throw new ApiError(
      429,
      "analytics_rate_limited",
      "Too many analytics events. Wait before trying again.",
    );
  }
}

export async function enforceReviewRateLimit(
  context: Context<ApiEnvironment>,
  limiter: RateLimiter | undefined,
): Promise<void> {
  if (!limiter) {
    if (context.env.ENVIRONMENT !== "development") {
      throw new ApiError(503, "review_rate_limit_unavailable", "Review submission is unavailable.");
    }
    return;
  }
  const result = await limiter.limit({ key: `reviews:${await actorKey(context)}` });
  if (!result.success) {
    context.header("Retry-After", "60");
    throw new ApiError(429, "review_rate_limited", "Too many reviews. Wait before trying again.");
  }
}
