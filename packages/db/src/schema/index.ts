import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

const timestamps = {
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
};

export const adminPermissionDefinitions = sqliteTable(
  "admin_permission_definitions",
  {
    permissionKey: text("permission_key").primaryKey(),
    category: text("category").notNull(),
    label: text("label").notNull(),
    description: text("description").notNull(),
    sortOrder: integer("sort_order").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [uniqueIndex("admin_permission_definitions_sort_unique").on(table.sortOrder)],
);

export const adminRoles = sqliteTable(
  "admin_roles",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    isProtected: integer("protected", { mode: "boolean" }).notNull().default(false),
    isSystem: integer("system", { mode: "boolean" }).notNull().default(false),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    version: integer("version").notNull().default(1),
    ...timestamps,
  },
  (table) => [uniqueIndex("admin_roles_key_unique").on(table.key)],
);

export const adminRolePermissions = sqliteTable(
  "admin_role_permissions",
  {
    roleId: text("role_id")
      .notNull()
      .references(() => adminRoles.id, { onDelete: "restrict" }),
    permissionKey: text("permission_key")
      .notNull()
      .references(() => adminPermissionDefinitions.permissionKey, { onDelete: "restrict" }),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.roleId, table.permissionKey] }),
    index("admin_role_permissions_permission_idx").on(table.permissionKey, table.roleId),
  ],
);

export const adminIdentities = sqliteTable(
  "admin_identities",
  {
    id: text("id").primaryKey(),
    principalKind: text("principal_kind", { enum: ["human", "service"] }).notNull(),
    accessSubject: text("access_subject").notNull().unique(),
    normalizedEmail: text("normalized_email"),
    legacyEmail: text("email").notNull().default("service-auth@cloudflare-access.invalid"),
    displayName: text("display_name").notNull(),
    roleId: text("role_id")
      .notNull()
      .references(() => adminRoles.id, { onDelete: "restrict" }),
    legacyRole: text("role").notNull().default(""),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    version: integer("version").notNull().default(1),
    lastSeenAt: text("last_seen_at"),
    expiresAt: text("expires_at"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("admin_identities_human_email_unique")
      .on(table.normalizedEmail)
      .where(sql`${table.principalKind} = 'human'`),
    index("admin_identities_role_enabled_idx").on(table.roleId, table.enabled, table.principalKind),
    index("admin_identities_expiry_idx").on(table.expiresAt, table.enabled),
  ],
);

export const adminInvitations = sqliteTable(
  "admin_invitations",
  {
    id: text("id").primaryKey(),
    normalizedEmail: text("normalized_email").notNull(),
    displayName: text("display_name"),
    roleId: text("role_id")
      .notNull()
      .references(() => adminRoles.id, { onDelete: "restrict" }),
    status: text("status", { enum: ["pending", "accepted", "revoked", "expired"] }).notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    invitedById: text("invited_by_id")
      .notNull()
      .references(() => adminIdentities.id, { onDelete: "restrict" }),
    acceptedIdentityId: text("accepted_identity_id").references(() => adminIdentities.id, {
      onDelete: "restrict",
    }),
    expiresAt: text("expires_at").notNull(),
    acceptedAt: text("accepted_at"),
    revokedAt: text("revoked_at"),
    version: integer("version").notNull().default(1),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("admin_invitations_active_email_unique")
      .on(table.normalizedEmail)
      .where(sql`${table.status} = 'pending'`),
    index("admin_invitations_role_status_idx").on(table.roleId, table.status, table.expiresAt),
    index("admin_invitations_inviter_idx").on(table.invitedById, table.createdAt),
  ],
);

export const adminPasswordCredentials = sqliteTable("admin_password_credentials", {
  identityId: text("identity_id")
    .primaryKey()
    .references(() => adminIdentities.id, { onDelete: "restrict" }),
  passwordHash: text("password_hash").notNull(),
  passwordSalt: text("password_salt").notNull(),
  passwordIterations: integer("password_iterations").notNull(),
  passwordVersion: integer("password_version").notNull().default(1),
  mustChangePassword: integer("must_change_password", { mode: "boolean" }).notNull().default(false),
  ...timestamps,
});

export const adminSessions = sqliteTable(
  "admin_sessions",
  {
    id: text("id").primaryKey(),
    identityId: text("identity_id")
      .notNull()
      .references(() => adminIdentities.id, { onDelete: "restrict" }),
    tokenHash: text("token_hash").notNull(),
    passwordVersion: integer("password_version").notNull(),
    expiresAt: text("expires_at").notNull(),
    lastSeenAt: text("last_seen_at").notNull(),
    revokedAt: text("revoked_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("admin_sessions_token_hash_unique").on(table.tokenHash),
    index("admin_sessions_identity_active_idx").on(
      table.identityId,
      table.revokedAt,
      table.expiresAt,
    ),
    index("admin_sessions_expiry_idx").on(table.expiresAt, table.revokedAt),
  ],
);

export const adminPasswordResetTokens = sqliteTable(
  "admin_password_reset_tokens",
  {
    id: text("id").primaryKey(),
    identityId: text("identity_id")
      .notNull()
      .references(() => adminIdentities.id, { onDelete: "restrict" }),
    tokenHash: text("token_hash").notNull(),
    passwordVersion: integer("password_version").notNull(),
    expiresAt: text("expires_at").notNull(),
    usedAt: text("used_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("admin_password_reset_token_hash_unique").on(table.tokenHash),
    index("admin_password_reset_identity_idx").on(table.identityId, table.usedAt, table.expiresAt),
  ],
);

export const adminLoginThrottles = sqliteTable(
  "admin_login_throttles",
  {
    keyHash: text("key_hash").primaryKey(),
    failureCount: integer("failure_count").notNull(),
    windowStartedAt: text("window_started_at").notNull(),
    blockedUntil: text("blocked_until"),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [index("admin_login_throttles_blocked_idx").on(table.blockedUntil, table.updatedAt)],
);

export const adminServiceCredentials = sqliteTable(
  "admin_service_credentials",
  {
    id: text("id").primaryKey(),
    identityId: text("identity_id")
      .notNull()
      .references(() => adminIdentities.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    expiresAt: text("expires_at"),
    lastUsedAt: text("last_used_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("admin_service_credentials_token_hash_unique").on(table.tokenHash),
    index("admin_service_credentials_identity_idx").on(
      table.identityId,
      table.enabled,
      table.expiresAt,
    ),
  ],
);

export const products = sqliteTable(
  "products",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    optionDefinitionsJson: text("option_definitions_json").notNull().default("[]"),
    presentationJson: text("presentation_json"),
    status: text("status", { enum: ["draft", "scheduled", "published", "archived"] }).notNull(),
    seoTitle: text("seo_title").notNull().default(""),
    seoDescription: text("seo_description").notNull().default(""),
    publishedAt: text("published_at"),
    scheduledAt: text("scheduled_at"),
    version: integer("version").notNull().default(1),
    ...timestamps,
  },
  (table) => [uniqueIndex("products_slug_unique").on(table.slug)],
);

export const collections = sqliteTable(
  "collections",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    status: text("status", { enum: ["draft", "published", "archived"] }).notNull(),
    ...timestamps,
  },
  (table) => [uniqueIndex("collections_slug_unique").on(table.slug)],
);

export const storeIdentityVersions = sqliteTable(
  "store_identity_versions",
  {
    identityId: text("identity_id").notNull(),
    version: integer("version").notNull(),
    status: text("status", { enum: ["draft", "published", "archived"] }).notNull(),
    storefrontName: text("storefront_name").notNull(),
    tagline: text("tagline").notNull().default(""),
    faviconAssetId: text("favicon_asset_id"),
    socialShareAssetId: text("social_share_asset_id"),
    seoJson: text("seo_json").notNull(),
    publishedAt: text("published_at"),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.identityId, table.version] }),
    check("store_identity_versions_singleton", sql`${table.identityId} = 'identity.primary'`),
    check("store_identity_versions_version_positive", sql`${table.version} > 0`),
  ],
);

export const storeIdentityMedia = sqliteTable("store_identity_media", {
  id: text("id").primaryKey(),
  r2Key: text("r2_key").notNull().unique(),
  altText: text("alt_text").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  createdAt: text("created_at").notNull(),
});

export const themeMedia = sqliteTable("theme_media", {
  id: text("id").primaryKey(),
  r2Key: text("r2_key").notNull().unique(),
  altText: text("alt_text").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  createdAt: text("created_at").notNull(),
});

export const storeIdentityLogoAssets = sqliteTable(
  "store_identity_logo_assets",
  {
    identityId: text("identity_id").notNull(),
    identityVersion: integer("identity_version").notNull(),
    assetId: text("asset_id").notNull(),
    variant: text("variant", { enum: ["primary", "light", "dark", "compact"] }).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.identityId, table.identityVersion, table.assetId] }),
    uniqueIndex("store_identity_logo_variant_unique").on(
      table.identityId,
      table.identityVersion,
      table.variant,
    ),
  ],
);

