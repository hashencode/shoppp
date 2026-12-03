import type { Context } from "hono";
import type { ApiEnvironment } from "../http/context";
import { ApiError } from "../http/errors";
import {
  currentStoreEditorCatalog,
  editorCatalogReadKinds,
} from "../publishing/candidate-releases";
import { getCanonicalDeployedCatalogRelease } from "./catalog-resources";
import { frozenContact, storefrontEditorDraftContext } from "./service";

type Session = {
  id: string;
  nonce: string;
  draft_id: string;
  actor_id: string;
  catalog_release_id: string | null;
  store_read_scope: string | null;
  expires_at: string;
};
async function storeChoices(
  db: D1Database,
  catalog: Awaited<ReturnType<typeof currentStoreEditorCatalog>>,
) {
  const productImages = new Map(catalog.products.map(({ id, media }) => [id, media[0]?.src]));
  const mediaById = new Map(
    catalog.products.flatMap((product) =>
      product.media.map((image) => [image.id, image.src] as const),
    ),
  );
  const collectionCovers = catalog.collections.length
    ? (
        await db
          .prepare(
            `SELECT collection_id, cover_asset_id FROM collection_versions
          WHERE status = 'published' AND cover_asset_id IS NOT NULL
            AND collection_id IN (SELECT value FROM json_each(?))`,
          )
          .bind(JSON.stringify(catalog.collections.map((collection) => collection.id)))
          .all<{ collection_id: string; cover_asset_id: string }>()
      ).results
    : [];
  const covers = new Map(
    collectionCovers.map(({ collection_id, cover_asset_id }) => [
      collection_id,
      mediaById.get(cover_asset_id),
    ]),
  );
  return {
    hasStoreIdentity: catalog.identity.version > 0,
    menus: catalog.navigation.map(({ id, placement }) => ({ id, placement })),
    resources: [
      ...catalog.products.map(({ id, name, slug }) => ({
        id,
        kind: "product",
        label: name,
        path: `/products/${slug}`,
        thumbnail: productImages.get(id),
      })),
      ...catalog.collections.map(({ id, name, slug, productIds }) => ({
        id,
        kind: "collection",
        label: name,
        path: `/collections/${slug}`,
        thumbnail:
          covers.get(id) ??
          productIds.map((productId) => productImages.get(productId)).find(Boolean),
      })),
      ...catalog.content.map(({ id, kind, slug, title, route, payload }) => ({
        id: kind === "policy" ? `policy.${slug}` : id,
        kind,
        label: title,
        path: route,
        thumbnail: mediaById.get(
          payload.coverAssetId ??
            payload.sections.find((section: { kind: string }) => section.kind === "image")?.assetId,
        ),
      })),
    ],
  };
}

export async function createEditorSession(
  context: Context<ApiEnvironment>,
  draftId: string,
  catalogReleaseId?: string,
) {
  await storefrontEditorDraftContext(context.env.DB, draftId);
  const id = crypto.randomUUID(),
    nonce = crypto.randomUUID();
  let store;
  if (catalogReleaseId) {
    await getCanonicalDeployedCatalogRelease(context.env.DB, catalogReleaseId, {
      allowPrivateCandidate: true,
      environment: context.env.ENVIRONMENT,
      principalKind: context.get("principal").principalKind,
    });
  } else {
    store = await storeChoices(context.env.DB, await currentStoreEditorCatalog(context, id));
  }
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 10 * 60_000).toISOString();
  const result = await context.env.DB.prepare(
    `INSERT INTO storefront_editor_sessions
    (id, nonce, draft_id, actor_id, catalog_release_id, store_read_scope, created_at, expires_at)
    SELECT ?, ?, id, ?, ?, ?, ?, ? FROM storefront_experience_drafts WHERE id = ? AND removed_at IS NULL`,
  )
    .bind(
      id,
      nonce,
      context.get("principal").id,
      catalogReleaseId ?? null,
      catalogReleaseId ? null : editorCatalogReadKinds(context).join(","),
      now.toISOString(),
      expiresAt,
      draftId,
    )
    .run();
  if (result.meta.changes !== 1)
    throw new ApiError(
      404,
      "storefront_editor_session_unavailable",
      "Reload the draft before opening the editor preview.",
    );
  return {
    id,
    nonce,
    expiresAt,
    catalogReleaseId: catalogReleaseId ?? null,
    ...(store && { store }),
  };
}

export async function editorSessionRecord(context: Context<ApiEnvironment>, id: string) {
  const session = await context.env.DB.prepare(
    `SELECT session.* FROM storefront_editor_sessions session
    JOIN storefront_experience_drafts draft ON draft.id = session.draft_id
    WHERE session.id = ? AND session.actor_id = ? AND session.expires_at > ? AND draft.removed_at IS NULL`,
  )
    .bind(id, context.get("principal").id, new Date().toISOString())
    .first<Session>();
  if (!session)
    throw new ApiError(
      404,
      "storefront_editor_session_unavailable",
      "The editor preview session expired. Reconnect to continue editing.",
    );
  if (
    session.catalog_release_id === null &&
    session.store_read_scope !== editorCatalogReadKinds(context).join(",")
  )
    throw new ApiError(
      403,
      "storefront_editor_access_changed",
      "Your access changed. Reconnect the editor preview.",
    );
  return session;
}

export async function editorSessionContext(context: Context<ApiEnvironment>, session: Session) {
  return {
    id: session.id,
    nonce: session.nonce,
    expiresAt: session.expires_at,
    ...(await storefrontEditorDraftContext(context.env.DB, session.draft_id)),
    ...(session.catalog_release_id === null && { dataSource: "store" }),
    release:
      session.catalog_release_id === null
        ? await currentStoreEditorCatalog(context, session.id)
        : await getCanonicalDeployedCatalogRelease(context.env.DB, session.catalog_release_id, {
            allowPrivateCandidate: true,
            environment: context.env.ENVIRONMENT,
            principalKind: context.get("principal").principalKind,
          }),
    contact: await frozenContact(context),
  };
}
