import {
  analyticsProductPathSchema,
  analyticsStorefrontOriginSchema,
  canonicalCatalogReleaseSchema,
  catalogReleaseV3Schema,
  type CanonicalCatalogRelease,
  type CatalogReleaseV3,
} from "@shoppp/contracts";

import type { ApiBindings } from "../http/context";

export type PublicRelease = CanonicalCatalogRelease | CatalogReleaseV3;

/** Select the current release before looking for a product: older routes are not live links. */
export async function getPublicRelease(
  env: ApiBindings,
  releaseId?: string,
): Promise<PublicRelease | null> {
  const row = await env.DB.prepare(
    `SELECT cr.id,
            cr.manifest_json,
            EXISTS (
              SELECT 1 FROM storefront_publications p
               WHERE p.catalog_release_id = cr.id
                 AND p.environment = ?
                 AND p.status = 'succeeded'
            ) AS activated_publication
       FROM catalog_releases cr
      WHERE cr.status = 'deployed'
        AND cr.environment = ?
        AND cr.deployed_at IS NOT NULL
        AND (
          cr.purpose = 'public'
          OR EXISTS (
            SELECT 1 FROM storefront_publications p
             WHERE p.catalog_release_id = cr.id
               AND p.environment = ?
               AND p.status = 'succeeded'
          )
        )
        ${releaseId === undefined ? "" : "AND cr.id = ?"}
      ORDER BY cr.deployed_at DESC, cr.id DESC LIMIT 1`,
  )
    .bind(
      ...(releaseId === undefined
        ? [env.ENVIRONMENT, env.ENVIRONMENT, env.ENVIRONMENT]
        : [env.ENVIRONMENT, env.ENVIRONMENT, env.ENVIRONMENT, releaseId]),
    )
    .first<{ activated_publication: number; id: string; manifest_json: string }>();
  if (!row) return null;
  let value: unknown;
  try {
    value = JSON.parse(row.manifest_json);
  } catch {
    return null;
  }
  const parsed = catalogReleaseV3Schema.or(canonicalCatalogReleaseSchema).safeParse(value);
  if (!parsed.success || parsed.data.releaseId !== row.id) return null;
  const release = parsed.data;
  if (
    release.schemaVersion === 3 &&
    (release.environment !== env.ENVIRONMENT ||
      (release.purpose !== "public" && row.activated_publication !== 1))
  )
    return null;
  return release;
}

export function publicStorefrontOrigin(env: ApiBindings): string | null {
  const parsed = analyticsStorefrontOriginSchema.safeParse(env.STOREFRONT_ORIGIN);
  return parsed.success ? parsed.data : null;
}

export function publicProductPath(release: PublicRelease | null, productId: string): string | null {
  const product = release?.products.find((item) => item.id === productId);
  if (!product || product.status !== "published") return null;
  const parsed = analyticsProductPathSchema.safeParse(`/products/${product.slug}`);
  return parsed.success && release!.routes.includes(parsed.data) ? parsed.data : null;
}

export function publicProductName(release: PublicRelease | null, productId: string): string | null {
  return release?.products.find((item) => item.id === productId)?.name ?? null;
}