export const policyVersions = sqliteTable(
  "policy_versions",
  {
    policyId: text("policy_id").notNull(),
    version: integer("version").notNull(),
    kind: text("kind", { enum: ["privacy", "returns", "shipping", "terms"] }).notNull(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    effectiveDate: text("effective_date").notNull(),
    sectionsJson: text("sections_json").notNull(),
    status: text("status", { enum: ["draft", "approved", "published", "archived"] }).notNull(),
    approvalDigest: text("approval_digest"),
    approvedBy: text("approved_by").references(() => adminIdentities.id, { onDelete: "restrict" }),
    approvedAt: text("approved_at"),
    approvalEnvironment: text("approval_environment", {
      enum: ["development", "staging", "production"],
    }),
    publishedAt: text("published_at"),
    ...timestamps,
  },
  (table) => [primaryKey({ columns: [table.policyId, table.version] })],
);

function contentVersionColumns() {
  return {
    version: integer("version").notNull(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull().default(""),
    sectionsJson: text("sections_json").notNull(),
    seoJson: text("seo_json").notNull(),
    status: text("status", { enum: ["draft", "published", "archived"] }).notNull(),
    publishedAt: text("published_at"),
    ...timestamps,
  };
}

export const contentPageVersions = sqliteTable(
  "content_page_versions",
  { pageId: text("page_id").notNull(), ...contentVersionColumns() },
  (table) => [primaryKey({ columns: [table.pageId, table.version] })],
);

export const contentArticleVersions = sqliteTable(
  "content_article_versions",
  {
    articleId: text("article_id").notNull(),
    coverAssetId: text("cover_asset_id"),
    ...contentVersionColumns(),
  },
  (table) => [primaryKey({ columns: [table.articleId, table.version] })],
);

export const contentRouteRedirects = sqliteTable(
  "content_route_redirects",
  {
    environment: text("environment", {
      enum: ["development", "staging", "production"],
    }).notNull(),
    fromPath: text("from_path").notNull(),
    toPath: text("to_path").notNull(),
    contentKind: text("content_kind", { enum: ["page", "article"] }).notNull(),
    contentId: text("content_id").notNull(),
    contentVersion: integer("content_version").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.environment, table.fromPath] }),
    index("content_route_redirect_target_lookup").on(
      table.contentKind,
      table.contentId,
      table.contentVersion,
      table.environment,
    ),
  ],
);

export const navigationMenuVersions = sqliteTable(
  "navigation_menu_versions",
  {
    menuId: text("menu_id").notNull(),
    version: integer("version").notNull(),
    placement: text("placement", { enum: ["header", "footer"] }).notNull(),
    status: text("status", { enum: ["draft", "published", "archived"] }).notNull(),
    publishedAt: text("published_at"),
    ...timestamps,
  },
  (table) => [primaryKey({ columns: [table.menuId, table.version] })],
);

export const navigationItems = sqliteTable(
  "navigation_items",
  {
    menuId: text("menu_id").notNull(),
    menuVersion: integer("menu_version").notNull(),
    itemId: text("item_id").notNull(),
    parentItemId: text("parent_item_id"),
    position: integer("position").notNull(),
    label: text("label").notNull(),
    targetJson: text("target_json").notNull(),
  },
  (table) => [primaryKey({ columns: [table.menuId, table.menuVersion, table.itemId] })],
);

export const navigationPolicyReferences = sqliteTable(
  "navigation_policy_references",
  {
    menuId: text("menu_id").notNull(),
    menuVersion: integer("menu_version").notNull(),
    itemId: text("item_id").notNull(),
    policyId: text("policy_id").notNull(),
    policyVersion: integer("policy_version").notNull(),
    environment: text("environment", {
      enum: ["development", "staging", "production"],
    }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.menuId, table.menuVersion, table.itemId] }),
    foreignKey({
      columns: [table.menuId, table.menuVersion, table.itemId],
      foreignColumns: [navigationItems.menuId, navigationItems.menuVersion, navigationItems.itemId],
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.policyId, table.policyVersion],
      foreignColumns: [policyVersions.policyId, policyVersions.version],
    }).onDelete("restrict"),
    index("navigation_policy_backlink_lookup").on(
      table.policyId,
      table.policyVersion,
      table.environment,
      table.menuId,
      table.menuVersion,
    ),
  ],
);

export const navigationPageReferences = sqliteTable(
  "navigation_page_references",
  {
    menuId: text("menu_id").notNull(),
    menuVersion: integer("menu_version").notNull(),
    itemId: text("item_id").notNull(),
    pageId: text("page_id").notNull(),
    pageVersion: integer("page_version").notNull(),
    environment: text("environment", {
      enum: ["development", "staging", "production"],
    }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.menuId, table.menuVersion, table.itemId] }),
    foreignKey({
      columns: [table.menuId, table.menuVersion, table.itemId],
      foreignColumns: [navigationItems.menuId, navigationItems.menuVersion, navigationItems.itemId],
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.pageId, table.pageVersion],
      foreignColumns: [contentPageVersions.pageId, contentPageVersions.version],
    }).onDelete("restrict"),
    index("navigation_page_backlink_lookup").on(
      table.pageId,
      table.pageVersion,
      table.environment,
      table.menuId,
      table.menuVersion,
    ),
  ],
);

export const navigationArticleReferences = sqliteTable(
  "navigation_article_references",
  {
    menuId: text("menu_id").notNull(),
    menuVersion: integer("menu_version").notNull(),
    itemId: text("item_id").notNull(),
    articleId: text("article_id").notNull(),
    articleVersion: integer("article_version").notNull(),
    environment: text("environment", {
      enum: ["development", "staging", "production"],
    }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.menuId, table.menuVersion, table.itemId] }),
    foreignKey({
      columns: [table.menuId, table.menuVersion, table.itemId],
      foreignColumns: [navigationItems.menuId, navigationItems.menuVersion, navigationItems.itemId],
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.articleId, table.articleVersion],
      foreignColumns: [contentArticleVersions.articleId, contentArticleVersions.version],
    }).onDelete("restrict"),
    index("navigation_article_backlink_lookup").on(
      table.articleId,
      table.articleVersion,
      table.environment,
      table.menuId,
      table.menuVersion,
    ),
  ],
);

export const collectionVersions = sqliteTable(
  "collection_versions",
  {
    collectionId: text("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "restrict" }),
    version: integer("version").notNull(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    coverAssetId: text("cover_asset_id"),
    seoJson: text("seo_json").notNull().default("{}"),
    status: text("status", { enum: ["draft", "published", "archived"] }).notNull(),
    redirectFromSlug: text("redirect_from_slug"),
    publishedAt: text("published_at"),
    ...timestamps,
  },
  (table) => [
    primaryKey({ columns: [table.collectionId, table.version] }),
    check("collection_versions_version_positive", sql`${table.version} > 0`),
  ],
);

export const collectionRouteRedirects = sqliteTable(
  "collection_route_redirects",
  {
    environment: text("environment", {
      enum: ["development", "staging", "production"],
    }).notNull(),
    fromPath: text("from_path").notNull(),
    toPath: text("to_path").notNull(),
    collectionId: text("collection_id").notNull(),
    collectionVersion: integer("collection_version").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.environment, table.fromPath] }),
    foreignKey({
      columns: [table.collectionId, table.collectionVersion],
      foreignColumns: [collectionVersions.collectionId, collectionVersions.version],
    }).onDelete("restrict"),
    index("collection_route_redirects_target_lookup").on(
      table.collectionId,
      table.collectionVersion,
      table.environment,
    ),
  ],
);

export const collectionMemberships = sqliteTable(
  "collection_memberships",
  {
    collectionId: text("collection_id").notNull(),
    collectionVersion: integer("collection_version").notNull(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.collectionId, table.collectionVersion, table.productId] }),
    uniqueIndex("collection_memberships_position_unique").on(
      table.collectionId,
      table.collectionVersion,
      table.position,
    ),
    index("collection_memberships_product_lookup").on(
      table.productId,
      table.collectionId,
      table.collectionVersion,
      table.position,
    ),
  ],
);

export const navigationCollectionReferences = sqliteTable(
  "navigation_collection_references",
  {
    menuId: text("menu_id").notNull(),
    menuVersion: integer("menu_version").notNull(),
    itemId: text("item_id").notNull(),
    collectionId: text("collection_id").notNull(),
    collectionVersion: integer("collection_version").notNull(),
    environment: text("environment", {
      enum: ["development", "staging", "production"],
    }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.menuId, table.menuVersion, table.itemId] }),
    foreignKey({
      columns: [table.menuId, table.menuVersion, table.itemId],
      foreignColumns: [navigationItems.menuId, navigationItems.menuVersion, navigationItems.itemId],
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.collectionId, table.collectionVersion],
      foreignColumns: [collectionVersions.collectionId, collectionVersions.version],
    }).onDelete("restrict"),
    index("navigation_collection_backlink_lookup").on(
      table.collectionId,
      table.collectionVersion,
      table.environment,
      table.menuId,
      table.menuVersion,
    ),
  ],
);

export const navigationProductReferences = sqliteTable(
  "navigation_product_references",
  {
    menuId: text("menu_id").notNull(),
    menuVersion: integer("menu_version").notNull(),
    itemId: text("item_id").notNull(),
    productId: text("product_id").notNull(),
    productVersion: integer("product_version").notNull(),
    environment: text("environment", {
      enum: ["development", "staging", "production"],
    }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.menuId, table.menuVersion, table.itemId] }),
    foreignKey({
      columns: [table.menuId, table.menuVersion, table.itemId],
      foreignColumns: [navigationItems.menuId, navigationItems.menuVersion, navigationItems.itemId],
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.productId],
      foreignColumns: [products.id],
    }).onDelete("restrict"),
    index("navigation_product_backlink_lookup").on(
      table.productId,
      table.productVersion,
      table.environment,
      table.menuId,
      table.menuVersion,
    ),
  ],
);

export const productMedia = sqliteTable(
  "product_media",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    variantId: text("variant_id"),
    r2Key: text("r2_key").notNull().unique(),
    altText: text("alt_text").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    position: integer("position").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("product_media_product_idx").on(table.productId, table.position),
    check("product_media_width_positive", sql`${table.width} > 0`),
    check("product_media_height_positive", sql`${table.height} > 0`),
  ],
);

export const productRevisions = sqliteTable(
  "product_revisions",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    baseProductVersion: integer("base_product_version").notNull(),
    basePublishedRevisionId: text("base_published_revision_id"),
    version: integer("version").notNull().default(1),
    status: text("status", { enum: ["draft", "building", "published", "failed"] }).notNull(),
    contentJson: text("content_json").notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    publishedAt: text("published_at"),
  },
  (table) => [
    uniqueIndex("product_revisions_one_open_per_product")
      .on(table.productId)
      .where(sql`${table.status} IN ('draft', 'building')`),
    index("product_revisions_published_lookup")
      .on(table.productId, table.publishedAt, table.id)
      .where(sql`${table.status} = 'published'`),
    check("product_revisions_base_version_positive", sql`${table.baseProductVersion} > 0`),
    check("product_revisions_version_positive", sql`${table.version} > 0`),
  ],
);

export const productMediaAssets = sqliteTable(
  "product_media_assets",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    r2Key: text("r2_key").notNull().unique(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("product_media_assets_product_lookup").on(table.productId, table.id)],
);

export const productReviews = sqliteTable(
  "product_reviews",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    rating: integer("rating").notNull(),
    displayName: text("display_name").notNull(),
    body: text("body").notNull(),
    consentAcceptedAt: text("consent_accepted_at"),
    status: text("status", { enum: ["pending", "approved", "rejected"] })
      .notNull()
      .default("pending"),
    submittedAt: text("submitted_at").notNull(),
    moderatedAt: text("moderated_at"),
    moderatedBy: text("moderated_by").references(() => adminIdentities.id, {
      onDelete: "restrict",
    }),
    moderationReason: text("moderation_reason"),
  },
  (table) => [
    index("product_reviews_pending_lookup").on(table.status, table.submittedAt, table.id),
    index("product_reviews_approved_product_lookup").on(
      table.productId,
      table.status,
      table.submittedAt,
      table.id,
    ),
    check("product_reviews_rating_range", sql`${table.rating} BETWEEN 1 AND 5`),
  ],
);

export const productVariants = sqliteTable(
  "product_variants",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    sku: text("sku").notNull(),
    title: text("title").notNull(),
    optionValuesJson: text("option_values_json").notNull().default("{}"),
    weightGrams: integer("weight_grams").notNull(),
    lengthMm: integer("length_mm").notNull().default(0),
    widthMm: integer("width_mm").notNull().default(0),
    heightMm: integer("height_mm").notNull().default(0),
    status: text("status", { enum: ["active", "disabled"] }).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("product_variants_sku_unique").on(table.sku),
    index("product_variants_product_idx").on(table.productId, table.status),
    check("product_variants_weight_nonnegative", sql`${table.weightGrams} >= 0`),
  ],
);

export const priceLists = sqliteTable(
  "price_lists",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    currency: text("currency").notNull(),
    status: text("status", { enum: ["draft", "active", "archived"] }).notNull(),
    startsAt: text("starts_at"),
    endsAt: text("ends_at"),
    ...timestamps,
  },
  (table) => [uniqueIndex("price_lists_code_unique").on(table.code)],
);

export const prices = sqliteTable(
  "prices",
  {
    id: text("id").primaryKey(),
    priceListId: text("price_list_id")
      .notNull()
      .references(() => priceLists.id, { onDelete: "restrict" }),
    variantId: text("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "restrict" }),
    amount: integer("amount").notNull(),
    compareAtAmount: integer("compare_at_amount"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("prices_list_variant_unique").on(table.priceListId, table.variantId),
    check("prices_amount_nonnegative", sql`${table.amount} >= 0`),
    check(
      "prices_compare_at_amount_valid",
      sql`${table.compareAtAmount} IS NULL OR (${table.compareAtAmount} >= 0 AND ${table.compareAtAmount} > ${table.amount})`,
    ),
  ],
);

export const warehouses = sqliteTable("warehouses", {
  id: text("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  createdAt: text("created_at").notNull(),
});

export const inventoryItems = sqliteTable(
  "inventory_items",
  {
    variantId: text("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "restrict" }),
    warehouseId: text("warehouse_id")
      .notNull()
      .references(() => warehouses.id, { onDelete: "restrict" }),
    onHandQuantity: integer("on_hand_quantity").notNull().default(0),
    reservedQuantity: integer("reserved_quantity").notNull().default(0),
    backorderedQuantity: integer("backordered_quantity").notNull().default(0),
    oversellLimit: integer("oversell_limit").notNull().default(0),
    version: integer("version").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.variantId, table.warehouseId] }),
    check("inventory_on_hand_nonnegative", sql`${table.onHandQuantity} >= 0`),
    check("inventory_reserved_nonnegative", sql`${table.reservedQuantity} >= 0`),
    check("inventory_backordered_nonnegative", sql`${table.backorderedQuantity} >= 0`),
    check(
      "inventory_conserved",
      sql`${table.reservedQuantity} + ${table.backorderedQuantity} <= ${table.onHandQuantity} + ${table.oversellLimit}`,
    ),
  ],
);

export const fashionStagingAcceptanceRuns = sqliteTable(
  "fashion_staging_acceptance_runs",
  {
    runId: text("run_id").primaryKey(),
    environment: text("environment", { enum: ["fashion-staging"] }).notNull(),
    owner: text("owner").notNull(),
    namespace: text("namespace").notNull().unique(),
    status: text("status", {
      enum: ["acquired", "running", "cleanup_pending", "completed", "failed"],
    }).notNull(),
    catalogReleaseId: text("catalog_release_id").notNull(),
    experienceSnapshotId: text("experience_snapshot_id").notNull(),
    artifactDigest: text("artifact_digest").notNull(),
    commitSha: text("commit_sha").notNull(),
    seedManifestDigest: text("seed_manifest_digest").notNull(),
    variantId: text("variant_id").notNull(),
    warehouseId: text("warehouse_id").notNull(),
    baselineOnHandQuantity: integer("baseline_on_hand_quantity").notNull(),
    baselineReservedQuantity: integer("baseline_reserved_quantity").notNull(),
    baselineBackorderedQuantity: integer("baseline_backordered_quantity").notNull(),
    baselineOversellLimit: integer("baseline_oversell_limit").notNull(),
    leaseExpiresAt: text("lease_expires_at").notNull(),
    journeyFailure: text("journey_failure"),
    cleanupFailure: text("cleanup_failure"),
    beforeInventoryJson: text("before_inventory_json").notNull(),
    afterInventoryJson: text("after_inventory_json"),
    retainedOrderReferencesJson: text("retained_order_references_json").notNull().default("[]"),
    cleanupStartedAt: text("cleanup_started_at"),
    completedAt: text("completed_at"),
    ...timestamps,
  },
  (table) => [
    index("fashion_staging_acceptance_status_lease_idx").on(
      table.status,
      table.leaseExpiresAt,
      table.runId,
    ),
  ],
);

export const fashionStagingCatalogMigrations = sqliteTable("fashion_staging_catalog_migrations", {
  catalogVersion: text("catalog_version").primaryKey(),
  manifestDigest: text("manifest_digest").notNull().unique(),
  catalogManifestJson: text("catalog_manifest_json").notNull(),
  iamFingerprintBefore: text("iam_fingerprint_before").notNull(),
  iamFingerprintAfter: text("iam_fingerprint_after").notNull(),
  shopperReleaseId: text("shopper_release_id").notNull().unique(),
  acceptanceReleaseId: text("acceptance_release_id").notNull().unique(),
  productCount: integer("product_count").notNull(),
  variantCount: integer("variant_count").notNull(),
  mediaCount: integer("media_count").notNull(),
  actorId: text("actor_id").notNull(),
  auditEventId: text("audit_event_id").notNull().unique(),
  createdAt: text("created_at").notNull(),
});

export const fashionStagingAcceptanceResources = sqliteTable(
  "fashion_staging_acceptance_resources",
  {
    runId: text("run_id")
      .notNull()
      .references(() => fashionStagingAcceptanceRuns.runId, { onDelete: "restrict" }),
    resourceType: text("resource_type", {
      enum: ["cart", "checkout_attempt", "reservation_group", "reservation", "order"],
    }).notNull(),
    resourceId: text("resource_id").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.runId, table.resourceType, table.resourceId] }),
    index("fashion_staging_acceptance_resource_lookup_idx").on(
      table.resourceType,
      table.resourceId,
      table.runId,
    ),
  ],
);

export const inventoryReservations = sqliteTable(
  "inventory_reservations",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id"),
    cartId: text("cart_id"),
    checkoutAttemptId: text("checkout_attempt_id"),
    variantId: text("variant_id").notNull(),
    warehouseId: text("warehouse_id").notNull(),
    quantity: integer("quantity").notNull(),
    status: text("status", {
      enum: ["active", "confirmed", "expired", "released"],
    }).notNull(),
    expiresAt: text("expires_at").notNull(),
    ...timestamps,
  },
  (table) => [
    index("inventory_reservations_expiry_idx").on(table.status, table.expiresAt),
    check("reservation_quantity_positive", sql`${table.quantity} > 0`),
  ],
);

export const carts = sqliteTable(
  "carts",
  {
    id: text("id").primaryKey(),
    publicTokenHash: text("public_token_hash").notNull().unique(),
    currency: text("currency").notNull(),
    pricingContextJson: text("pricing_context_json").notNull().default("{}"),
    promotionContextJson: text("promotion_context_json").notNull().default("{}"),
    shippingCountry: text("shipping_country"),
    shippingAddressJson: text("shipping_address_json"),
    shippingMethodId: text("shipping_method_id"),
    status: text("status", { enum: ["active", "converted", "expired"] }).notNull(),
    expiresAt: text("expires_at").notNull(),
    ...timestamps,
  },
  (table) => [index("carts_status_expiry_idx").on(table.status, table.expiresAt)],
);

export const inventoryReservationGroups = sqliteTable(
  "inventory_reservation_groups",
  {
    id: text("id").primaryKey(),
    cartId: text("cart_id").references(() => carts.id, { onDelete: "set null" }),
    idempotencyKey: text("idempotency_key").unique(),
    status: text("status", {
      enum: ["active", "confirmed", "expired", "released"],
    }).notNull(),
    expiresAt: text("expires_at").notNull(),
    ...timestamps,
  },
  (table) => [
    index("inventory_reservation_groups_expiry_idx").on(table.status, table.expiresAt, table.id),
  ],
);

export const inventoryReservationEvents = sqliteTable(
  "inventory_reservation_events",
  {
    id: text("id").primaryKey(),
    groupId: text("group_id")
      .notNull()
      .references(() => inventoryReservationGroups.id, { onDelete: "restrict" }),
    reservationId: text("reservation_id")
      .notNull()
      .references(() => inventoryReservations.id, { onDelete: "restrict" }),
    eventType: text("event_type", {
      enum: ["created", "confirmed", "expired", "released"],
    }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("inventory_reservation_events_type_unique").on(
      table.reservationId,
      table.eventType,
    ),
    index("inventory_reservation_events_group_idx").on(table.groupId, table.createdAt, table.id),
  ],
);

export const cartLines = sqliteTable(
  "cart_lines",
  {
    id: text("id").primaryKey(),
    cartId: text("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    variantId: text("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("cart_lines_cart_variant_unique").on(table.cartId, table.variantId),
    index("cart_lines_cart_idx").on(table.cartId, table.createdAt),
    check("cart_lines_quantity_positive", sql`${table.quantity} > 0`),
  ],
);

export const shippingZones = sqliteTable("shipping_zones", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  status: text("status", { enum: ["active", "disabled"] }).notNull(),
  ...timestamps,
});

export const shippingZoneCountries = sqliteTable(
  "shipping_zone_countries",
  {
    zoneId: text("zone_id")
      .notNull()
      .references(() => shippingZones.id, { onDelete: "cascade" }),
    countryCode: text("country_code").notNull(),
  },
  (table) => [primaryKey({ columns: [table.zoneId, table.countryCode] })],
);

export const shippingMethods = sqliteTable(
  "shipping_methods",
  {
    id: text("id").primaryKey(),
    zoneId: text("zone_id")
      .notNull()
      .references(() => shippingZones.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    calculationType: text("calculation_type", { enum: ["flat", "weight"] }).notNull(),
    priceAmount: integer("price_amount").notNull(),
    currency: text("currency").notNull(),
    freeThresholdAmount: integer("free_threshold_amount"),
    minWeightGrams: integer("min_weight_grams"),
    maxWeightGrams: integer("max_weight_grams"),
    status: text("status", { enum: ["active", "disabled"] }).notNull(),
    ...timestamps,
  },
  (table) => [index("shipping_methods_zone_idx").on(table.zoneId, table.status)],
);

export const checkoutAttempts = sqliteTable("checkout_attempts", {
  id: text("id").primaryKey(),
  cartId: text("cart_id")
    .notNull()
    .references(() => carts.id, { onDelete: "restrict" }),
  reservationId: text("reservation_id"),
  reservationGroupId: text("reservation_group_id"),
  provider: text("provider").notNull(),
  providerSessionId: text("provider_session_id").unique(),
  providerPaymentId: text("provider_payment_id"),
  environment: text("environment", {
    enum: ["development", "staging", "production"],
  })
    .notNull()
    .default("development"),
  testMode: integer("test_mode", { mode: "boolean" }).notNull().default(false),
  providerSessionUrl: text("provider_session_url"),
  providerStatus: text("provider_status"),
  lastProviderEventCreatedAt: text("last_provider_event_created_at"),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  currency: text("currency").notNull(),
  subtotalAmount: integer("subtotal_amount").notNull(),
  discountAmount: integer("discount_amount").notNull(),
  shippingAmount: integer("shipping_amount").notNull(),
  taxAmount: integer("tax_amount").notNull(),
  grandTotalAmount: integer("grand_total_amount").notNull(),
  shippingAddressJson: text("shipping_address_json").notNull(),
  email: text("email"),
  snapshotJson: text("snapshot_json"),
  guestAccessTokenHash: text("guest_access_token_hash"),
  guestAccessExpiresAt: text("guest_access_expires_at"),
  status: text("status", {
    enum: ["validating", "payment_pending", "completed", "failed", "expired"],
  }).notNull(),
  ...timestamps,
});

export const catalogReleases = sqliteTable(
  "catalog_releases",
  {
    id: text("id").primaryKey(),
    status: text("status", { enum: ["approved", "building", "deployed", "failed"] }).notNull(),
    manifestJson: text("manifest_json").notNull(),
    approvedBy: text("approved_by"),
    approvedAt: text("approved_at").notNull(),
    deployedAt: text("deployed_at"),
    failureCode: text("failure_code"),
    buildCorrelationId: text("build_correlation_id"),
    productId: text("product_id").references(() => products.id, { onDelete: "restrict" }),
    productRevisionId: text("product_revision_id").references(() => productRevisions.id, {
      onDelete: "restrict",
    }),
    purpose: text("purpose", { enum: ["private-preview", "public"] })
      .notNull()
      .default("public"),
    environment: text("environment", {
      enum: ["development", "staging", "production"],
    })
      .notNull()
      .default("development"),
    manifestDigest: text("manifest_digest"),
    sourceDigest: text("source_digest"),
    attestationJson: text("attestation_json"),
    attestedAt: text("attested_at"),
    candidateStatus: text("candidate_status", {
      enum: ["pending", "succeeded", "failed", "abandoned", "expired"],
    }),
    candidateFailureJson: text("candidate_failure_json"),
    candidateExpiresAt: text("candidate_expires_at"),
    ...timestamps,
  },
  (table) => [
    index("catalog_releases_build_correlation_idx").on(table.buildCorrelationId),
    index("catalog_releases_product_idx").on(table.productId, table.createdAt),
    uniqueIndex("catalog_release_private_tuple_unique")
      .on(table.environment, table.sourceDigest)
      .where(
        sql`${table.purpose} = 'private-preview' AND ${table.sourceDigest} IS NOT NULL AND ${table.candidateStatus} IN ('pending', 'succeeded', 'failed')`,
      ),
  ],
);

export const catalogReleaseSources = sqliteTable(
  "catalog_release_sources",
  {
    releaseId: text("release_id").notNull(),
    sourceKind: text("source_kind", {
      enum: ["store-identity", "policy", "product", "collection", "page", "article", "navigation"],
    }).notNull(),
    sourceId: text("source_id").notNull(),
    sourceVersion: integer("source_version").notNull(),
    sourceDigest: text("source_digest").notNull(),
    environment: text("environment", {
      enum: ["development", "staging", "production"],
    }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.releaseId, table.sourceKind, table.sourceId] }),
    index("catalog_release_sources_source_lookup").on(
      table.sourceKind,
      table.sourceId,
      table.sourceVersion,
    ),
  ],
);

export const catalogReleaseMediaLedger = sqliteTable(
  "catalog_release_media_ledger",
  {
    releaseId: text("release_id").notNull(),
    sourceKey: text("source_key").notNull(),
    frozenKey: text("frozen_key").notNull(),
    digest: text("digest").notNull(),
    byteSize: integer("byte_size").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.releaseId, table.sourceKey] })],
);

export const orders = sqliteTable(
  "orders",
  {
    id: text("id").primaryKey(),
    publicReference: text("public_reference").notNull().unique(),
    guestAccessTokenHash: text("guest_access_token_hash").notNull().unique(),
    guestAccessExpiresAt: text("guest_access_expires_at"),
    checkoutAttemptId: text("checkout_attempt_id")
      .notNull()
      .unique()
      .references(() => checkoutAttempts.id, { onDelete: "restrict" }),
    providerPaymentId: text("provider_payment_id"),
    environment: text("environment", {
      enum: ["development", "staging", "production"],
    })
      .notNull()
      .default("development"),
    testMode: integer("test_mode", { mode: "boolean" }).notNull().default(false),
    email: text("email").notNull(),
    currency: text("currency").notNull(),
    subtotalAmount: integer("subtotal_amount").notNull(),
    discountAmount: integer("discount_amount").notNull(),
    shippingAmount: integer("shipping_amount").notNull(),
    taxAmount: integer("tax_amount").notNull(),
    grandTotalAmount: integer("grand_total_amount").notNull(),
    paymentStatus: text("payment_status").notNull(),
    orderStatus: text("order_status").notNull(),
    fulfillmentStatus: text("fulfillment_status").notNull(),
    ...timestamps,
  },
  (table) => [
    index("orders_reporting_idx").on(
      table.environment,
      table.testMode,
      table.currency,
      table.createdAt,
      table.id,
    ),
  ],
);

export const orderLines = sqliteTable("order_lines", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "restrict" }),
  productId: text("product_id").notNull(),
  variantId: text("variant_id").notNull(),
  sku: text("sku").notNull(),
  productName: text("product_name").notNull(),
  variantName: text("variant_name").notNull(),
  optionValuesJson: text("option_values_json").notNull(),
  quantity: integer("quantity").notNull(),
  unitPriceAmount: integer("unit_price_amount").notNull(),
  discountAmount: integer("discount_amount").notNull(),
  taxAmount: integer("tax_amount").notNull(),
  lineTotalAmount: integer("line_total_amount").notNull(),
  currency: text("currency").notNull(),
});

export const paymentEvents = sqliteTable(
  "payment_events",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id").references(() => orders.id, { onDelete: "restrict" }),
    checkoutAttemptId: text("checkout_attempt_id").references(() => checkoutAttempts.id, {
      onDelete: "restrict",
    }),
    provider: text("provider").notNull(),
    providerEventId: text("provider_event_id").notNull(),
    type: text("type").notNull(),
    payloadHash: text("payload_hash").notNull(),
    providerCreatedAt: text("provider_created_at"),
    receivedAt: text("received_at").notNull(),
    processedAt: text("processed_at"),
    result: text("result", { enum: ["applied", "ignored", "failed"] }),
    processingAttemptCount: integer("processing_attempt_count").notNull().default(0),
    lastErrorCode: text("last_error_code"),
  },
  (table) => [
    uniqueIndex("payment_events_provider_event_unique").on(table.provider, table.providerEventId),
    index("payment_events_order_idx").on(table.orderId, table.receivedAt),
  ],
);

export const refunds = sqliteTable(
  "refunds",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    providerRefundId: text("provider_refund_id").unique(),
    idempotencyKey: text("idempotency_key").unique(),
    amount: integer("amount").notNull(),
    currency: text("currency").notNull(),
    reason: text("reason").notNull(),
    status: text("status", { enum: ["pending", "succeeded", "failed", "canceled"] }).notNull(),
    providerStatus: text("provider_status"),
    requestedBy: text("requested_by"),
    completedAt: text("completed_at"),
    ...timestamps,
  },
  (table) => [index("refunds_order_created_idx").on(table.orderId, table.createdAt, table.id)],
);

export const fulfillmentEvents = sqliteTable(
  "fulfillment_events",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    fromStatus: text("from_status").notNull(),
    toStatus: text("to_status").notNull(),
    trackingNumber: text("tracking_number"),
    carrier: text("carrier"),
    actorId: text("actor_id"),
    reason: text("reason"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("fulfillment_events_transition_unique").on(table.orderId, table.toStatus),
    index("fulfillment_events_order_idx").on(table.orderId, table.createdAt),
  ],
);

export const orderEvents = sqliteTable(
  "order_events",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    fromStatus: text("from_status").notNull(),
    toStatus: text("to_status").notNull(),
    actorId: text("actor_id"),
    reason: text("reason").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("order_events_transition_unique").on(table.orderId, table.toStatus),
    index("order_events_order_idx").on(table.orderId, table.createdAt, table.id),
  ],
);

export const refundEvents = sqliteTable(
  "refund_events",
  {
    id: text("id").primaryKey(),
    refundId: text("refund_id")
      .notNull()
      .references(() => refunds.id, { onDelete: "restrict" }),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    providerRefundId: text("provider_refund_id"),
    reason: text("reason"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("refund_events_transition_unique").on(table.refundId, table.toStatus),
    index("refund_events_refund_idx").on(table.refundId, table.createdAt, table.id),
  ],
);

export const notificationJobs = sqliteTable(
  "notification_jobs",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id").references(() => orders.id, { onDelete: "restrict" }),
    checkoutAttemptId: text("checkout_attempt_id").references(() => checkoutAttempts.id, {
      onDelete: "restrict",
    }),
    providerEventId: text("provider_event_id").references(() => paymentEvents.id, {
      onDelete: "restrict",
    }),
    kind: text("kind", { enum: ["notification", "provider_recovery"] })
      .notNull()
      .default("notification"),
    type: text("type").notNull(),
    deduplicationKey: text("deduplication_key").notNull().unique(),
    payloadJson: text("payload_json").notNull(),
    status: text("status", {
      enum: ["pending", "processing", "sent", "failed", "dead_letter"],
    }).notNull(),
    attemptCount: integer("attempt_count").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    attemptCycleCount: integer("attempt_cycle_count").notNull().default(0),
    nextAttemptAt: text("next_attempt_at"),
    claimExpiresAt: text("claim_expires_at"),
    enqueuedAt: text("enqueued_at"),
    sentAt: text("sent_at"),
    providerMessageId: text("provider_message_id"),
    deadLetteredAt: text("dead_lettered_at"),
    replayCount: integer("replay_count").notNull().default(0),
    lastErrorCode: text("last_error_code"),
    ...timestamps,
  },
  (table) => [
    index("notification_jobs_dispatch_idx").on(
      table.status,
      table.nextAttemptAt,
      table.enqueuedAt,
      table.createdAt,
    ),
    index("notification_jobs_checkout_attempt_idx").on(table.checkoutAttemptId, table.createdAt),
    index("notification_jobs_provider_event_idx").on(table.providerEventId, table.createdAt),
    index("notification_jobs_admin_invitation_delivery_idx")
      .on(table.type, table.payloadJson, table.createdAt, table.id)
      .where(sql`${table.type} = 'admin_invitation'`),
    index("notification_jobs_admin_password_reset_delivery_idx")
      .on(table.type, table.payloadJson, table.createdAt, table.id)
      .where(sql`${table.type} = 'admin_password_reset'`),
  ],
);

export const notificationAttempts = sqliteTable(
  "notification_attempts",
  {
    id: text("id").primaryKey(),
    jobId: text("job_id")
      .notNull()
      .references(() => notificationJobs.id, { onDelete: "restrict" }),
    attemptNumber: integer("attempt_number").notNull(),
    result: text("result", {
      enum: ["sent", "retryable_failure", "permanent_failure", "exhausted"],
    }).notNull(),
    errorCode: text("error_code"),
    providerMessageId: text("provider_message_id"),
    startedAt: text("started_at").notNull(),
    completedAt: text("completed_at").notNull(),
  },
  (table) => [
    uniqueIndex("notification_attempts_job_number_unique").on(table.jobId, table.attemptNumber),
    index("notification_attempts_job_idx").on(table.jobId, table.attemptNumber),
  ],
);

export const reportExports = sqliteTable(
  "report_exports",
  {
    id: text("id").primaryKey(),
    environment: text("environment", {
      enum: ["development", "staging", "production"],
    }).notNull(),
    currency: text("currency").notNull(),
    timeZone: text("time_zone").notNull(),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    queryJson: text("query_json").notNull(),
    status: text("status", {
      enum: ["pending", "processing", "ready", "failed", "expired"],
    }).notNull(),
    rowCount: integer("row_count"),
    objectKey: text("object_key").unique(),
    errorCode: text("error_code"),
    requestedBy: text("requested_by").notNull(),
    expiresAt: text("expires_at").notNull(),
    ...timestamps,
  },
  (table) => [
    index("report_exports_requester_idx").on(table.requestedBy, table.createdAt, table.id),
    index("report_exports_expiry_idx").on(table.status, table.expiresAt),
  ],
);

export const idempotencyClaims = sqliteTable(
  "idempotency_claims",
  {
    id: text("id").primaryKey(),
    scope: text("scope").notNull(),
    key: text("key").notNull(),
    requestHash: text("request_hash").notNull(),
    responseStatus: integer("response_status"),
    responseBodyJson: text("response_body_json"),
    state: text("state", { enum: ["processing", "completed", "failed"] }).notNull(),
    expiresAt: text("expires_at").notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("idempotency_scope_key_unique").on(table.scope, table.key),
    index("idempotency_expiry_idx").on(table.state, table.expiresAt),
  ],
);

export const auditEvents = sqliteTable(
  "audit_events",
  {
    id: text("id").primaryKey(),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    result: text("result").notNull(),
    reason: text("reason"),
    requestId: text("request_id"),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("audit_target_idx").on(table.targetType, table.targetId, table.createdAt)],
);

export const storefrontExperienceDrafts = sqliteTable(
  "storefront_experience_drafts",
  {
    id: text("id").primaryKey(),
    experienceId: text("experience_id").notNull(),
    themeId: text("theme_id").notNull(),
    themeVersion: text("theme_version").notNull(),
    configurationSchemaVersion: integer("configuration_schema_version").notNull(),
    presetId: text("preset_id").notNull(),
    bindingsJson: text("bindings_json").notNull(),
    overridesJson: text("overrides_json").notNull(),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by").notNull(),
    ...timestamps,
  },
  (table) => [
    index("storefront_experience_drafts_experience_idx").on(table.experienceId, table.updatedAt),
    check("storefront_experience_drafts_version_positive", sql`${table.version} > 0`),
    check(
      "storefront_experience_drafts_schema_positive",
      sql`${table.configurationSchemaVersion} > 0`,
    ),
  ],
);

export const storefrontExperienceValidations = sqliteTable(
  "storefront_experience_validations",
  {
    catalogReleaseId: text("catalog_release_id").references(() => catalogReleases.id, {
      onDelete: "restrict",
    }),
    id: text("id").primaryKey(),
    draftId: text("draft_id")
      .notNull()
      .references(() => storefrontExperienceDrafts.id, { onDelete: "restrict" }),
    draftVersion: integer("draft_version").notNull(),
    status: text("status", { enum: ["valid", "invalid"] }).notNull(),
    issuesJson: text("issues_json").notNull(),
    resolvedTemplatesJson: text("resolved_templates_json").notNull(),
    validatedBy: text("validated_by").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("storefront_experience_validations_draft_version_unique")
      .on(table.draftId, table.draftVersion)
      .where(sql`${table.catalogReleaseId} IS NULL`),
    uniqueIndex("storefront_experience_validations_draft_version_catalog_unique")
      .on(table.draftId, table.draftVersion, table.catalogReleaseId)
      .where(sql`${table.catalogReleaseId} IS NOT NULL`),
    check("storefront_experience_validations_version_positive", sql`${table.draftVersion} > 0`),
  ],
);

export const storefrontExperienceMigrations = sqliteTable(
  "storefront_experience_migrations",
  {
    id: text("id").primaryKey(),
    draftId: text("draft_id")
      .notNull()
      .references(() => storefrontExperienceDrafts.id, { onDelete: "restrict" }),
    draftVersion: integer("draft_version").notNull(),
    catalogReleaseId: text("catalog_release_id").references(() => catalogReleases.id, {
      onDelete: "restrict",
    }),
    sourceThemeVersion: text("source_theme_version").notNull(),
    sourceConfigurationSchemaVersion: integer("source_configuration_schema_version").notNull(),
    targetThemeVersion: text("target_theme_version").notNull(),
    targetConfigurationSchemaVersion: integer("target_configuration_schema_version").notNull(),
    migratedOverridesJson: text("migrated_overrides_json").notNull(),
    conflictsJson: text("conflicts_json").notNull(),
    status: text("status", { enum: ["dry_run", "approved"] }).notNull(),
    createdBy: text("created_by").notNull(),
    approvedBy: text("approved_by"),
    approvedAt: text("approved_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("storefront_experience_migrations_target_unique")
      .on(
        table.draftId,
        table.draftVersion,
        table.targetThemeVersion,
        table.targetConfigurationSchemaVersion,
      )
      .where(sql`${table.catalogReleaseId} IS NULL`),
    uniqueIndex("storefront_experience_migrations_target_catalog_unique")
      .on(
        table.draftId,
        table.draftVersion,
        table.targetThemeVersion,
        table.targetConfigurationSchemaVersion,
        table.catalogReleaseId,
      )
      .where(sql`${table.catalogReleaseId} IS NOT NULL`),
  ],
);

export const storefrontExperienceSnapshots = sqliteTable(
  "storefront_experience_snapshots",
  {
    id: text("id").primaryKey(),
    deduplicationKey: text("deduplication_key").notNull().unique(),
    experienceId: text("experience_id").notNull(),
    sourceDraftId: text("source_draft_id")
      .notNull()
      .references(() => storefrontExperienceDrafts.id, { onDelete: "restrict" }),
    sourceDraftVersion: integer("source_draft_version").notNull(),
    sourceValidationId: text("source_validation_id")
      .notNull()
      .references(() => storefrontExperienceValidations.id, { onDelete: "restrict" }),
    migrationId: text("migration_id").references(() => storefrontExperienceMigrations.id, {
      onDelete: "restrict",
    }),
    kind: text("kind", { enum: ["preview", "approved"] }).notNull(),
    themeId: text("theme_id").notNull(),
    themeVersion: text("theme_version").notNull(),
    configurationSchemaVersion: integer("configuration_schema_version").notNull(),
    snapshotJson: text("snapshot_json").notNull(),
    contentDigest: text("content_digest"),
    createdBy: text("created_by").notNull(),
    approvedBy: text("approved_by"),
    approvedAt: text("approved_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("storefront_experience_snapshots_experience_idx").on(table.experienceId, table.createdAt),
  ],
);

export const storefrontPublications = sqliteTable(
  "storefront_publications",
  {
    id: text("id").primaryKey(),
    environment: text("environment", { enum: ["development", "staging", "production"] }).notNull(),
    catalogReleaseId: text("catalog_release_id")
      .notNull()
      .references(() => catalogReleases.id, { onDelete: "restrict" }),
    snapshotId: text("snapshot_id")
      .notNull()
      .references(() => storefrontExperienceSnapshots.id, { onDelete: "restrict" }),
    identityJson: text("identity_json").notNull(),
    operation: text("operation", { enum: ["publish", "rollback"] }).notNull(),
    status: text("status", {
      enum: ["queued", "building", "succeeded", "failed", "unresolved"],
    }).notNull(),
    expectedActivePublicationId: text("expected_active_publication_id").references(
      (): AnySQLiteColumn => storefrontPublications.id,
      { onDelete: "restrict" },
    ),
    rollbackOf: text("rollback_of").references((): AnySQLiteColumn => storefrontPublications.id, {
      onDelete: "restrict",
    }),
    restoreWorkerVersionId: text("restore_worker_version_id"),
    createdBy: text("created_by")
      .notNull()
      .references(() => adminIdentities.id, { onDelete: "restrict" }),
    reason: text("reason").notNull(),
    correlationId: text("correlation_id"),
    failureCode: text("failure_code"),
    runId: text("run_id"),
    runAttempt: integer("run_attempt"),
    sourceCommit: text("source_commit"),
    receiptJson: text("receipt_json"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("storefront_publications_one_pending_environment")
      .on(table.environment)
      .where(sql`${table.status} IN ('queued', 'building', 'unresolved')`),
    index("storefront_publications_catalog_activation").on(
      table.catalogReleaseId,
      table.environment,
      table.status,
    ),
    index("storefront_publications_snapshot_history").on(table.snapshotId, table.createdAt),
  ],
);

export const storefrontActivePublications = sqliteTable("storefront_active_publications", {
  environment: text("environment", { enum: ["development", "staging", "production"] }).primaryKey(),
  publicationId: text("publication_id")
    .notNull()
    .references(() => storefrontPublications.id, { onDelete: "restrict" }),
  updatedAt: text("updated_at").notNull(),
});

export const fashionStagingOperatorRuns = sqliteTable(
  "fashion_staging_operator_runs",
  {
    runId: text("run_id").primaryKey(),
    environment: text("environment", { enum: ["fashion-staging"] }).notNull(),
    repository: text("repository").notNull(),
    workflowRunId: text("workflow_run_id").notNull(),
    workflowRunAttempt: integer("workflow_run_attempt").notNull(),
    status: text("status", {
      enum: ["awaiting_operator", "approved", "rejected", "canceled", "expired", "consumed"],
    }).notNull(),
    candidateSha: text("candidate_sha").notNull(),
    harnessSha: text("harness_sha").notNull(),
    harnessManifestDigest: text("harness_manifest_digest").notNull(),
    contractTestDigest: text("contract_test_digest").notNull(),
    runManifestDigest: text("run_manifest_digest").notNull().unique(),
    u12ReadinessDigest: text("u12_readiness_digest").notNull(),
    u12SnapshotId: text("u12_snapshot_id")
      .notNull()
      .references(() => storefrontExperienceSnapshots.id, { onDelete: "restrict" }),
    catalogReleaseId: text("catalog_release_id")
      .notNull()
      .references(() => catalogReleases.id, { onDelete: "restrict" }),
    sourceDraftId: text("source_draft_id")
      .notNull()
      .references(() => storefrontExperienceDrafts.id, { onDelete: "restrict" }),
    workingDraftId: text("working_draft_id")
      .notNull()
      .references(() => storefrontExperienceDrafts.id, { onDelete: "restrict" }),
    expiresAt: text("expires_at").notNull(),
    successorSnapshotId: text("successor_snapshot_id").references(
      () => storefrontExperienceSnapshots.id,
      { onDelete: "restrict" },
    ),
    successorContentDigest: text("successor_content_digest"),
    approvalAuditId: text("approval_audit_id").references(() => auditEvents.id, {
      onDelete: "restrict",
    }),
    operatorIdentityId: text("operator_identity_id").references(() => adminIdentities.id, {
      onDelete: "restrict",
    }),
    approvedAt: text("approved_at"),
    consumedAt: text("consumed_at"),
    ...timestamps,
  },
  (table) => [
    index("fashion_staging_operator_working_draft_idx").on(
      table.workingDraftId,
      table.status,
      table.expiresAt,
    ),
  ],
);

export const storefrontPreviewBuilds = sqliteTable(
  "storefront_preview_builds",
  {
    id: text("id").primaryKey(),
    snapshotId: text("snapshot_id")
      .notNull()
      .references(() => storefrontExperienceSnapshots.id, { onDelete: "restrict" }),
    catalogReleaseId: text("catalog_release_id").references(() => catalogReleases.id, {
      onDelete: "restrict",
    }),
    experienceVersion: integer("experience_version"),
    themeId: text("theme_id"),
    themeVersion: text("theme_version"),
    platformContractVersion: text("platform_contract_version"),
    mediaOriginsJson: text("media_origins_json"),
    attempt: integer("attempt").notNull(),
    status: text("status", {
      enum: ["pending", "building", "deployed", "failed", "expired"],
    }).notNull(),
    correlationId: text("correlation_id"),
    artifactDigest: text("artifact_digest"),
    artifactPrefix: text("artifact_prefix"),
    failureCode: text("failure_code"),
    expiresAt: text("expires_at"),
    completedAt: text("completed_at"),
    cleanedAt: text("cleaned_at"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("storefront_preview_builds_snapshot_attempt_unique").on(
      table.snapshotId,
      table.attempt,
    ),
    index("storefront_preview_builds_cleanup_idx").on(table.status, table.expiresAt),
    index("storefront_preview_builds_input_identity_idx").on(
      table.snapshotId,
      table.catalogReleaseId,
      table.experienceVersion,
      table.themeId,
      table.themeVersion,
      table.platformContractVersion,
    ),
  ],
);

export const storefrontPreviewGrants = sqliteTable(
  "storefront_preview_grants",
  {
    id: text("id").primaryKey(),
    snapshotId: text("snapshot_id")
      .notNull()
      .references(() => storefrontExperienceSnapshots.id, { onDelete: "restrict" }),
    buildId: text("build_id")
      .notNull()
      .references(() => storefrontPreviewBuilds.id, { onDelete: "restrict" }),
    grantDigest: text("grant_digest").notNull().unique(),
    origin: text("origin").notNull(),
    expiresAt: text("expires_at").notNull(),
    redeemedAt: text("redeemed_at"),
    revokedAt: text("revoked_at"),
    createdBy: text("created_by").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("storefront_preview_grants_expiry_idx").on(table.expiresAt, table.redeemedAt),
    index("storefront_preview_grants_snapshot_revocation_idx").on(
      table.snapshotId,
      table.revokedAt,
    ),
  ],
);

export const storefrontPreviewSessions = sqliteTable(
  "storefront_preview_sessions",
  {
    id: text("id").primaryKey(),
    snapshotId: text("snapshot_id")
      .notNull()
      .references(() => storefrontExperienceSnapshots.id, { onDelete: "restrict" }),
    buildId: text("build_id")
      .notNull()
      .references(() => storefrontPreviewBuilds.id, { onDelete: "restrict" }),
    sessionDigest: text("session_digest").notNull().unique(),
    origin: text("origin").notNull(),
    expiresAt: text("expires_at").notNull(),
    revokedAt: text("revoked_at"),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    index("storefront_preview_sessions_expiry_idx").on(table.expiresAt),
    index("storefront_preview_sessions_snapshot_revocation_idx").on(
      table.snapshotId,
      table.revokedAt,
    ),
  ],
);

// Commerce analytics keeps minute aggregates and identity associations, never
// persistent per-visit payloads. Migration 0039 owns the atomic insert trigger.
export const trafficCollection = sqliteTable("traffic_collection", {
  environment: text("environment").primaryKey(),
  startedAt: text("started_at").notNull(),
});

export const trafficPvBuckets = sqliteTable(
  "traffic_pv_buckets",
  {
    environment: text("environment").notNull(),
    bucket: text("bucket").notNull(),
    productId: text("product_id").notNull().default(""),
    pageViews: integer("page_views").notNull(),
    releaseId: text("release_id").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.environment, table.bucket, table.productId] }),
    index("traffic_pv_product_window").on(table.environment, table.productId, table.bucket),
    check("traffic_pv_nonnegative", sql`${table.pageViews} >= 0`),
  ],
);

export const trafficUvBuckets = sqliteTable(
  "traffic_uv_buckets",
  {
    environment: text("environment").notNull(),
    bucket: text("bucket").notNull(),
    visitorDigest: text("visitor_digest").notNull(),
  },
  (table) => [primaryKey({ columns: [table.environment, table.bucket, table.visitorDigest] })],
);

export const trafficEventDedup = sqliteTable(
  "traffic_event_dedup",
  {
    environment: text("environment").notNull(),
    visitorDigest: text("visitor_digest").notNull(),
    eventId: text("event_id").notNull(),
    bucket: text("bucket").notNull(),
    productId: text("product_id").notNull().default(""),
    releaseId: text("release_id").notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.environment, table.visitorDigest, table.eventId] }),
    index("traffic_event_dedup_expiry").on(table.expiresAt),
  ],
);
