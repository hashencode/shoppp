import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import * as z from "zod";

import {
  addCartLineRequestSchema,
  adminAccountActivationRequestSchema,
  adminInvitationListQuerySchema,
  adminListQuerySchema,
  adminPasswordChangeRequestSchema,
  adminPasswordLoginRequestSchema,
  adminPasswordResetConfirmRequestSchema,
  adminPasswordResetRequestSchema,
  adminUserListQuerySchema,
  approveStorefrontExperienceDraftRequestSchema,
  approveStorefrontExperienceMigrationRequestSchema,
  auditQuerySchema,
  cancelOrderRequestSchema,
  catalogAvailabilityRequestSchema,
  catalogBuildResultSchema,
  collectionListQuerySchema,
  collectionWriteRequestSchema,
  optionalAuditReasonSchema,
  submitProductReviewSchema,
  moderateProductReviewSchema,
  moneySchema,
  createCartRequestSchema,
  createInventoryReservationRequestSchema,
  createPrivacyRequestSchema,
  privacyRequestListQuerySchema,
  createStorefrontExperienceBuildRequestSchema,
  createStorefrontExperienceDraftRequestSchema,
  createStorefrontExperienceSuccessorRequestSchema,
  createStorefrontPreviewGrantRequestSchema,
  checkoutRequestSchema,
  commerceFunnelEventSchema,
  createAdminInvitationRequestSchema,
  createAdminRoleRequestSchema,
  fulfillmentTransitionRequestSchema,
  inventoryAdjustmentRequestSchema,
  reportExportRequestSchema,
  reportingQuerySchema,
  trafficEventSchema,
  trafficIdentityRequestSchema,
  trafficQuerySchema,
  productSalesQuerySchema,
  replayNotificationJobRequestSchema,
  resendAdminInvitationRequestSchema,
  revokeAdminInvitationRequestSchema,
  refundRequestSchema,
  shippingEstimateRequestSchema,
  shippingQuoteRequestSchema,
  publicRuntimeConfigurationSchema,
  redeemStorefrontPreviewGrantRequestSchema,
  revokeStorefrontPreviewAccessRequestSchema,
  resolveStorefrontExperienceDraftRequestSchema,
  publicIdSchema,
  updateCartLineRequestSchema,
  updateAdminRoleRequestSchema,
  updateAdminUserRequestSchema,
  updateStorefrontExperienceDraftRequestSchema,
  storefrontExperienceBlockCommandRequestSchema,
  updateLaunchConfigurationRequestSchema,
  updateContactSettingsRequestSchema,
  updateStoreIdentityRequestSchema,
  createPolicyRequestSchema,
  updatePolicyRequestSchema,
  policyTransitionRequestSchema,
  upsertShippingZoneRequestSchema,
  validateStorefrontExperienceDraftRequestSchema,
  storefrontExperienceBuildResultSchema,
  storefrontExperienceMigrationDryRunRequestSchema,
  storefrontResourceKindSchema,
  contentArticleWriteRequestSchema,
  contentListQuerySchema,
  contentPageWriteRequestSchema,
  contentTransitionRequestSchema,
  navigationMenuWriteRequestSchema,
  navigationTransitionRequestSchema,
  storefrontPublicationRequestSchema,
  storefrontPublicationRollbackSchema,
  storefrontPublicationCallbackSchema,
} from "@shoppp/contracts";

import {
  createStorefrontPublication,
  getActiveStorefrontPublication,
  getStorefrontLibraryHistory,
  getStorefrontPublication,
  getStorefrontPublicationBuildManifest,
  getStorefrontPublicationContext,
  recordStorefrontPublicationResult,
  requirePublicationHuman,
  rollbackStorefrontPublication,
} from "../publishing/storefront-publications";

import {
  addCartLine,
  createCart,
  quoteCart,
  removeCartLine,
  requireCart,
  estimateCartShipping,
  setCartShipping,
  updateCartLine,
} from "../cart/service";
import {
  createProduct,
  getProduct,
  listProductTags,
  listProducts,
  updateProduct,
  updateProductOptionDefinitions,
  updateProductPresentation,
} from "../catalog/products";
import {
  createCollection,
  getCollection,
  listCollections,
  updateCollection,
} from "../catalog/collections";
import { getCatalogAvailability, getLiveProduct, getLiveProductById } from "../catalog/public";
import {
  getProductReview,
  listPendingProductReviews,
  moderateProductReview,
  submitProductReview,
} from "../catalog/reviews";
import {
  getPublishedProductRevisions,
  previewPublishedProductRevision,
  stagePublishedProductRevision,
} from "../catalog/published-revisions";
import {
  productDraftSchema,
  productUpdateSchema,
  productOptionDefinitionsInputSchema,
  productPresentationInputSchema,
  publishedProductRevisionInputSchema,
  publishedProductReleaseInputSchema,
  publicationSchema,
} from "../catalog/schemas";
import { transitionOrderFulfillment } from "../fulfillment/transitions";
import { listAuditEvents } from "../iam/audit";
import { createAdminRole, getAdminRole, listAdminRoles, updateAdminRole } from "../iam/admin-roles";
import { getAdminUser, listAdminUsers, updateAdminUser } from "../iam/admin-users";
import {
  createAdminInvitation,
  listAdminInvitations,
  resendAdminInvitation,
  revokeAdminInvitation,
} from "../iam/invitations";
import { requirePermission } from "../iam/permissions";
import { createEditorSession, editorSessionRecord, editorSessionContext } from "../storefront-experience/editor-sessions";
import { applyDraftLibraryAction } from "../storefront-experience/draft-library";
import { storefrontDraftLibraryActionSchema } from "@shoppp/contracts";
import { getSetupGuide } from "../settings/setup-guide";
import { getSetupGuideDestinations } from "../settings/setup-guide-destinations";
import { getContactSettings, updateContactSettings } from "../settings/contact-profile";
import { getStoreIdentity, updateStoreIdentity } from "../settings/store-identity";
import {
  approvePolicy,
  archivePolicy,
  createPolicy,
  listPolicies,
  publishPolicy,
  reviewPolicy,
  updatePolicy,
} from "../content/policies";
import {
  archivePage,
  createPage,
  getPage,
  listPages,
  publishPage,
  updatePage,
} from "../content/pages";
import {
  archiveArticle,
  createArticle,
  getArticle,
  listArticles,
  publishArticle,
  updateArticle,
} from "../content/articles";
import {
  getNavigationMenu,
  listNavigationResources,
  saveNavigationMenu,
  transitionNavigationMenu,
  type NavigationPlacement,
} from "../storefront/navigation";
import {
  activateAdminAccount,
  changePassword,
  confirmPasswordReset,
  loginWithPassword,
  logoutPasswordSession,
  requestPasswordReset,
} from "../iam/password-auth";
import { adjustInventory, getInventoryHistory, listInventory } from "../inventory/adjustments";
import { createCartReservation } from "../inventory/reservations";
import { serveLocalCatalogMedia, uploadCatalogMedia, uploadStoreIdentityMedia, uploadThemeMedia } from "../media/uploads";
import { catalogMediaUrl, listCatalogMedia } from "../media/library";
import {
  getCanonicalDeployedCatalogRelease,
  listStorefrontCatalogResources,
  listStorefrontCatalogReleases,
  storefrontDestinationsForRelease,
} from "../storefront-experience/catalog-resources";
import { adminAuthentication, type TestIdentityVerifier } from "../middleware/auth";
import { adminOriginProtection, isAllowedAdminBrowserOrigin } from "../middleware/admin-origin";
import { idempotency } from "../middleware/idempotency";
import { parseJson } from "../middleware/validation";
import { getGuestOrderAccess } from "../orders/guest-access";
import { cancelOrder } from "../orders/cancel";
import { getOrderDetail, listOrders } from "../orders/queries";
import { PaymentProviderError, type PaymentProvider } from "../payments/port";
import { createHostedCheckout } from "../payments/session";
import {
  createStripePaymentProvider,
  type StripeTestSettlementProvider,
} from "../payments/stripe-adapter";
import { processPaymentWebhook } from "../payments/webhook";
import {
  createPrivacyRequest,
  downloadPrivacyExport,
  listPrivacyRequests,
} from "../privacy/service";
import { refundOrder } from "../refunds/service";
import {
  listNotificationJobs,
  NotificationRecoveryError,
  replayNotificationJob,
} from "../recovery/notification-jobs";
import { createReportExport, downloadReportExport, getReportExport } from "../reporting/export";
import { getRevenueReport, listReportOrders } from "../reporting/order-metrics";
import { getProductSalesReport } from "../reporting/product-ranking";
import { getTrafficReport } from "../reporting/traffic";
import { initializeTraffic, recordTraffic } from "../analytics/service";
import { protectTraffic } from "../analytics/protection";
import type { RateLimiter } from "../security/rate-limit";
import { protectCheckoutSubmission, protectReviewSubmission } from "../security/public-submission";
import { safeRequestId } from "../security/redaction";
import type { TurnstileVerifier } from "../security/turnstile";
import { getOperationalHealth } from "../observability/health";
import { observeCommerceEvent, observeRequest } from "../observability/logger";
import { protectAnalyticsSubmission } from "../security/public-analytics";
import {
  getLaunchConfiguration,
  readLaunchConfiguration,
  updateLaunchConfiguration,
} from "../settings/launch-configuration";
import { listShippingZones, upsertShippingZone } from "../shipping/settings";
import {
  createPreviewToken,
  defaultBuildTrigger,
  publishProduct,
  publishPublishedProductRevision,
  recordCatalogBuildResult,
  type BuildTrigger,
} from "../publishing/releases";
import {
  abandonPrivateCatalogCandidate,
  assertCatalogReleaseLifecycle,
  buildPrivateCatalogCandidate,
  getPrivateCatalogCandidate,
  getPrivateCatalogCandidateStatus,
  type CatalogCandidateFreezeEvent,
} from "../publishing/candidate-releases";
import {
  assertManualFashionPreparationNamespace,
  defaultExperienceBuildTrigger,
  getStorefrontExperienceBuild,
  getStorefrontExperienceBuildManifest,
  getStorefrontExperienceBuildManifestByBuild,
  getLatestStorefrontExperiencePreview,
  manualFashionPreparationBuildTrigger,
  recordStorefrontExperienceBuildResult,
  triggerStorefrontExperienceBuild,
  type ExperienceBuildTrigger,
} from "../storefront-experience/build";
import {
  authorizeStorefrontPreviewSession,
  createStorefrontPreviewGrant,
  redeemStorefrontPreviewGrant,
  requirePreviewServiceCredential,
  revokeStorefrontPreviewAccess,
} from "../storefront-experience/preview";
import {
  approveStorefrontExperienceDraft,
  approveStorefrontExperienceMigration,
  assertStorefrontThemePackageActivatable,
  createStorefrontExperienceDraft,
  createStorefrontExperienceSuccessor,
  createStorefrontExperiencePreviewSnapshot,
  dryRunStorefrontExperienceMigration,
  getStorefrontExperienceDraft,
  storefrontEditorDraftContext,
  getStorefrontExperienceSnapshot,
  listStorefrontExperienceDrafts,
  listStorefrontThemes,
  updateStorefrontExperienceDraft,
  applyStorefrontExperienceBlockCommand,
  validateStorefrontExperienceDraft,
  draftThemeMediaKeys,
  type StorefrontExperienceServiceOptions,
} from "../storefront-experience/service";
import {
  acquireFashionStagingAcceptance,
  cleanupFashionStagingAcceptance,
  reconcileAbandonedFashionStagingAcceptance,
  recordFashionStagingJourneyFailure,
  registerFashionStagingResource,
  settleFashionStagingTestPayment,
  startFashionStagingAcceptance,
} from "../testing/fashion-staging";
import {
  assertFashionStagingCatalogActivationBuild,
  closeFashionStagingCatalogReset,
  FASHION_STAGING_CATALOG_RESET_TARGET,
  getFashionStagingCatalogPreflight,
  getFashionStagingCatalogResumableActivation,
  getFashionStagingCatalogTerminalActivation,
  isFashionStagingCatalogResetClosed,
  prepareFashionStagingCatalogActivation,
  preflightFashionStagingCatalogMedia,
  resetFashionStagingCatalog,
  verifyFashionStagingCatalog,
} from "../testing/fashion-staging-catalog";
import {
  consumeFashionStagingOperatorRun,
  createFashionStagingOperatorRun,
  getFashionStagingOperatorRun,
  getFashionStagingOperatorRunForDraft,
  rejectFashionStagingOperatorRun,
  supersedeFashionStagingOperatorRun,
} from "../testing/fashion-staging-operator";
import type { ApiEnvironment } from "./context";
import { ApiError, errorEnvelope } from "./errors";
import { assertEnvironmentIsolation } from "./environment";

export interface CreateAppOptions {
  readonly catalogCandidateBeforeCommit?: () => Promise<void>;
  readonly catalogCandidateFreezeHook?: (event: CatalogCandidateFreezeEvent) => Promise<void>;
  readonly testIdentityVerifier?: TestIdentityVerifier;
  readonly analyticsRateLimiter?: RateLimiter;
  readonly buildManifestToken?: string;
  readonly buildTrigger?: BuildTrigger;
  readonly experienceBuildTrigger?: ExperienceBuildTrigger;
  readonly fashionCatalogResetReviewedPayloadDigest?: string;
  readonly fashionTestSettlementProvider?: StripeTestSettlementProvider;
  readonly navigationTransitionBeforeCommit?: () => Promise<void>;
  readonly storefrontExperienceServiceOptions?: StorefrontExperienceServiceOptions;
  readonly previewTokenSecret?: string;
  readonly paymentProvider?: PaymentProvider;
  readonly checkoutRateLimiter?: RateLimiter;
  readonly reviewRateLimiter?: RateLimiter;
  readonly exposePasswordResetToken?: boolean;
  readonly passwordResetSecret?: string;
  readonly turnstileRequired?: boolean;
  readonly turnstileVerifier?: TurnstileVerifier;
}

async function requireCatalogReleaseRead(
  context: Context<ApiEnvironment>,
  catalogReleaseId: string,
): Promise<void> {
  await requirePermission(context, "catalog.read", {
    id: catalogReleaseId,
    type: "catalog_release",
  });
  const release = await context.env.DB.prepare("SELECT purpose FROM catalog_releases WHERE id = ?")
    .bind(catalogReleaseId)
    .first<{ purpose: "private-preview" | "public" }>();
  if (release?.purpose !== "private-preview") return;
  if (context.get("principal").principalKind !== "human") {
    throw new ApiError(
      403,
      "human_principal_required",
      "Private candidates require a human operator.",
    );
  }
  for (const permission of [
    "identity.read",
    "policies.read",
    "content.read",
    "navigation.read",
    "settings.read",
  ] as const) {
    await requirePermission(context, permission, {
      id: catalogReleaseId,
      type: "catalog_release_candidate",
    });
  }
}

function requireAdminBrowserOrigin(context: Context<ApiEnvironment>): void {
  if (
    !isAllowedAdminBrowserOrigin(
      context.env,
      context.req.header("Origin"),
      context.req.header("Sec-Fetch-Site"),
    )
  ) {
    throw new ApiError(403, "admin_origin_denied", "The admin request origin is not allowed.");
  }
}

function passwordResetSecret(context: Context<ApiEnvironment>, options: CreateAppOptions): string {
  const secret = options.passwordResetSecret ?? context.env.AUTH_TOKEN_SECRET;
  if (!secret || secret.length < 32) {
    throw new ApiError(
      500,
      "admin_auth_not_configured",
      "Administrator authentication is not configured.",
    );
  }
  return secret;
}

function adminSessionData(context: Context<ApiEnvironment>) {
  const principal = context.get("principal");
  return {
    displayName: principal.displayName,
    environment:
      context.env.ENVIRONMENT === "production" ? ("production" as const) : ("test" as const),
    identityId: principal.id,
    permissions: principal.permissions,
    principalKind: principal.principalKind,
    role: principal.role,
    ...(principal.principalKind === "human"
      ? { email: principal.email }
      : { serviceName: principal.serviceName }),
  };
}

const compatibleAddCartLineRequestSchema = addCartLineRequestSchema.extend({
  expectedUnitPrice: moneySchema.optional(),
});
const legacyCartAcknowledgementRequestSchema = z.strictObject({
  codes: z.array(z.string().min(1)).min(1).max(100),
});

const notificationJobQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    query: z.string().trim().min(1).max(160).optional(),
    status: z.enum(["pending", "processing", "sent", "failed", "dead_letter"]).optional(),
    type: z
      .enum([
        "order_receipt",
        "payment_failed",
        "cancellation",
        "refund",
        "shipment",
        "payment_reconciliation",
        "admin_invitation",
        "admin_password_reset",
      ])
      .optional(),
  })
  .strict();
const reportOrderQuerySchema = reportingQuerySchema
  .extend({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    query: z.string().trim().max(160).optional(),
  })
  .strict();
const storefrontPreviewContextQuerySchema = z
  .object({
    catalogReleaseId: z.string().trim().min(1).max(160).optional(),
    includeProgress: z.literal("1").optional(),
    draftVersion: z.coerce.number().int().positive(),
  })
  .strict();
const stableIdentifierSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/);
const fashionAcceptanceAcquireSchema = z
  .object({
    artifactDigest: z.string().regex(/^[a-f0-9]{64}$/),
    catalogReleaseId: stableIdentifierSchema,
    commitSha: z.string().regex(/^[a-f0-9]{40}$/),
    experienceSnapshotId: stableIdentifierSchema,
    leaseMinutes: z.number().int().min(5).max(240).optional(),
    minimumSellableQuantity: z.number().int().positive().optional(),
    owner: stableIdentifierSchema,
    runId: stableIdentifierSchema,
    seedManifestDigest: z.string().regex(/^[a-f0-9]{64}$/),
    variantId: stableIdentifierSchema,
    warehouseId: stableIdentifierSchema,
  })
  .strict();
const fashionAcceptanceOwnerSchema = z.object({ owner: stableIdentifierSchema }).strict();
const fashionAcceptanceResourceSchema = fashionAcceptanceOwnerSchema
  .extend({
    resourceId: stableIdentifierSchema,
    resourceType: z.enum(["cart", "checkout_attempt", "order", "reservation", "reservation_group"]),
  })
  .strict();
const fashionAcceptanceFailureSchema = fashionAcceptanceOwnerSchema
  .extend({ failure: z.string().trim().min(1).max(500) })
  .strict();
const fashionAcceptanceSettlementSchema = fashionAcceptanceOwnerSchema
  .extend({ checkoutAttemptId: stableIdentifierSchema })
  .strict();
const fashionOperatorRunSchema = z
  .object({
    candidateSha: z.string().regex(/^[a-f0-9]{40}$/),
    catalogReleaseId: stableIdentifierSchema,
    contractTestDigest: z.string().regex(/^[a-f0-9]{64}$/),
    expiresAt: z.string().datetime({ offset: false }),
    harnessManifestDigest: z.string().regex(/^[a-f0-9]{64}$/),
    harnessSha: z.string().regex(/^[a-f0-9]{40}$/),
    repository: z.literal("hashencode/shoppp"),
    runId: stableIdentifierSchema,
    runManifestDigest: z.string().regex(/^[a-f0-9]{64}$/),
    sourceDraftId: stableIdentifierSchema,
    u12ReadinessDigest: z.string().regex(/^[a-f0-9]{64}$/),
    u12SnapshotId: stableIdentifierSchema,
    workflowRunAttempt: z.number().int().positive(),
    workflowRunId: z.string().regex(/^[1-9][0-9]*$/),
  })
  .strict();
const fashionOperatorRunConsumeSchema = z
  .object({
    approvalAuditId: stableIdentifierSchema,
    successorSnapshotId: stableIdentifierSchema,
  })
  .strict();
const fashionOperatorRunRejectSchema = z
  .object({ reason: z.string().trim().min(3).max(500) })
  .strict();
const fashionOperatorRunSupersedeSchema = fashionOperatorRunRejectSchema
  .extend({ replacementHarnessSha: z.string().regex(/^[a-f0-9]{40}$/) })
  .strict();

function validatedQuery<Schema extends z.ZodType>(
  context: Context<ApiEnvironment>,
  schema: Schema,
): z.infer<Schema> {
  const parsed = schema.safeParse(context.req.query());
  if (!parsed.success) {
    throw new ApiError(
      422,
      "validation_failed",
      "Request validation failed.",
      parsed.error.issues.map((issue) => ({
        message: issue.message,
        path: issue.path.map(String),
      })),
    );
  }
  return parsed.data;
}

function requireBuildCredential(
  context: Context<ApiEnvironment>,
  configuredToken: string | undefined,
): void {
  if (!configuredToken || configuredToken.length < 32) {
    throw new ApiError(
      500,
      "build_manifest_not_configured",
      "The build manifest credential is not configured.",
    );
  }
  if (context.req.header("authorization") !== `Bearer ${configuredToken}`) {
    throw new ApiError(401, "build_manifest_unauthorized", "Build credential required.");
  }
}

function requireFashionAcceptanceCredential(context: Context<ApiEnvironment>): void {
  const token = context.env.FASHION_ACCEPTANCE_TOKEN;
  if (
    context.env.ENVIRONMENT !== "staging" ||
    context.env.RESOURCE_NAMESPACE !== "shoppp-fashion-staging" ||
    !token ||
    token.length < 32
  ) {
    throw new ApiError(
      404,
      "fashion_staging_acceptance_unavailable",
      "Fashion staging acceptance is unavailable.",
    );
  }
  if (context.req.header("authorization") !== `Bearer ${token}`) {
    throw new ApiError(
      401,
      "fashion_staging_acceptance_unauthorized",
      "Fashion staging acceptance credential required.",
    );
  }
}

function requireFashionCatalogResetCredential(context: Context<ApiEnvironment>): void {
  requireFashionAcceptanceCredential(context);
  const target = FASHION_STAGING_CATALOG_RESET_TARGET;
  const bindingsMatch =
    context.env.FASHION_CATALOG_RESET_ENABLED === "true" &&
    context.env.CLOUDFLARE_ACCOUNT_ID === target.cloudflareAccountId &&
    context.env.WORKER_NAME === target.workerName &&
    context.env.D1_DATABASE_ID === target.d1DatabaseId &&
    context.env.D1_DATABASE_NAME === target.d1DatabaseName &&
    context.env.MEDIA_BUCKET_NAME === target.r2BucketName &&
    context.env.MEDIA_PUBLIC_ORIGIN === target.mediaOrigin;
  const token = context.env.FASHION_CATALOG_RESET_TOKEN;
  if (!bindingsMatch || !token || token.length < 32) {
    throw new ApiError(
      404,
      "fashion_catalog_reset_unavailable",
      "Fashion catalog reset is unavailable.",
    );
  }
  if (context.req.header("x-fashion-catalog-reset-token") !== token) {
    throw new ApiError(
      401,
      "fashion_catalog_reset_unauthorized",
      "Fashion catalog reset credential required.",
    );
  }
}

function isFashionCatalogResetRoute(path: string): boolean {
  return (
    path === "/health" ||
    path === "/internal/testing/fashion-staging/catalog-migration/preflight" ||
    path.startsWith("/internal/testing/fashion-staging/catalog-migration/") ||
    path === "/internal/testing/fashion-staging/catalog-reset" ||
    path.startsWith("/internal/testing/fashion-staging/catalog-reset/") ||
    path.startsWith("/internal/testing/fashion-staging/catalog-activation/")
  );
}

function previewSessionCredential(context: Context<ApiEnvironment>): string {
  const cookie = context.req.header("cookie") ?? "";
  const session = cookie
    .split(";")
    .map((entry) => entry.trim())
    .find((entry) => entry.startsWith("__Host-shoppp-preview="))
    ?.slice("__Host-shoppp-preview=".length);
  if (!session || !/^[A-Za-z0-9_-]{32,256}$/.test(session)) {
    throw new ApiError(
      401,
      "storefront_preview_session_required",
      "A private preview session is required.",
    );
  }
  return session;
}

async function requestedCatalogRelease(context: Context<ApiEnvironment>) {
  const releaseId =
    context.req.header("x-preview-catalog-release") ??
    context.req.header("x-storefront-catalog-release");
  if (!releaseId) {
    throw new ApiError(
      422,
      "catalog_release_required",
      "A deployed Catalog Release is required for stable product lookup.",
    );
  }
  return getCanonicalDeployedCatalogRelease(context.env.DB, releaseId, {
    allowStagingProof: context.env.ENVIRONMENT === "staging",
    environment: context.env.ENVIRONMENT,
    stagingProofOrigin: context.env.STOREFRONT_ORIGIN,
    stagingProofManifestDigest: context.req.header("x-storefront-catalog-manifest-digest") ?? "",
  });
}

export function createApp(options: CreateAppOptions = {}) {
  const app = new Hono<ApiEnvironment>();

  app.use("*", async (context, next) => {
    const startedAt = Date.now();
    const requestId = safeRequestId(context.req.header("x-request-id"));
    context.set("requestId", requestId);
    context.header("x-request-id", requestId);
    assertEnvironmentIsolation({
      environment: context.env.ENVIRONMENT,
      publicOrigin: context.env.PUBLIC_ORIGIN,
      resourceNamespace: context.env.RESOURCE_NAMESPACE,
    });
    try {
      await next();
      observeRequest(context, {
        durationMs: Date.now() - startedAt,
        status: context.res.status,
      });
    } catch (error) {
      observeRequest(context, {
        durationMs: Date.now() - startedAt,
        error: error instanceof Error ? error : new Error("Unknown request failure"),
        status: error instanceof ApiError ? error.status : 500,
      });
      throw error;
    }
  });
  app.onError((error, context) => {
    const apiError =
      error instanceof ApiError
        ? error
        : new ApiError(500, "internal_error", "An unexpected error occurred.");
    return context.json(errorEnvelope(apiError, context.get("requestId")), apiError.status);
  });
  app.notFound((context) =>
    context.json(
      errorEnvelope(
        new ApiError(404, "not_found", "The requested resource was not found."),
        context.get("requestId"),
      ),
      404,
    ),
  );

  app.use("*", async (context, next) => {
    if (
      context.env.FASHION_CATALOG_RESET_ENABLED === "true" &&
      !isFashionCatalogResetRoute(context.req.path)
    ) {
      throw new ApiError(
        503,
        "fashion_catalog_reset_in_progress",
        "Fashion staging is temporarily unavailable while its catalog is reset.",
      );
    }
    await next();
  });

  app.get("/health", (context) =>
    context.json({ data: { status: "ok" }, meta: { requestId: context.get("requestId") } }),
  );
  app.get("/media/*", serveLocalCatalogMedia);
  app.get("/internal/testing/fashion-staging/catalog-migration/preflight", async (context) => {
    requireFashionAcceptanceCredential(context);
    const result = await getFashionStagingCatalogPreflight(context.env.DB);
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } });
  });
  app.get("/internal/testing/fashion-staging/catalog-reset/preflight", async (context) => {
    requireFashionCatalogResetCredential(context);
    const result = await getFashionStagingCatalogPreflight(context.env.DB);
    const resetClosed = await isFashionStagingCatalogResetClosed(context.env.DB);
    const terminalActivation = await getFashionStagingCatalogTerminalActivation(context.env.DB);
    const resumableActivation = resetClosed
      ? null
      : await getFashionStagingCatalogResumableActivation(context.env.DB);
    if (resetClosed && !terminalActivation) {
      throw new ApiError(
        500,
        "fashion_catalog_terminal_activation_invalid",
        "The terminal Fashion catalog activation identity is unavailable.",
      );
    }
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: {
        ...result,
        activeWorkCount: Math.max(0, result.activeWorkCount - (resumableActivation ? 1 : 0)),
        resetClosed,
        resumableActivation,
        terminalActivation,
      },
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/internal/testing/fashion-staging/catalog-reset/media-preflight", async (context) => {
    requireFashionCatalogResetCredential(context);
    if (await isFashionStagingCatalogResetClosed(context.env.DB)) {
      throw new ApiError(
        410,
        "fashion_catalog_reset_closed",
        "The one-time Fashion catalog reset is closed.",
      );
    }
    const result = await preflightFashionStagingCatalogMedia(
      context.env.DB,
      context.env.MEDIA,
      await context.req.json(),
      options.fashionCatalogResetReviewedPayloadDigest,
    );
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } });
  });
  app.post("/internal/testing/fashion-staging/catalog-reset", async (context) => {
    requireFashionCatalogResetCredential(context);
    if (await isFashionStagingCatalogResetClosed(context.env.DB)) {
      throw new ApiError(
        410,
        "fashion_catalog_reset_closed",
        "The one-time Fashion catalog reset is closed.",
      );
    }
    const input: unknown = await context.req.json();
    const result = await resetFashionStagingCatalog(
      context.env.DB,
      context.env.MEDIA,
      input,
      context.get("requestId"),
      new Date(),
      options.fashionCatalogResetReviewedPayloadDigest,
    );
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } }, 201);
  });
  app.post("/internal/testing/fashion-staging/catalog-activation/prepare", async (context) => {
    requireFashionCatalogResetCredential(context);
    const result = await prepareFashionStagingCatalogActivation(
      context.env.DB,
      context.get("requestId"),
    );
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } }, 201);
  });
  app.post(
    "/internal/testing/fashion-staging/catalog-activation/:buildId/complete",
    async (context) => {
      requireFashionCatalogResetCredential(context);
      const buildId = context.req.param("buildId");
      await assertFashionStagingCatalogActivationBuild(context.env.DB, buildId);
      const result = await parseJson(context, storefrontExperienceBuildResultSchema);
      if (result.status !== "deployed") {
        throw new ApiError(
          422,
          "fashion_catalog_activation_result_invalid",
          "The one-time Fashion catalog activation accepts only a deployed artifact.",
        );
      }
      const build = await recordStorefrontExperienceBuildResult(context, buildId, result);
      await closeFashionStagingCatalogReset(context.env.DB, buildId, context.get("requestId"));
      context.header("Cache-Control", "private, no-store");
      return context.json({ data: build, meta: { requestId: context.get("requestId") } });
    },
  );
  app.get("/internal/testing/fashion-staging/catalog-migration/:version", async (context) => {
    requireFashionAcceptanceCredential(context);
    const result = await verifyFashionStagingCatalog(
      context.env.DB,
      context.env.MEDIA,
      context.req.param("version"),
    );
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } });
  });
  app.post("/internal/testing/fashion-staging/runs", async (context) => {
    requireFashionAcceptanceCredential(context);
    const input = await parseJson(context, fashionAcceptanceAcquireSchema);
    const acquired = await acquireFashionStagingAcceptance(context.env.DB, {
      artifactDigest: input.artifactDigest,
      catalogReleaseId: input.catalogReleaseId,
      commitSha: input.commitSha,
      environment: "fashion-staging",
      experienceSnapshotId: input.experienceSnapshotId,
      ...(input.leaseMinutes === undefined ? {} : { leaseMinutes: input.leaseMinutes }),
      ...(input.minimumSellableQuantity === undefined
        ? {}
        : { minimumSellableQuantity: input.minimumSellableQuantity }),
      owner: input.owner,
      runId: input.runId,
      seedManifestDigest: input.seedManifestDigest,
      variantId: input.variantId,
      warehouseId: input.warehouseId,
    });
    await startFashionStagingAcceptance(context.env.DB, input.runId, input.owner);
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: acquired, meta: { requestId: context.get("requestId") } }, 201);
  });
  app.post("/internal/testing/fashion-staging/runs/:id/resources", async (context) => {
    requireFashionAcceptanceCredential(context);
    const input = await parseJson(context, fashionAcceptanceResourceSchema);
    await registerFashionStagingResource(
      context.env.DB,
      context.req.param("id"),
      input.owner,
      input.resourceType,
      input.resourceId,
    );
    context.header("Cache-Control", "private, no-store");
    return context.body(null, 204);
  });
  app.post("/internal/testing/fashion-staging/runs/:id/settle", async (context) => {
    requireFashionAcceptanceCredential(context);
    const input = await parseJson(context, fashionAcceptanceSettlementSchema);
    try {
      const result = await settleFashionStagingTestPayment(
        context.env.DB,
        context.req.param("id"),
        input.owner,
        input.checkoutAttemptId,
        options.fashionTestSettlementProvider ?? createStripePaymentProvider(context.env),
      );
      context.header("Cache-Control", "private, no-store");
      return context.json({ data: result, meta: { requestId: context.get("requestId") } });
    } catch (error) {
      if (!(error instanceof PaymentProviderError)) throw error;
      const apiError = new ApiError(error.retryable ? 503 : 422, error.code, error.message);
      return context.json(errorEnvelope(apiError, context.get("requestId")), apiError.status);
    }
  });
  app.post("/internal/testing/fashion-staging/runs/:id/failure", async (context) => {
    requireFashionAcceptanceCredential(context);
    const input = await parseJson(context, fashionAcceptanceFailureSchema);
    await recordFashionStagingJourneyFailure(
      context.env.DB,
      context.req.param("id"),
      input.owner,
      input.failure,
    );
    context.header("Cache-Control", "private, no-store");
    return context.body(null, 204);
  });
  app.post("/internal/testing/fashion-staging/runs/:id/cleanup", async (context) => {
    requireFashionAcceptanceCredential(context);
    const input = await parseJson(context, fashionAcceptanceOwnerSchema);
    const result = await cleanupFashionStagingAcceptance(
      context.env.DB,
      context.req.param("id"),
      input.owner,
    );
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } });
  });
  app.post("/internal/testing/fashion-staging/runs/:id/reconcile", async (context) => {
    requireFashionAcceptanceCredential(context);
    const input = await parseJson(context, fashionAcceptanceOwnerSchema);
    const result = await reconcileAbandonedFashionStagingAcceptance(
      context.env.DB,
      context.req.param("id"),
      input.owner,
    );
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } });
  });
  app.post("/internal/testing/fashion-staging/operator-runs", async (context) => {
    requireFashionAcceptanceCredential(context);
    const input = await parseJson(context, fashionOperatorRunSchema);
    const result = await createFashionStagingOperatorRun(context.env.DB, {
      ...input,
      environment: "fashion-staging",
    });
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } }, 201);
  });
  app.get("/internal/testing/fashion-staging/operator-runs/:id", async (context) => {
    requireFashionAcceptanceCredential(context);
    const result = await getFashionStagingOperatorRun(context.env.DB, context.req.param("id"));
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } });
  });
  app.post("/internal/testing/fashion-staging/operator-runs/:id/reject", async (context) => {
    requireFashionAcceptanceCredential(context);
    const input = await parseJson(context, fashionOperatorRunRejectSchema);
    const result = await rejectFashionStagingOperatorRun(
      context.env.DB,
      context.req.param("id"),
      input.reason,
    );
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } });
  });
  app.post("/internal/testing/fashion-staging/operator-runs/:id/supersede", async (context) => {
    requireFashionAcceptanceCredential(context);
    const input = await parseJson(context, fashionOperatorRunSupersedeSchema);
    const result = await supersedeFashionStagingOperatorRun(
      context.env.DB,
      context.req.param("id"),
      input.replacementHarnessSha,
      input.reason,
    );
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } });
  });
  app.post("/internal/testing/fashion-staging/operator-runs/:id/consume", async (context) => {
    requireFashionAcceptanceCredential(context);
    const input = await parseJson(context, fashionOperatorRunConsumeSchema);
    const result = await consumeFashionStagingOperatorRun(
      context.env.DB,
      context.req.param("id"),
      input.successorSnapshotId,
      input.approvalAuditId,
    );
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } });
  });
  const publicCors = cors({
    allowHeaders: [
      "Authorization",
      "Content-Type",
      "Idempotency-Key",
      "X-Request-Id",
      "X-Turnstile-Token",
    ],
    allowMethods: ["DELETE", "GET", "OPTIONS", "PATCH", "POST", "PUT"],
    credentials: false,
    origin: (origin, context) => (origin === context.env.STOREFRONT_ORIGIN ? origin : ""),
  });
  app.use("/cart", publicCors);
  app.use("/cart/*", publicCors);
  app.use("/catalog/*", publicCors);
  app.use(
    "/catalog/products/:slug/reviews",
    protectReviewSubmission({
      ...(options.reviewRateLimiter ? { rateLimiter: options.reviewRateLimiter } : {}),
    }),
  );
  app.use("/checkout/*", publicCors);
  app.use("/platform/*", publicCors);
  const checkoutProtection = protectCheckoutSubmission({
    ...(options.checkoutRateLimiter ? { rateLimiter: options.checkoutRateLimiter } : {}),
    ...(options.turnstileRequired === undefined
      ? {}
      : { turnstileRequired: options.turnstileRequired }),
    ...(options.turnstileVerifier ? { turnstileVerifier: options.turnstileVerifier } : {}),
  });
  app.use("/checkout/sessions", checkoutProtection);
  app.use("/cart/reservations", checkoutProtection);
  app.use("/orders/*", publicCors);
  app.get("/platform/config", (context) => {
    const required = context.env.TURNSTILE_REQUIRED === "true";
    const configuration = publicRuntimeConfigurationSchema.parse({
      turnstile: {
        required,
        siteKey: required ? context.env.TURNSTILE_SITE_KEY?.trim() || null : null,
      },
    });
    context.header("Cache-Control", "no-store");
    return context.json({
      data: configuration,
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/platform/traffic/identity", protectTraffic(), async (context) => {
    const input = await parseJson(context, trafficIdentityRequestSchema);
    const data = await initializeTraffic(context, input);
    return context.json({ data, meta: { requestId: context.get("requestId") } });
  });
  app.post("/platform/traffic/events", protectTraffic(), async (context) => {
    await recordTraffic(context, await parseJson(context, trafficEventSchema));
    return context.body(null, 204);
  });
  app.post(
    "/platform/events",
    protectAnalyticsSubmission({
      ...(options.analyticsRateLimiter ? { rateLimiter: options.analyticsRateLimiter } : {}),
    }),
    async (context) => {
      const input = await parseJson(context, commerceFunnelEventSchema);
      observeCommerceEvent(context, input);
      context.header("Cache-Control", "no-store");
      return context.body(null, 204);
    },
  );
  app.post("/catalog/products/:slug/reviews", idempotency("reviews.submit"), async (context) => {
    const input = await parseJson(context, submitProductReviewSchema);
    const result = await submitProductReview(context.env.DB, context.req.param("slug"), input);
    context.header("Cache-Control", "no-store");
    return context.json({ data: result, meta: { requestId: context.get("requestId") } }, 202);
  });
  app.get("/catalog/products/:slug/live", async (context) => {
    const currency = (context.req.query("currency") ?? "USD").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new ApiError(422, "validation_failed", "Request validation failed.", [
        { path: ["currency"], message: "Use a three-letter currency code." },
      ]);
    }
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await getLiveProduct(
        context.env.DB,
        context.req.param("slug"),
        currency,
        context.env.MEDIA_PUBLIC_ORIGIN,
      ),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/catalog/products/availability", async (context) => {
    const { currency, productIds } = await parseJson(context, catalogAvailabilityRequestSchema);
    const release = await requestedCatalogRelease(context);
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await getCatalogAvailability(context.env.DB, release, productIds, currency),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/catalog/products/by-id/:id/live", async (context) => {
    const currency = (context.req.query("currency") ?? "USD").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      throw new ApiError(422, "validation_failed", "Request validation failed.", [
        { path: ["currency"], message: "Use a three-letter currency code." },
      ]);
    }
    const release = await requestedCatalogRelease(context);
    const releaseProduct = release.products.find(
      (product) => product.id === context.req.param("id") && product.status === "published",
    );
    if (!releaseProduct) {
      throw new ApiError(
        404,
        "product_not_in_release",
        "The product was not found in this Catalog Release.",
      );
    }
    const product = await getLiveProductById(
      context.env.DB,
      releaseProduct.id,
      currency,
      context.env.MEDIA_PUBLIC_ORIGIN,
    );
    const releaseVariantIds = new Set(
      releaseProduct.variants.filter(({ status }) => status === "active").map(({ id }) => id),
    );
    product.variants = product.variants.filter(({ id }) => releaseVariantIds.has(id));
    if (product.variants.length === 0) {
      throw new ApiError(
        422,
        "currency_unavailable",
        "This release product is not sellable in the requested currency.",
      );
    }
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: product,
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/cart", idempotency("cart.create", { sensitive: true }), async (context) => {
    const input = await parseJson(context, createCartRequestSchema);
    const cart = await createCart(context, input);
    observeCommerceEvent(context, { event: "cart_created" });
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: cart, meta: { requestId: context.get("requestId") } }, 201);
  });
  app.get("/cart", async (context) => {
    const cart = await requireCart(context);
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await quoteCart(context.env.DB, cart, context.env.TAX_MODE),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/cart/lines", idempotency("cart.lines.add"), async (context) => {
    const cart = await requireCart(context);
    const { expectedUnitPrice, ...input } = await parseJson(
      context,
      compatibleAddCartLineRequestSchema,
    );
    // Released storefronts may still send a price. Only its currency is relevant.
    if (expectedUnitPrice && expectedUnitPrice.currency !== cart.currency) {
      throw new ApiError(
        422,
        "currency_mismatch",
        "The expected price currency does not match the cart.",
        [{ path: ["expectedUnitPrice", "currency"], expected: cart.currency }],
      );
    }
    const authorizedReleaseId =
      context.req.header("x-preview-catalog-release") ??
      context.req.header("x-storefront-catalog-release");
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await addCartLine(context, cart, {
        ...input,
        ...(authorizedReleaseId ? { releaseId: authorizedReleaseId } : {}),
      }),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.patch("/cart/lines/:variantId", idempotency("cart.lines.update"), async (context) => {
    const cart = await requireCart(context);
    const input = await parseJson(context, updateCartLineRequestSchema);
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await updateCartLine(context, cart, context.req.param("variantId"), input),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.delete("/cart/lines/:variantId", idempotency("cart.lines.delete"), async (context) => {
    const cart = await requireCart(context);
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await removeCartLine(context, cart, context.req.param("variantId")),
      meta: { requestId: context.get("requestId") },
    });
  });
  // A released storefront can retry a price action it rendered before an API update.
  app.post("/cart/adjustments/acknowledge", async (context) => {
    const cart = await requireCart(context);
    await parseJson(context, legacyCartAcknowledgementRequestSchema);
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await quoteCart(context.env.DB, cart, context.env.TAX_MODE),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/cart/shipping/estimate", async (context) => {
    const input = await parseJson(context, shippingEstimateRequestSchema);
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await estimateCartShipping(context, input.countryCode),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.put("/cart/shipping", idempotency("cart.shipping.quote"), async (context) => {
    const input = await parseJson(context, shippingQuoteRequestSchema);
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await setCartShipping(context, input),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/cart/reservations", idempotency("inventory.reservations.create"), async (context) => {
    const cart = await requireCart(context);
    await parseJson(context, createInventoryReservationRequestSchema);
    context.header("Cache-Control", "private, no-store");
    return context.json(
      {
        data: await createCartReservation(
          context,
          await quoteCart(context.env.DB, cart, context.env.TAX_MODE),
        ),
        meta: { requestId: context.get("requestId") },
      },
      201,
    );
  });
  app.post(
    "/checkout/sessions",
    idempotency("checkout.sessions.create", { sensitive: true }),
    async (context) => {
    const cart = await requireCart(context);
    const input = await parseJson(context, checkoutRequestSchema);
    context.header("Cache-Control", "private, no-store");
    try {
      const session = await createHostedCheckout(
        context,
        cart,
        input,
        options.paymentProvider ?? createStripePaymentProvider(context.env),
      );
      observeCommerceEvent(context, { event: "checkout_started" });
      return context.json(
        {
          data: session,
          meta: { requestId: context.get("requestId") },
        },
        201,
      );
    } catch (error) {
      if (!(error instanceof PaymentProviderError)) throw error;
      const apiError = new ApiError(error.retryable ? 503 : 422, error.code, error.message);
      return context.json(errorEnvelope(apiError, context.get("requestId")), apiError.status);
    }
  });
  app.get("/orders/:token", async (context) => {
    const access = await getGuestOrderAccess(context.env.DB, context.req.param("token"));
    if (!access) {
      throw new ApiError(
        404,
        "order_access_not_found",
        "The order access link is invalid or expired.",
      );
    }
    context.header("Cache-Control", "private, no-store");
    context.header("Referrer-Policy", "no-referrer");
    return context.json(
      { data: access, meta: { requestId: context.get("requestId") } },
      access.status === "pending" ? 202 : 200,
    );
  });
  app.post("/webhooks/stripe", async (context) =>
    context.json(
      await processPaymentWebhook(
        context,
        options.paymentProvider ?? createStripePaymentProvider(context.env),
      ),
    ),
  );
  app.get("/build/storefront-publications/:id", async (context) => {
    requireBuildCredential(context, options.buildManifestToken ?? context.env.BUILD_MANIFEST_TOKEN);
    context.header("Cache-Control", "private, no-store");
    return context.json(
      await getStorefrontPublicationBuildManifest(context, context.req.param("id")),
    );
  });
  app.post("/build/storefront-publications/:id/status", async (context) => {
    requireBuildCredential(context, options.buildManifestToken ?? context.env.BUILD_MANIFEST_TOKEN);
    const input = await parseJson(context, storefrontPublicationCallbackSchema);
    return context.json({
      data: await recordStorefrontPublicationResult(context, context.req.param("id"), input),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/build/catalog/releases/:id", async (context) => {
    const expectedToken = options.buildManifestToken ?? context.env.BUILD_MANIFEST_TOKEN;
    requireBuildCredential(context, expectedToken);
    const release = await context.env.DB.prepare(
      `SELECT manifest_json, status, purpose, environment, candidate_status
         FROM catalog_releases
        WHERE id = ? AND status IN ('approved', 'building', 'deployed')`,
    )
      .bind(context.req.param("id"))
      .first<{
        candidate_status: string | null;
        environment: ApiEnvironment["Bindings"]["ENVIRONMENT"];
        manifest_json: string;
        purpose: "private-preview" | "public";
        status: string;
      }>();
    if (!release) {
      throw new ApiError(404, "catalog_release_not_found", "The catalog release was not found.");
    }
    assertCatalogReleaseLifecycle(
      {
        ...release,
        candidateStatus: release.candidate_status,
        schemaVersion: Number(
          (JSON.parse(release.manifest_json) as { schemaVersion?: number }).schemaVersion ?? 1,
        ),
      },
      {
        environment: context.env.ENVIRONMENT,
        operation: "public-manifest-read",
        principalKind: "service",
      },
    );
    context.header("Cache-Control", "private, no-store");
    return context.json(JSON.parse(release.manifest_json));
  });
  app.post(
    "/build/catalog/releases/:id/status",
    async (context, next) => {
      requireBuildCredential(
        context,
        options.buildManifestToken ?? context.env.BUILD_MANIFEST_TOKEN,
      );
      await next();
    },
    idempotency("catalog.build.result"),
    async (context) => {
      const result = await parseJson(context, catalogBuildResultSchema);
      const release = await context.env.DB.prepare(
        `SELECT status, purpose, environment, candidate_status, manifest_json
           FROM catalog_releases WHERE id = ?`,
      )
        .bind(context.req.param("id"))
        .first<{
          candidate_status: string | null;
          environment: ApiEnvironment["Bindings"]["ENVIRONMENT"];
          manifest_json: string;
          purpose: "private-preview" | "public";
          status: string;
        }>();
      if (!release) {
        throw new ApiError(404, "catalog_release_not_found", "The catalog release was not found.");
      }
      assertCatalogReleaseLifecycle(
        {
          ...release,
          candidateStatus: release.candidate_status,
          schemaVersion: Number(
            (JSON.parse(release.manifest_json) as { schemaVersion?: number }).schemaVersion ?? 1,
          ),
        },
        {
          environment: context.env.ENVIRONMENT,
          operation: "public-build-status",
          principalKind: "service",
        },
      );
      context.header("Cache-Control", "private, no-store");
      return context.json({
        data: await recordCatalogBuildResult(context, context.req.param("id"), result),
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  app.use("/build/storefront-experiences/*", async (context, next) => {
    context.header("Cache-Control", "private, no-store");
    context.header("Referrer-Policy", "no-referrer");
    await next();
  });
  app.use("/internal/preview/*", async (context, next) => {
    context.header("Cache-Control", "private, no-store");
    context.header("Referrer-Policy", "no-referrer");
    await next();
  });
  app.get("/build/storefront-experiences/snapshots/:id", async (context) => {
    requireBuildCredential(
      context,
      options.buildManifestToken ?? context.env.PREVIEW_BUILD_CALLBACK_TOKEN,
    );
    context.header("Cache-Control", "private, no-store");
    context.header("Referrer-Policy", "no-referrer");
    return context.json(
      await getStorefrontExperienceBuildManifest(context, context.req.param("id")),
    );
  });
  app.get("/build/storefront-experiences/builds/:id", async (context) => {
    requireBuildCredential(
      context,
      options.buildManifestToken ?? context.env.PREVIEW_BUILD_CALLBACK_TOKEN,
    );
    context.header("Cache-Control", "private, no-store");
    context.header("Referrer-Policy", "no-referrer");
    return context.json(
      await getStorefrontExperienceBuildManifestByBuild(context, context.req.param("id")),
    );
  });
  app.post(
    "/build/storefront-experiences/builds/:id/status",
    async (context, next) => {
      requireBuildCredential(
        context,
        options.buildManifestToken ?? context.env.PREVIEW_BUILD_CALLBACK_TOKEN,
      );
      await next();
    },
    idempotency("storefront.preview.build.result"),
    async (context) => {
      const result = await parseJson(context, storefrontExperienceBuildResultSchema);
      context.header("Cache-Control", "private, no-store");
      context.header("Referrer-Policy", "no-referrer");
      return context.json({
        data: await recordStorefrontExperienceBuildResult(context, context.req.param("id"), result),
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  app.post("/internal/preview/redeem", async (context) => {
    requirePreviewServiceCredential(context, context.env.PREVIEW_SERVICE_TOKEN);
    const input = await parseJson(context, redeemStorefrontPreviewGrantRequestSchema);
    context.header("Cache-Control", "private, no-store");
    context.header("Referrer-Policy", "no-referrer");
    return context.json({
      data: await redeemStorefrontPreviewGrant(
        context,
        input.grant,
        input.origin,
        options.storefrontExperienceServiceOptions,
      ),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/internal/preview/authorize", async (context) => {
    requirePreviewServiceCredential(context, context.env.PREVIEW_SERVICE_TOKEN);
    const origin = context.req.header("x-preview-origin");
    if (!origin) {
      throw new ApiError(
        422,
        "storefront_preview_origin_required",
        "The private preview origin is required.",
      );
    }
    const session = previewSessionCredential(context);
    context.header("Cache-Control", "private, no-store");
    context.header("Referrer-Policy", "no-referrer");
    return context.json(
      await authorizeStorefrontPreviewSession(
        context,
        session,
        origin,
        options.storefrontExperienceServiceOptions,
      ),
    );
  });

  app.use("/admin/*", async (context, next) => {
    context.header("Cache-Control", "private, no-store");
    await next();
  });
  app.post("/admin/auth/login", async (context) => {
    requireAdminBrowserOrigin(context);
    const input = await parseJson(context, adminPasswordLoginRequestSchema);
    context.set("principal", await loginWithPassword(context, input));
    return context.json({
      data: adminSessionData(context),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/admin/auth/activate", async (context) => {
    requireAdminBrowserOrigin(context);
    const input = await parseJson(context, adminAccountActivationRequestSchema);
    context.set(
      "principal",
      await activateAdminAccount(context, input, passwordResetSecret(context, options)),
    );
    return context.json({
      data: adminSessionData(context),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/admin/auth/logout", async (context) => {
    requireAdminBrowserOrigin(context);
    await logoutPasswordSession(context);
    return context.body(null, 204);
  });
  app.post("/admin/auth/password-reset/request", async (context) => {
    requireAdminBrowserOrigin(context);
    const input = await parseJson(context, adminPasswordResetRequestSchema);
    const result = await requestPasswordReset(context, input, {
      exposeToken: options.exposePasswordResetToken === true,
      secret: passwordResetSecret(context, options),
    });
    return context.json(
      {
        data: options.exposePasswordResetToken === true ? result : {},
        meta: { requestId: context.get("requestId") },
      },
      202,
    );
  });
  app.post("/admin/auth/password-reset/confirm", async (context) => {
    requireAdminBrowserOrigin(context);
    const input = await parseJson(context, adminPasswordResetConfirmRequestSchema);
    await confirmPasswordReset(context, input);
    return context.body(null, 204);
  });
  app.use("/admin/*", adminAuthentication(options.testIdentityVerifier));
  app.use("/admin/*", adminOriginProtection());
  app.get("/admin/session", (context) => {
    return context.json({
      data: adminSessionData(context),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/admin/auth/password/change", async (context) => {
    const input = await parseJson(context, adminPasswordChangeRequestSchema);
    await changePassword(context, input);
    return context.body(null, 204);
  });
  app.get("/admin/iam/users", async (context) => {
    await requirePermission(context, "iam.users.read", { type: "admin_identity" });
    const query = adminUserListQuerySchema.safeParse(context.req.query());
    if (!query.success) throw new ApiError(422, "validation_failed", "Invalid user query.");
    return context.json({
      data: await listAdminUsers(context.env.DB, query.data),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.patch("/admin/iam/users/:id", async (context) => {
    await requirePermission(context, "iam.users.write", {
      id: context.req.param("id"),
      type: "admin_identity",
    });
    const input = await parseJson(context, updateAdminUserRequestSchema);
    return context.json({
      data: await updateAdminUser(context, context.req.param("id"), input),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/iam/users/:id", async (context) => {
    await requirePermission(context, "iam.users.read", {
      id: context.req.param("id"),
      type: "admin_identity",
    });
    return context.json({
      data: await getAdminUser(context.env.DB, context.req.param("id")),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/iam/invitations", async (context) => {
    await requirePermission(context, "iam.users.read", { type: "admin_invitation" });
    const query = adminInvitationListQuerySchema.safeParse(context.req.query());
    if (!query.success) throw new ApiError(422, "validation_failed", "Invalid invitation query.");
    return context.json({
      data: await listAdminInvitations(context.env.DB, query.data),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/admin/iam/invitations", async (context) => {
    await requirePermission(context, "iam.users.write", { type: "admin_invitation" });
    const input = await parseJson(context, createAdminInvitationRequestSchema);
    const result = await createAdminInvitation(context, input);
    return context.json(
      {
        data: result.invitation,
        meta: { requestId: context.get("requestId"), reused: result.reused },
      },
      result.reused ? 200 : 201,
    );
  });
  app.post("/admin/iam/invitations/:id/resend", async (context) => {
    await requirePermission(context, "iam.users.write", {
      id: context.req.param("id"),
      type: "admin_invitation",
    });
    const input = await parseJson(context, resendAdminInvitationRequestSchema);
    return context.json({
      data: await resendAdminInvitation(context, context.req.param("id"), input),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/admin/iam/invitations/:id/revoke", async (context) => {
    await requirePermission(context, "iam.users.write", {
      id: context.req.param("id"),
      type: "admin_invitation",
    });
    const input = await parseJson(context, revokeAdminInvitationRequestSchema);
    return context.json({
      data: await revokeAdminInvitation(context, context.req.param("id"), input),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/iam/roles", async (context) => {
    await requirePermission(context, "iam.roles.read", { type: "admin_role" });
    const query = adminListQuerySchema.safeParse(context.req.query());
    if (!query.success) throw new ApiError(422, "validation_failed", "Invalid role query.");
    return context.json({
      data: await listAdminRoles(context.env.DB, query.data),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/admin/iam/roles", async (context) => {
    await requirePermission(context, "iam.roles.write", { type: "admin_role" });
    const input = await parseJson(context, createAdminRoleRequestSchema);
    return context.json(
      {
        data: await createAdminRole(context, input),
        meta: { requestId: context.get("requestId") },
      },
      201,
    );
  });
  app.patch("/admin/iam/roles/:id", async (context) => {
    await requirePermission(context, "iam.roles.write", {
      id: context.req.param("id"),
      type: "admin_role",
    });
    const input = await parseJson(context, updateAdminRoleRequestSchema);
    return context.json({
      data: await updateAdminRole(context, context.req.param("id"), input),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/iam/roles/:id", async (context) => {
    await requirePermission(context, "iam.roles.read", {
      id: context.req.param("id"),
      type: "admin_role",
    });
    return context.json({
      data: await getAdminRole(context.env.DB, context.req.param("id")),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/storefront-publications", async (context) => {
    requirePublicationHuman(context);
    await requirePermission(context, "themes.read", { type: "storefront_publication" });
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: await getStorefrontLibraryHistory(context) });
  });
  app.get("/admin/storefront-publications/active", async (context) => {
    requirePublicationHuman(context);
    await requirePermission(context, "themes.read", { type: "storefront_publication" });
    return context.json({
      data: await getActiveStorefrontPublication(context),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/storefront-publications/:id", async (context) => {
    requirePublicationHuman(context);
    await requirePermission(context, "themes.read", {
      type: "storefront_publication",
      id: context.req.param("id"),
    });
    return context.json({
      data: await getStorefrontPublication(
        context.env.DB,
        context.req.param("id"),
        context.env.ENVIRONMENT,
      ),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post(
    "/admin/storefront-publications",
    async (context, next) => {
      requirePublicationHuman(context);
      await requirePermission(context, "themes.publish", { type: "storefront_publication" });
      await next();
    },
    idempotency("storefront.publication.publish"),
    async (context) => {
      const input = await parseJson(context, storefrontPublicationRequestSchema);
      return context.json(
        {
          data: await createStorefrontPublication(context, input, options.buildTrigger),
          meta: { requestId: context.get("requestId") },
        },
        202,
      );
    },
  );
  app.post(
    "/admin/storefront-publications/rollback",
    async (context, next) => {
      requirePublicationHuman(context);
      await requirePermission(context, "themes.publish", { type: "storefront_publication" });
      await next();
    },
    idempotency("storefront.publication.rollback"),
    async (context) => {
      const input = await parseJson(context, storefrontPublicationRollbackSchema);
      return context.json(
        {
          data: await rollbackStorefrontPublication(context, input, options.buildTrigger),
          meta: { requestId: context.get("requestId") },
        },
        202,
      );
    },
  );
  app.get("/admin/storefront-experiences/drafts/:id/publication-context", async (context) => {
    requirePublicationHuman(context);
    await requirePermission(context, "themes.read", {
      type: "storefront_experience_draft",
      id: context.req.param("id"),
    });
    return context.json({
      data: await getStorefrontPublicationContext(context, context.req.param("id")),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/storefront-experiences/themes", async (context) => {
    await requirePermission(context, "themes.read", { type: "storefront_theme" });
    return context.json({
      data: listStorefrontThemes(),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post(
    "/admin/catalog/releases/preview-candidates",
    idempotency("catalog.candidate.build"),
    async (context) => {
      for (const permission of [
        "catalog.publish",
        "catalog.read",
        "identity.read",
        "policies.read",
        "content.read",
        "navigation.read",
        "settings.read",
      ] as const) {
        await requirePermission(context, permission, { type: "catalog_release_candidate" });
      }
      const input = await parseJson(
        context,
        z
          .object({
            reason: optionalAuditReasonSchema,
            draftId: z.string().min(1).max(160).optional(),
          })
          .strict(),
      );
      if (input.draftId)
        await requirePermission(context, "themes.read", {
          type: "storefront_experience_draft",
          id: input.draftId,
        });
      const data = await buildPrivateCatalogCandidate(context, input.reason, {
        ...(input.draftId
          ? { themeMediaKeys: await draftThemeMediaKeys(context.env.DB, input.draftId) }
          : {}),
        ...(options.catalogCandidateBeforeCommit
          ? { beforeCommit: options.catalogCandidateBeforeCommit }
          : {}),
        ...(options.catalogCandidateFreezeHook
          ? { freezeHook: options.catalogCandidateFreezeHook }
          : {}),
      });
      context.header("Cache-Control", "private, no-store");
      return context.json({ data, meta: { requestId: context.get("requestId") } }, 201);
    },
  );
  app.get("/admin/catalog/releases/preview-candidates/:id", async (context) => {
    for (const permission of [
      "catalog.read",
      "identity.read",
      "policies.read",
      "content.read",
      "navigation.read",
      "settings.read",
    ] as const) {
      await requirePermission(context, permission, {
        id: context.req.param("id"),
        type: "catalog_release_candidate",
      });
    }
    if (context.get("principal").principalKind !== "human") {
      throw new ApiError(
        403,
        "human_principal_required",
        "A human operator must inspect candidates.",
      );
    }
    const data = await getPrivateCatalogCandidate(
      context.env.DB,
      context.req.param("id"),
      context.env.ENVIRONMENT,
    );
    context.header("Cache-Control", "private, no-store");
    return context.json({ data, meta: { requestId: context.get("requestId") } });
  });
  app.get("/admin/catalog/releases/preview-candidates/:id/status", async (context) => {
    for (const permission of [
      "catalog.read",
      "identity.read",
      "policies.read",
      "content.read",
      "navigation.read",
      "settings.read",
    ] as const) {
      await requirePermission(context, permission, {
        id: context.req.param("id"),
        type: "catalog_release_candidate",
      });
    }
    if (context.get("principal").principalKind !== "human") {
      throw new ApiError(
        403,
        "human_principal_required",
        "A human operator must inspect candidates.",
      );
    }
    const candidate = await getPrivateCatalogCandidateStatus(
      context.env.DB,
      context.req.param("id"),
      context.env.ENVIRONMENT,
    );
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: candidate,
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post(
    "/admin/catalog/releases/preview-candidates/:id/abandon",
    idempotency("catalog.candidate.abandon"),
    async (context) => {
      for (const permission of [
        "catalog.publish",
        "catalog.read",
        "identity.read",
        "policies.read",
        "content.read",
        "navigation.read",
        "settings.read",
      ] as const) {
        await requirePermission(context, permission, {
          id: context.req.param("id"),
          type: "catalog_release_candidate",
        });
      }
      const input = await parseJson(
        context,
        z.object({ reason: optionalAuditReasonSchema }).strict(),
      );
      const data = await abandonPrivateCatalogCandidate(
        context,
        context.req.param("id"),
        input.reason,
      );
      context.header("Cache-Control", "private, no-store");
      return context.json({ data, meta: { requestId: context.get("requestId") } });
    },
  );
  app.get("/admin/storefront-experiences/catalog-releases", async (context) => {
    await requirePermission(context, "themes.preview", { type: "storefront_catalog_release" });
    await requirePermission(context, "catalog.read", { type: "catalog_release" });
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await listStorefrontCatalogReleases(context.env),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/storefront-experiences/catalog-releases/:id", async (context) => {
    await requirePermission(context, "themes.preview", { type: "storefront_catalog_release" });
    await requireCatalogReleaseRead(context, context.req.param("id"));
    const release = await getCanonicalDeployedCatalogRelease(context.env.DB, context.req.param("id"), { allowPrivateCandidate: true, environment: context.env.ENVIRONMENT, principalKind: context.get("principal").principalKind });
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: {
      id: release.releaseId, approvedAt: release.generatedAt, deployedAt: null, environment: context.env.ENVIRONMENT,
      status: release.schemaVersion === 3 && release.purpose === "private-preview" ? "private-preview" : "deployed",
      products: release.products.map(({ id, name, slug }) => ({ id, name, slug, kind: "product" })),
      collections: release.collections.map(({ id, name, slug }) => ({ id, name, slug, kind: "collection" })),
      destinations: storefrontDestinationsForRelease(release),
      menus: release.schemaVersion === 3 ? release.navigation.map(({ id, placement }) => ({ id, placement })) : [],
    } });
  });
  app.get("/admin/storefront-experiences/catalog-releases/:id/resources", async (context) => {
    await requirePermission(context, "themes.preview", {
      id: context.req.param("id"),
      type: "catalog_release",
    });
    await requireCatalogReleaseRead(context, context.req.param("id"));
    const kind = storefrontResourceKindSchema.safeParse(context.req.query("kind"));
    if (!kind.success) {
      throw new ApiError(422, "storefront_resource_kind_invalid", "Select a valid resource kind.");
    }
    const page = Math.max(Number.parseInt(context.req.query("page") ?? "1", 10) || 1, 1);
    const pageSize = Math.min(
      Math.max(Number.parseInt(context.req.query("pageSize") ?? "20", 10) || 20, 1),
      100,
    );
    return context.json({
      ...(await listStorefrontCatalogResources(
        context.env.DB,
        context.req.param("id"),
        {
          kind: kind.data,
          page,
          pageSize,
          query: context.req.query("query") ?? "",
        },
        {
          environment: context.env.ENVIRONMENT,
          principalKind: context.get("principal").principalKind,
        },
      )),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/storefront-experiences/media", async (context) => {
    const selectedKey = context.req.query("selectedKey");
    await requirePermission(context, selectedKey ? "themes.read" : "themes.write", {
      type: "storefront_media",
    });
    if (!selectedKey?.startsWith("catalog/theme-media/"))
      await requirePermission(context, "catalog.read", { type: "media" });
    context.header("Cache-Control", "private, no-store");
    const page = Math.max(Number.parseInt(context.req.query("page") ?? "1", 10) || 1, 1);
    const pageSize = Math.min(
      Math.max(Number.parseInt(context.req.query("pageSize") ?? "24", 10) || 24, 1),
      100,
    );
    const result = await listCatalogMedia(context.env, {
      page,
      pageSize,
      themeMedia: true,
      ...(selectedKey ? { keys: [selectedKey] } : {}),
      query: context.req.query("query") ?? "",
    });
    return context.json({
      data: result.data,
      meta: {
        page: result.page,
        pageSize: result.pageSize,
        requestId: context.get("requestId"),
        total: result.total,
      },
    });
  });
  app.post("/admin/storefront-experiences/media", async (context) =>
    context.json({ data: await uploadThemeMedia(context) }, 201),
  );
  app.post(
    "/admin/storefront-experiences/drafts",
    async (context, next) => {
      await requirePermission(context, "themes.write", {
        type: "storefront_experience_draft",
      });
      await next();
    },
    idempotency("storefront.experience.draft.create"),
    async (context) => {
      const input = await parseJson(context, createStorefrontExperienceDraftRequestSchema);
      return context.json(
        {
          data: await createStorefrontExperienceDraft(
            context,
            input,
            options.storefrontExperienceServiceOptions,
          ),
          meta: { requestId: context.get("requestId") },
        },
        201,
      );
    },
  );
  app.get("/admin/storefront-experiences/drafts", async (context) => {
    await requirePermission(context, "themes.read", {
      type: "storefront_experience_draft",
    });
    return context.json({
      data: await listStorefrontExperienceDrafts(context.env.DB),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/storefront-experiences/drafts/:id", async (context) => {
    await requirePermission(context, "themes.read", {
      id: context.req.param("id"),
      type: "storefront_experience_draft",
    });
    return context.json({
      data: await getStorefrontExperienceDraft(context.env.DB, context.req.param("id")),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/admin/storefront-experiences/drafts/:id/library-actions", async (context, next) => {
    await requirePermission(context, "themes.write", { type: "storefront_experience_draft", id: context.req.param("id") });
    await next();
  }, idempotency("storefront.draft.library"), async (context) => {
    const input = await parseJson(context, storefrontDraftLibraryActionSchema);
    const data = await applyDraftLibraryAction(context, context.req.param("id"), input);
    return context.json({ data }, input.kind === "copy" ? 201 : 200);
  });
  app.get("/admin/storefront-experiences/drafts/:id/editor-definition", async (context) => {
    await requirePermission(context, "themes.read", { type: "storefront_editor" });
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: await storefrontEditorDraftContext(context.env.DB, context.req.param("id")) });
  });
  app.post("/admin/storefront-experiences/drafts/:id/editor-sessions", async (context) => {
    requireAdminBrowserOrigin(context);
    await requirePermission(context, "themes.read", { type: "storefront_editor" });
    await requirePermission(context, "themes.preview", { type: "storefront_editor" });
    await requirePermission(context, "settings.read", { type: "storefront_editor" });
    const input = await parseJson(context, z.object({ catalogReleaseId: z.string().min(1).max(100).optional() }).strict());
    if (input.catalogReleaseId) await requireCatalogReleaseRead(context, input.catalogReleaseId);
    else await requirePermission(context, "catalog.read", { type: "storefront_editor" });
    context.header("Cache-Control", "private, no-store");
    return context.json({ data: await createEditorSession(context, context.req.param("id"), input.catalogReleaseId) }, 201);
  });
  app.get("/admin/storefront-editor/sessions/:id", async (context) => {
    await requirePermission(context, "themes.read", { type: "storefront_editor" });
    await requirePermission(context, "themes.preview", { type: "storefront_editor" });
    await requirePermission(context, "settings.read", { type: "storefront_editor" });
    const session = await editorSessionRecord(context, context.req.param("id"));
    context.header("Cache-Control", "private, no-store");
    if (session.catalog_release_id === null) {
      await requirePermission(context, "catalog.read", { type: "storefront_editor" });
      if (context.req.query("check") === "1") return context.json({ data: { expiresAt: session.expires_at } });
    } else {
      await requireCatalogReleaseRead(context, session.catalog_release_id);
    }
    return context.json({ data: await editorSessionContext(context, session) });
  });
  app.get("/admin/storefront-experiences/drafts/:id/operator-run", async (context) => {
    await requirePermission(context, "themes.read", {
      id: context.req.param("id"),
      type: "storefront_experience_draft",
    });
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await getFashionStagingOperatorRunForDraft(context.env.DB, context.req.param("id")),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/storefront-experiences/drafts/:id/preview-context", async (context) => {
    const draftId = context.req.param("id");
    await requirePermission(context, "themes.preview", {
      id: draftId,
      type: "storefront_experience_draft",
    });
    const input = validatedQuery(context, storefrontPreviewContextQuerySchema);
    if (input.catalogReleaseId) {
      await requireCatalogReleaseRead(context, input.catalogReleaseId);
    }
    return context.json({
      data: await getLatestStorefrontExperiencePreview(
        context.env.DB,
        draftId,
        input.draftVersion,
        input.catalogReleaseId,
        input.includeProgress === "1",
      ),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.put(
    "/admin/storefront-experiences/drafts/:id",
    async (context, next) => {
      await requirePermission(context, "themes.write", {
        id: context.req.param("id"),
        type: "storefront_experience_draft",
      });
      await next();
    },
    idempotency("storefront.experience.draft.update"),
    async (context) => {
      const input = await parseJson(context, updateStorefrontExperienceDraftRequestSchema);
      return context.json({
        data: await updateStorefrontExperienceDraft(
          context,
          context.req.param("id"),
          input,
          options.storefrontExperienceServiceOptions,
        ),
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  app.post(
    "/admin/storefront-experiences/drafts/:id/block-commands",
    async (context, next) => {
      await requirePermission(context, "themes.write", {
        id: context.req.param("id"),
        type: "storefront_experience_draft",
      });
      await next();
    },
    idempotency("storefront.experience.block.command"),
    async (context) => {
      const input = await parseJson(context, storefrontExperienceBlockCommandRequestSchema);
      if (input.catalogReleaseId) {
        await requireCatalogReleaseRead(context, input.catalogReleaseId);
      }
      return context.json({
        data: await applyStorefrontExperienceBlockCommand(
          context,
          context.req.param("id"),
          input,
          options.storefrontExperienceServiceOptions,
        ),
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  app.post(
    "/admin/storefront-experiences/drafts/:id/successors",
    async (context, next) => {
      await requirePermission(context, "themes.write", {
        id: context.req.param("id"),
        type: "storefront_experience_draft",
      });
      await next();
    },
    idempotency("storefront.experience.draft.successor.create"),
    async (context) => {
      const input = await parseJson(context, createStorefrontExperienceSuccessorRequestSchema);
      return context.json(
        {
          data: await createStorefrontExperienceSuccessor(
            context,
            context.req.param("id"),
            input,
            options.storefrontExperienceServiceOptions,
          ),
          meta: { requestId: context.get("requestId") },
        },
        201,
      );
    },
  );
  app.post(
    "/admin/storefront-experiences/drafts/:id/validate",
    async (context, next) => {
      await requirePermission(context, "themes.write", {
        id: context.req.param("id"),
        type: "storefront_experience_draft",
      });
      await next();
    },
    idempotency("storefront.experience.draft.validate"),
    async (context) => {
      const input = await parseJson(context, validateStorefrontExperienceDraftRequestSchema);
      if (input.catalogReleaseId) {
        await requireCatalogReleaseRead(context, input.catalogReleaseId);
      }
      return context.json({
        data: await validateStorefrontExperienceDraft(
          context,
          context.req.param("id"),
          input.expectedVersion,
          input.reason,
          input.catalogReleaseId,
          options.storefrontExperienceServiceOptions,
        ),
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  app.post(
    "/admin/storefront-experiences/drafts/:id/preview",
    async (context, next) => {
      await requirePermission(context, "themes.preview", {
        id: context.req.param("id"),
        type: "storefront_experience_draft",
      });
      await next();
    },
    idempotency("storefront.experience.preview.create"),
    async (context) => {
      const input = await parseJson(context, resolveStorefrontExperienceDraftRequestSchema);
      if (input.catalogReleaseId) {
        await requireCatalogReleaseRead(context, input.catalogReleaseId);
      }
      const snapshot = await createStorefrontExperiencePreviewSnapshot(
        context,
        context.req.param("id"),
        input.expectedVersion,
        input.reason,
        input.catalogReleaseId,
        options.storefrontExperienceServiceOptions,
      );
      const operatorRun = await getFashionStagingOperatorRunForDraft(
        context.env.DB,
        context.req.param("id"),
      );
      if (
        operatorRun?.status === "awaiting_operator" &&
        input.catalogReleaseId !== operatorRun.catalogReleaseId
      ) {
        throw new ApiError(
          409,
          "fashion_u8_operator_catalog_release_mismatch",
          "The run-bound preview must use the Catalog Release frozen by the Fashion U8 operator run.",
        );
      }
      const build = await triggerStorefrontExperienceBuild(
        context,
        snapshot.id,
        operatorRun?.status === "awaiting_operator"
          ? manualFashionPreparationBuildTrigger(context.env)
          : (options.experienceBuildTrigger ?? defaultExperienceBuildTrigger(context.env)),
        input.catalogReleaseId,
      );
      return context.json(
        {
          data: { build, snapshot },
          meta: { requestId: context.get("requestId") },
        },
        202,
      );
    },
  );
  app.post(
    "/admin/storefront-experiences/drafts/:id/approve",
    async (context, next) => {
      await requirePermission(context, "themes.approve", {
        id: context.req.param("id"),
        type: "storefront_experience_draft",
      });
      await next();
    },
    idempotency("storefront.experience.approve"),
    async (context) => {
      const input = await parseJson(context, approveStorefrontExperienceDraftRequestSchema);
      if (input.catalogReleaseId) {
        await requireCatalogReleaseRead(context, input.catalogReleaseId);
      }
      return context.json({
        data: await approveStorefrontExperienceDraft(
          context,
          context.req.param("id"),
          input.expectedVersion,
          input.reason,
          input.catalogReleaseId,
          options.storefrontExperienceServiceOptions,
        ),
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  app.post(
    "/admin/storefront-experiences/snapshots/:id/build",
    async (context, next) => {
      await requirePermission(context, "themes.preview", {
        id: context.req.param("id"),
        type: "storefront_experience_snapshot",
      });
      await next();
    },
    idempotency("storefront.experience.snapshot.build"),
    async (context) => {
      const input = await parseJson(context, createStorefrontExperienceBuildRequestSchema);
      await requireCatalogReleaseRead(context, input.catalogReleaseId);
      if (input.manualDispatch) assertManualFashionPreparationNamespace(context.env);
      const snapshot = await getStorefrontExperienceSnapshot(
        context.env.DB,
        context.req.param("id"),
      );
      if (snapshot.kind !== "approved") {
        throw new ApiError(
          409,
          "storefront_experience_snapshot_not_approved",
          "Only an approved immutable storefront experience snapshot can start this build.",
        );
      }
      assertStorefrontThemePackageActivatable(
        snapshot.themeId,
        snapshot.themeVersion,
        snapshot.configurationSchemaVersion,
        options.storefrontExperienceServiceOptions,
      );
      return context.json(
        {
          data: await triggerStorefrontExperienceBuild(
            context,
            snapshot.id,
            input.manualDispatch
              ? manualFashionPreparationBuildTrigger(context.env)
              : (options.experienceBuildTrigger ?? defaultExperienceBuildTrigger(context.env)),
            input.catalogReleaseId,
          ),
          meta: { requestId: context.get("requestId") },
        },
        202,
      );
    },
  );
  app.post(
    "/admin/storefront-experiences/drafts/:id/migrations/dry-run",
    async (context, next) => {
      await requirePermission(context, "themes.write", {
        id: context.req.param("id"),
        type: "storefront_experience_draft",
      });
      await next();
    },
    idempotency("storefront.experience.migration.dry-run"),
    async (context) => {
      const input = await parseJson(context, storefrontExperienceMigrationDryRunRequestSchema);
      if (input.catalogReleaseId) {
        await requireCatalogReleaseRead(context, input.catalogReleaseId);
      }
      return context.json({
        data: await dryRunStorefrontExperienceMigration(
          context,
          context.req.param("id"),
          input,
          options.storefrontExperienceServiceOptions,
        ),
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  app.post(
    "/admin/storefront-experiences/drafts/:id/migrations/approve",
    async (context, next) => {
      await requirePermission(context, "themes.approve", {
        id: context.req.param("id"),
        type: "storefront_experience_draft",
      });
      await next();
    },
    idempotency("storefront.experience.migration.approve"),
    async (context) => {
      const input = await parseJson(context, approveStorefrontExperienceMigrationRequestSchema);
      return context.json(
        {
          data: await approveStorefrontExperienceMigration(
            context,
            context.req.param("id"),
            input.migrationId,
            input.expectedVersion,
            input.reason,
            options.storefrontExperienceServiceOptions,
          ),
          meta: { requestId: context.get("requestId") },
        },
        201,
      );
    },
  );
  app.get("/admin/storefront-experiences/snapshots/:id", async (context) => {
    await requirePermission(context, "themes.read", {
      id: context.req.param("id"),
      type: "storefront_experience_snapshot",
    });
    return context.json({
      data: await getStorefrontExperienceSnapshot(context.env.DB, context.req.param("id")),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/storefront-experiences/builds/:id", async (context) => {
    await requirePermission(context, "themes.preview", {
      id: context.req.param("id"),
      type: "storefront_preview_build",
    });
    return context.json({
      data: await getStorefrontExperienceBuild(context.env.DB, context.req.param("id")),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/admin/storefront-experiences/snapshots/:id/grants", async (context) => {
    await requirePermission(context, "themes.preview", {
      id: context.req.param("id"),
      type: "storefront_experience_snapshot",
    });
    const input = await parseJson(context, createStorefrontPreviewGrantRequestSchema);
    if (input.catalogReleaseId) {
      await requireCatalogReleaseRead(context, input.catalogReleaseId);
    }
    return context.json(
      {
        data: await createStorefrontPreviewGrant(
          context,
          context.req.param("id"),
          input.origin,
          input.reason,
          input.catalogReleaseId,
          options.storefrontExperienceServiceOptions,
        ),
        meta: { requestId: context.get("requestId") },
      },
      201,
    );
  });
  app.post(
    "/admin/storefront-experiences/snapshots/:id/revoke",
    async (context, next) => {
      await requirePermission(context, "themes.preview", {
        id: context.req.param("id"),
        type: "storefront_experience_snapshot",
      });
      await next();
    },
    idempotency("storefront.preview.access.revoke"),
    async (context) => {
      const input = await parseJson(context, revokeStorefrontPreviewAccessRequestSchema);
      return context.json({
        data: await revokeStorefrontPreviewAccess(context, context.req.param("id"), input.reason),
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  app.get("/admin/settings/setup-guide", async (context) => {
    await requirePermission(context, "settings.read", { type: "setting" });
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await getSetupGuide(context),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/settings/setup-guide/destinations", (context) => {
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: getSetupGuideDestinations(context),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/settings/launch", async (context) => {
    await requirePermission(context, "settings.read", { type: "setting" });
    return context.json({
      data: await getLaunchConfiguration(context),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/settings/contact", async (context) => {
    await requirePermission(context, "settings.read", { id: "contact_profile", type: "setting" });
    return context.json({
      data: await getContactSettings(context),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.put(
    "/admin/settings/contact",
    async (context, next) => {
      await requirePermission(context, "settings.write", {
        id: "contact_profile",
        type: "setting",
      });
      await next();
    },
    idempotency("settings.contact.update"),
    async (context) => {
      const input = await parseJson(context, updateContactSettingsRequestSchema);
      return context.json({
        data: await updateContactSettings(context, input),
        meta: { requestId: context.get("requestId") },
      });
    },
  );

  app.get("/admin/settings/store-identity", async (context) => {
    await requirePermission(context, "identity.read", {
      id: "identity.primary",
      type: "store_identity",
    });
    return context.json({ data: await getStoreIdentity(context.env.DB) });
  });

  app.get("/admin/settings/store-identity/media", async (context) => {
    await requirePermission(context, "identity.read", { type: "identity_media" });
    context.header("Cache-Control", "private, no-store");
    const page = Math.max(Number.parseInt(context.req.query("page") ?? "1", 10) || 1, 1);
    const pageSize = Math.min(
      Math.max(Number.parseInt(context.req.query("pageSize") ?? "24", 10) || 24, 1),
      100,
    );
    const result = await listCatalogMedia(context.env, {
      page,
      pageSize,
      identityMedia: true,
      selectedId: context.req.query("selected"),
      query: context.req.query("query") ?? "",
    });
    return context.json({
      data: result.data,
      meta: { page: result.page, pageSize: result.pageSize, total: result.total },
    });
  });

  app.post("/admin/settings/store-identity/media", async (context) =>
    context.json({ data: await uploadStoreIdentityMedia(context) }, 201),
  );

  app.put(
    "/admin/settings/store-identity",
    async (context, next) => {
      await requirePermission(context, "identity.write", {
        id: "identity.primary",
        type: "store_identity",
      });
      await next();
    },
    idempotency("identity.update"),
    async (context) => {
      const input = await parseJson(context, updateStoreIdentityRequestSchema);
      return context.json({ data: await updateStoreIdentity(context, input) });
    },
  );

  app.get("/admin/settings/policies", async (context) => {
    await requirePermission(context, "policies.read", { type: "policy" });
    const query = z
      .object({
        cursor: z
          .string()
          .regex(/^(privacy|returns|shipping|terms):[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/)
          .optional(),
        limit: z.coerce.number().int().min(1).max(100).default(50),
      })
      .strict()
      .safeParse(context.req.query());
    if (!query.success)
      throw new ApiError(422, "policy_list_query_invalid", "Select a valid Policy page.");
    const page = await listPolicies(context.env.DB, query.data);
    return context.json({ data: page.data, meta: { nextCursor: page.nextCursor } });
  });

  app.post(
    "/admin/settings/policies",
    async (context, next) => {
      await requirePermission(context, "policies.write", { type: "policy" });
      await next();
    },
    idempotency("policies.create"),
    async (context) => {
      const input = await parseJson(context, createPolicyRequestSchema);
      return context.json({ data: await createPolicy(context, input) }, 201);
    },
  );

  app.put(
    "/admin/settings/policies/:id",
    async (context, next) => {
      await requirePermission(context, "policies.write", {
        id: context.req.param("id"),
        type: "policy",
      });
      await next();
    },
    idempotency("policies.update"),
    async (context) => {
      const input = await parseJson(context, updatePolicyRequestSchema);
      return context.json({ data: await updatePolicy(context, context.req.param("id"), input) });
    },
  );

  app.get("/admin/settings/policies/:id/review", async (context) => {
    await requirePermission(context, "policies.read", {
      id: context.req.param("id"),
      type: "policy",
    });
    const rawVersion = context.req.query("version");
    const version =
      rawVersion === undefined
        ? undefined
        : z.coerce.number().int().positive().safeParse(rawVersion);
    if (version && !version.success)
      throw new ApiError(422, "policy_version_invalid", "Select a valid Policy version.");
    return context.json({
      data: await reviewPolicy(
        context.env.DB,
        context.req.param("id"),
        version?.success ? version.data : undefined,
      ),
    });
  });

  const policyTransition =
    (
      action: "approve" | "publish" | "archive",
      permission: "policies.approve" | "policies.publish",
    ) =>
    async (context: Context<ApiEnvironment>) => {
      const id = context.req.param("id")!;
      await requirePermission(context, permission, {
        id,
        type: "policy",
      });
      const input = await parseJson(context, policyTransitionRequestSchema);
      const operation =
        action === "approve" ? approvePolicy : action === "publish" ? publishPolicy : archivePolicy;
      return context.json({ data: await operation(context, id, input) });
    };

  app.post(
    "/admin/settings/policies/:id/approve",
    async (context, next) => {
      await requirePermission(context, "policies.approve", {
        id: context.req.param("id"),
        type: "policy",
      });
      await next();
    },
    idempotency("policies.approve"),
    policyTransition("approve", "policies.approve"),
  );
  app.post(
    "/admin/settings/policies/:id/publish",
    async (context, next) => {
      await requirePermission(context, "policies.publish", {
        id: context.req.param("id"),
        type: "policy",
      });
      await next();
    },
    idempotency("policies.publish"),
    policyTransition("publish", "policies.publish"),
  );
  app.post(
    "/admin/settings/policies/:id/archive",
    async (context, next) => {
      await requirePermission(context, "policies.publish", {
        id: context.req.param("id"),
        type: "policy",
      });
      await next();
    },
    idempotency("policies.archive"),
    policyTransition("archive", "policies.publish"),
  );

  const contentRoutes = <T extends "articles" | "pages">(
    plural: T,
    operations: T extends "pages"
      ? {
          archive: typeof archivePage;
          create: typeof createPage;
          get: typeof getPage;
          list: typeof listPages;
          publish: typeof publishPage;
          update: typeof updatePage;
        }
      : {
          archive: typeof archiveArticle;
          create: typeof createArticle;
          get: typeof getArticle;
          list: typeof listArticles;
          publish: typeof publishArticle;
          update: typeof updateArticle;
        },
    writeSchema: T extends "pages"
      ? typeof contentPageWriteRequestSchema
      : typeof contentArticleWriteRequestSchema,
  ) => {
    const base = `/admin/content/${plural}`;
    const resourceType = plural === "pages" ? "page" : "article";
    app.get(base, async (context) => {
      await requirePermission(context, "content.read", { type: resourceType });
      const query = contentListQuerySchema.safeParse(context.req.query());
      if (!query.success)
        throw new ApiError(422, "content_list_query_invalid", "Select a valid Content page.");
      const result = await operations.list(context.env.DB, query.data);
      return context.json({ data: result.data, meta: { total: result.total } });
    });
    app.get(`${base}/:id`, async (context) => {
      await requirePermission(context, "content.read", {
        id: context.req.param("id"),
        type: resourceType,
      });
      return context.json({ data: await operations.get(context.env.DB, context.req.param("id")) });
    });
    app.post(
      base,
      async (context, next) => {
        await requirePermission(context, "content.write", { type: resourceType });
        await next();
      },
      idempotency(`content.${resourceType}.create`),
      async (context) => {
        const input = await parseJson(context, writeSchema);
        return context.json({ data: await operations.create(context, input as never) }, 201);
      },
    );
    app.put(
      `${base}/:id`,
      async (context, next) => {
        await requirePermission(context, "content.write", {
          id: context.req.param("id"),
          type: resourceType,
        });
        await next();
      },
      idempotency(`content.${resourceType}.update`),
      async (context) => {
        const input = await parseJson(context, writeSchema);
        return context.json({
          data: await operations.update(context, context.req.param("id"), input as never),
        });
      },
    );
    for (const action of ["publish", "archive"] as const) {
      app.post(
        `${base}/:id/${action}`,
        async (context, next) => {
          await requirePermission(context, "content.publish", {
            id: context.req.param("id"),
            type: resourceType,
          });
          await next();
        },
        idempotency(`content.${resourceType}.${action}`),
        async (context) => {
          const input = await parseJson(context, contentTransitionRequestSchema);
          return context.json({
            data: await operations[action](context, context.req.param("id"), input),
          });
        },
      );
    }
  };

  app.get("/admin/content/media", async (context) => {
    await requirePermission(context, "content.read", { type: "content_media" });
    context.header("Cache-Control", "private, no-store");
    const page = Math.max(Number.parseInt(context.req.query("page") ?? "1", 10) || 1, 1);
    const pageSize = Math.min(
      Math.max(Number.parseInt(context.req.query("pageSize") ?? "24", 10) || 24, 1),
      100,
    );
    const result = await listCatalogMedia(context.env, {
      page,
      pageSize,
      selectedId: context.req.query("selected"),
      query: context.req.query("query") ?? "",
    });
    return context.json({
      data: result.data,
      meta: { page: result.page, pageSize: result.pageSize, total: result.total },
    });
  });

  contentRoutes(
    "pages",
    {
      archive: archivePage,
      create: createPage,
      get: getPage,
      list: listPages,
      publish: publishPage,
      update: updatePage,
    },
    contentPageWriteRequestSchema,
  );

  for (const [path, readPermission, scope] of [
    ["/admin/storefront/navigation/resources", "navigation.read", "navigation"],
    ["/admin/content/resources", "content.read", "content"],
    ["/admin/settings/policies/resources", "policies.read", "policy"],
  ] as const) {
    app.get(path, async (context) => {
      await requirePermission(context, readPermission, { type: `${scope}-resource` });
      const input = validatedQuery(
        context,
        z
          .object({
            kind: storefrontResourceKindSchema,
            page: z.coerce.number().int().positive().default(1),
            pageSize: z.coerce.number().int().min(1).max(100).default(12),
            query: z.string().trim().max(120).default(""),
            selected: z.string().min(1).max(160).optional(),
          })
          .strict(),
      );
      const permission =
        input.kind === "collection" || input.kind === "product"
          ? "catalog.read"
          : input.kind === "policy"
            ? "policies.read"
            : "content.read";
      await requirePermission(context, permission, { type: `${scope}-${input.kind}-resource` });
      return context.json(await listNavigationResources(context.env.DB, input));
    });
  }

  for (const placement of ["header", "footer"] as const satisfies readonly NavigationPlacement[]) {
    const base = `/admin/storefront/navigation/${placement}`;
    app.get(base, async (context) => {
      await requirePermission(context, "navigation.read", {
        id: `menu.${placement}`,
        type: "navigation-menu",
      });
      return context.json({ data: await getNavigationMenu(context.env.DB, placement) });
    });
    app.put(
      base,
      async (context, next) => {
        await requirePermission(context, "navigation.write", {
          id: `menu.${placement}`,
          type: "navigation-menu",
        });
        await next();
      },
      idempotency(`navigation.${placement}.save`),
      async (context) => {
        const input = await parseJson(context, navigationMenuWriteRequestSchema);
        return context.json({ data: await saveNavigationMenu(context, placement, input) });
      },
    );
    for (const action of ["publish", "archive"] as const) {
      app.post(
        `${base}/${action}`,
        async (context, next) => {
          await requirePermission(context, "navigation.publish", {
            id: `menu.${placement}`,
            type: "navigation-menu",
          });
          await next();
        },
        idempotency(`navigation.${placement}.${action}`),
        async (context) => {
          const input = await parseJson(context, navigationTransitionRequestSchema);
          return context.json({
            data: await transitionNavigationMenu(
              context,
              placement,
              input,
              action,
              options.navigationTransitionBeforeCommit,
            ),
          });
        },
      );
    }
  }
  contentRoutes(
    "articles",
    {
      archive: archiveArticle,
      create: createArticle,
      get: getArticle,
      list: listArticles,
      publish: publishArticle,
      update: updateArticle,
    },
    contentArticleWriteRequestSchema,
  );

  app.get("/admin/settings/shipping", async (context) => {
    await requirePermission(context, "settings.read", { type: "shipping_zone" });
    return context.json({
      data: await listShippingZones(context.env.DB),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.put(
    "/admin/settings/shipping/zones/:id",
    async (context, next) => {
      await requirePermission(context, "settings.write", {
        id: context.req.param("id"),
        type: "shipping_zone",
      });
      await next();
    },
    idempotency("shipping.zone.upsert"),
    async (context) => {
      const input = await parseJson(context, upsertShippingZoneRequestSchema);
      const zoneId = publicIdSchema.safeParse(context.req.param("id"));
      if (!zoneId.success) {
        throw new ApiError(422, "shipping_zone_id_invalid", "The shipping zone ID is invalid.");
      }
      if (input.zone.id && input.zone.id !== zoneId.data) {
        throw new ApiError(
          422,
          "shipping_zone_id_mismatch",
          "The shipping zone path and payload identifiers must match.",
        );
      }
      return context.json({
        data: await upsertShippingZone(context, {
          ...input,
          zone: { ...input.zone, id: zoneId.data },
        }),
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  app.post(
    "/admin/settings/shipping/zones",
    async (context, next) => {
      await requirePermission(context, "settings.write", { type: "shipping_zone" });
      await next();
    },
    idempotency("shipping.zone.upsert"),
    async (context) => {
      const input = await parseJson(context, upsertShippingZoneRequestSchema);
      if (input.zone.id) {
        throw new ApiError(
          422,
          "shipping_zone_id_unexpected",
          "Create requests must not provide a shipping zone identifier.",
        );
      }
      return context.json(
        {
          data: await upsertShippingZone(context, input),
          meta: { requestId: context.get("requestId") },
        },
        201,
      );
    },
  );
  app.put(
    "/admin/settings/launch",
    async (context, next) => {
      await requirePermission(context, "settings.write", {
        id: "launch_configuration",
        type: "setting",
      });
      await next();
    },
    idempotency("settings.launch.update"),
    async (context) => {
      const input = await parseJson(context, updateLaunchConfigurationRequestSchema);
      return context.json({
        data: await updateLaunchConfiguration(context, input),
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  app.get("/admin/audit", async (context) => {
    await requirePermission(context, "audit.read", { type: "audit_event" });
    const input = validatedQuery(context, auditQuerySchema);
    const result = await listAuditEvents(context.env.DB, input);
    return context.json({
      data: result.data,
      meta: { nextCursor: result.nextCursor, requestId: context.get("requestId") },
    });
  });
  app.get("/admin/operations/health", async (context) => {
    await requirePermission(context, "settings.read", { type: "operational_health" });
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await getOperationalHealth(context.env),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/privacy/requests", async (context) => {
    await requirePermission(context, "privacy.manage", { type: "privacy_request" });
    const query = validatedQuery(context, privacyRequestListQuerySchema);
    const { data, total } = await listPrivacyRequests(context.env.DB, query);
    return context.json({ data, meta: { requestId: context.get("requestId"), total } });
  });
  app.post(
    "/admin/privacy/requests",
    async (context, next) => {
      await requirePermission(context, "privacy.manage", { type: "privacy_request" });
      await next();
    },
    idempotency("privacy.requests.create"),
    async (context) => {
      const input = await parseJson(context, createPrivacyRequestSchema);
      return context.json(
        {
          data: await createPrivacyRequest(context, input),
          meta: { requestId: context.get("requestId") },
        },
        201,
      );
    },
  );
  app.get("/admin/privacy/requests/:id/download", async (context) => {
    await requirePermission(context, "privacy.manage", {
      id: context.req.param("id"),
      type: "privacy_request",
    });
    return downloadPrivacyExport(context, context.req.param("id"));
  });
  app.get("/admin/catalog/reviews", async (context) => {
    await requirePermission(context, "reviews.moderate", { type: "product_review" });
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await listPendingProductReviews(context.env.DB, context.req.query("after")),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/catalog/reviews/:id", async (context) => {
    const id = context.req.param("id");
    await requirePermission(context, "reviews.moderate", { id, type: "product_review" });
    context.header("Cache-Control", "private, no-store");
    return context.json({
      data: await getProductReview(context.env.DB, id),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post(
    "/admin/catalog/reviews/:id/moderate",
    idempotency("reviews.moderate"),
    async (context) => {
      const id = context.req.param("id");
      await requirePermission(context, "reviews.moderate", { id, type: "product_review" });
      const input = await parseJson(context, moderateProductReviewSchema);
      context.header("Cache-Control", "private, no-store");
      return context.json({
        data: await moderateProductReview(context, id, input),
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  app.get("/admin/catalog/products", async (context) => {
    await requirePermission(context, "catalog.read", { type: "product" });
    return context.json(await listProducts(context));
  });
  app.get("/admin/catalog/categories", async (context) => {
    await requirePermission(context, "catalog.read", { type: "category" });
    return context.json({
      data: await listProductTags(context.env.DB),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/catalog/collections", async (context) => {
    await requirePermission(context, "catalog.read", { type: "collection" });
    const input = validatedQuery(context, collectionListQuerySchema);
    return context.json(await listCollections(context, input));
  });
  app.get("/admin/catalog/collections/media", async (context) => {
    await requirePermission(context, "catalog.read", { type: "collection_media" });
    context.header("Cache-Control", "private, no-store");
    const page = Math.max(Number.parseInt(context.req.query("page") ?? "1", 10) || 1, 1);
    const pageSize = Math.min(
      Math.max(Number.parseInt(context.req.query("pageSize") ?? "24", 10) || 24, 1),
      100,
    );
    const result = await listCatalogMedia(context.env, {
      page,
      pageSize,
      selectedId: context.req.query("selected"),
      query: context.req.query("query") ?? "",
    });
    return context.json({
      data: result.data,
      meta: { page: result.page, pageSize: result.pageSize, total: result.total },
    });
  });
  app.get("/admin/catalog/collections/:id", async (context) => {
    const id = context.req.param("id");
    await requirePermission(context, "catalog.read", { id, type: "collection" });
    return context.json({
      data: await getCollection(context.env.DB, id, context.env.ENVIRONMENT),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/admin/catalog/collections", async (context) => {
    await requirePermission(context, "catalog.write", { type: "collection" });
    const input = await parseJson(context, collectionWriteRequestSchema);
    if (input.status === "published" || input.status === "archived") {
      await requirePermission(context, "catalog.publish", { type: "collection" });
    }
    return context.json(
      {
        data: await createCollection(context, input),
        meta: { requestId: context.get("requestId") },
      },
      201,
    );
  });
  app.put("/admin/catalog/collections/:id", async (context) => {
    const id = context.req.param("id");
    await requirePermission(context, "catalog.write", { id, type: "collection" });
    const input = await parseJson(context, collectionWriteRequestSchema);
    if (input.status === "published" || input.status === "archived") {
      await requirePermission(context, "catalog.publish", { id, type: "collection" });
    }
    return context.json({
      data: await updateCollection(context, id, input),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/catalog/products/:id", async (context) => {
    await requirePermission(context, "catalog.read", {
      id: context.req.param("id"),
      type: "product",
    });
    const detail = await getProduct(context.env.DB, context.req.param("id"));
    return context.json({
      data: {
        ...detail,
        media: detail.media.map((row) => ({
          ...row,
          url: catalogMediaUrl(context.env.MEDIA_PUBLIC_ORIGIN, row.r2_key),
        })),
      },
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post("/admin/catalog/products", async (context) => {
    await requirePermission(context, "catalog.write", { type: "product" });
    const input = await parseJson(context, productDraftSchema);
    return context.json(
      {
        data: await createProduct(context, input),
        meta: { requestId: context.get("requestId") },
      },
      201,
    );
  });
  app.put("/admin/catalog/products/:id", async (context) => {
    const productId = context.req.param("id");
    await requirePermission(context, "catalog.write", { id: productId, type: "product" });
    const input = await parseJson(context, productUpdateSchema);
    return context.json({
      data: await updateProduct(context, productId, input),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.patch("/admin/catalog/products/:id/option-definitions", async (context) => {
    const productId = context.req.param("id");
    await requirePermission(context, "catalog.write", { id: productId, type: "product" });
    const input = await parseJson(context, productOptionDefinitionsInputSchema);
    return context.json({
      data: await updateProductOptionDefinitions(context, productId, input),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.patch("/admin/catalog/products/:id/presentation", async (context) => {
    const productId = context.req.param("id");
    await requirePermission(context, "catalog.write", { id: productId, type: "product" });
    const input = await parseJson(context, productPresentationInputSchema);
    return context.json({
      data: await updateProductPresentation(context, productId, input),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/catalog/products/:id/revisions", async (context) => {
    const productId = context.req.param("id");
    await requirePermission(context, "catalog.read", { id: productId, type: "product" });
    return context.json({
      data: await getPublishedProductRevisions(
        context.env.DB,
        productId,
        context.env.MEDIA_PUBLIC_ORIGIN,
      ),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.put("/admin/catalog/products/:id/revisions/draft", async (context) => {
    const productId = context.req.param("id");
    await requirePermission(context, "catalog.write", { id: productId, type: "product" });
    const input = await parseJson(context, publishedProductRevisionInputSchema);
    return context.json({
      data: await stagePublishedProductRevision(context, productId, input),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/catalog/products/:id/revisions/preview", async (context) => {
    const productId = context.req.param("id");
    await requirePermission(context, "catalog.read", { id: productId, type: "product" });
    const revisionId = context.req.query("revisionId")?.trim();
    if (!revisionId) {
      throw new ApiError(400, "product_revision_required", "Choose a staged Product revision.");
    }
    return context.json({
      data: await previewPublishedProductRevision(context, productId, revisionId),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.put("/admin/media/*", async (context) =>
    context.json(
      {
        data: await uploadCatalogMedia(context),
        meta: { requestId: context.get("requestId") },
      },
      201,
    ),
  );
  app.post("/admin/catalog/products/:id/preview", async (context) => {
    const productId = context.req.param("id");
    await requirePermission(context, "catalog.read", { id: productId, type: "product" });
    await getProduct(context.env.DB, productId);
    const secret = options.previewTokenSecret ?? context.env.PREVIEW_TOKEN_SECRET;
    if (!secret || secret.length < 32) {
      throw new ApiError(
        500,
        "preview_token_not_configured",
        "The preview token secret is not configured.",
      );
    }
    return context.json({
      data: await createPreviewToken(productId, secret),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post(
    "/admin/catalog/products/:id/publish",
    idempotency("catalog.publish"),
    async (context) => {
      const productId = context.req.param("id");
      await requirePermission(context, "catalog.publish", { id: productId, type: "product" });
      const input = await parseJson(context, publicationSchema);
      return context.json(
        {
          data: await publishProduct(
            context,
            productId,
            options.buildTrigger ?? defaultBuildTrigger(context.env),
            input.reason,
            input.expectedVersion,
          ),
          meta: { requestId: context.get("requestId") },
        },
        202,
      );
    },
  );
  app.post(
    "/admin/catalog/products/:id/revisions/publish",
    idempotency("catalog.publish"),
    async (context) => {
      const productId = context.req.param("id");
      await requirePermission(context, "catalog.publish", { id: productId, type: "product" });
      const input = await parseJson(context, publishedProductReleaseInputSchema);
      return context.json(
        {
          data: await publishPublishedProductRevision(
            context,
            productId,
            input,
            options.buildTrigger ?? defaultBuildTrigger(context.env),
          ),
          meta: { requestId: context.get("requestId") },
        },
        202,
      );
    },
  );
  app.get("/admin/inventory", async (context) => {
    await requirePermission(context, "inventory.read", { type: "inventory_item" });
    return context.json(await listInventory(context));
  });
  app.get("/admin/inventory/:variantId/:warehouseId", async (context) => {
    const variantId = context.req.param("variantId");
    const warehouseId = context.req.param("warehouseId");
    await requirePermission(context, "inventory.read", {
      id: variantId,
      type: "inventory_item",
    });
    return context.json(await getInventoryHistory(context, variantId, warehouseId));
  });
  app.post(
    "/admin/inventory/:variantId/:warehouseId/adjustments",
    idempotency("inventory.adjust"),
    async (context) => {
      const variantId = context.req.param("variantId");
      const warehouseId = context.req.param("warehouseId");
      await requirePermission(context, "inventory.adjust", {
        id: variantId,
        type: "inventory_item",
      });
      const input = await parseJson(context, inventoryAdjustmentRequestSchema);
      return context.json(await adjustInventory(context, variantId, warehouseId, input), 201);
    },
  );
  app.get("/admin/orders", async (context) => {
    await requirePermission(context, "orders.read", { type: "order" });
    return context.json(await listOrders(context));
  });
  app.get("/admin/reporting/defaults", async (context) => {
    await requirePermission(context, "reporting.read", { type: "commerce_report" });
    const { configuration } = await readLaunchConfiguration(context);
    context.header("Cache-Control", "no-store");
    return context.json({
      data: { defaultCurrency: configuration.defaultCurrency },
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/reporting/products", async (context) => {
    await requirePermission(context, "reporting.read", { type: "commerce_report" });
    const data = await getProductSalesReport(
      context.env,
      validatedQuery(context, productSalesQuerySchema),
    );
    context.header("Cache-Control", "no-store");
    return context.json({ data, meta: { requestId: context.get("requestId") } });
  });
  app.get("/admin/reporting/traffic", async (context) => {
    await requirePermission(context, "reporting.read", { type: "commerce_report" });
    const data = await getTrafficReport(context.env, validatedQuery(context, trafficQuerySchema));
    context.header("Cache-Control", "no-store");
    return context.json({ data, meta: { requestId: context.get("requestId") } });
  });
  app.get("/admin/reporting/revenue", async (context) => {
    await requirePermission(context, "reporting.read", { type: "commerce_report" });
    const input = validatedQuery(context, reportingQuerySchema);
    try {
      return context.json({
        data: await getRevenueReport(context.env.DB, context.env.ENVIRONMENT, input),
        meta: { requestId: context.get("requestId") },
      });
    } catch (error) {
      if (!(error instanceof Error) || !error.message.startsWith("reporting_")) throw error;
      throw new ApiError(422, error.message, "The reporting window is invalid.");
    }
  });
  app.get("/admin/reporting/orders", async (context) => {
    await requirePermission(context, "reporting.read", { type: "commerce_report" });
    const input = validatedQuery(context, reportOrderQuerySchema);
    try {
      const result = await listReportOrders(context.env.DB, context.env.ENVIRONMENT, {
        currency: input.currency,
        endDate: input.endDate,
        page: input.page,
        pageSize: input.pageSize,
        ...(input.query ? { query: input.query } : {}),
        startDate: input.startDate,
        timeZone: input.timeZone,
      });
      return context.json({
        data: result.data,
        meta: {
          currency: input.currency,
          endDate: input.endDate,
          page: result.page,
          pageSize: result.pageSize,
          requestId: context.get("requestId"),
          startDate: input.startDate,
          timeZone: input.timeZone,
          total: result.total,
        },
      });
    } catch (error) {
      if (!(error instanceof Error) || !error.message.startsWith("reporting_")) throw error;
      throw new ApiError(422, error.message, "The reporting window is invalid.");
    }
  });
  app.post(
    "/admin/reporting/exports",
    async (context, next) => {
      await requirePermission(context, "reporting.export", { type: "report_export" });
      await next();
    },
    idempotency("reporting.export"),
    async (context) => {
      const input = await parseJson(context, reportExportRequestSchema);
      try {
        return context.json(
          {
            data: await createReportExport(context, input),
            meta: { requestId: context.get("requestId") },
          },
          202,
        );
      } catch (error) {
        if (!(error instanceof Error) || !error.message.startsWith("reporting_")) throw error;
        throw new ApiError(422, error.message, "The reporting window is invalid.");
      }
    },
  );
  app.get("/admin/reporting/exports/:id", async (context) => {
    await requirePermission(context, "reporting.export", {
      id: context.req.param("id"),
      type: "report_export",
    });
    return context.json({
      data: await getReportExport(context, context.req.param("id")),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.get("/admin/reporting/exports/:id/download", async (context) => {
    await requirePermission(context, "reporting.export", {
      id: context.req.param("id"),
      type: "report_export",
    });
    return downloadReportExport(context, context.req.param("id"));
  });
  app.get("/admin/orders/:reference", async (context) => {
    const reference = context.req.param("reference");
    await requirePermission(context, "orders.read", { id: reference, type: "order" });
    return context.json({
      data: await getOrderDetail(context, reference),
      meta: { requestId: context.get("requestId") },
    });
  });
  app.post(
    "/admin/orders/:reference/fulfillment",
    async (context, next) => {
      const reference = context.req.param("reference");
      await requirePermission(context, "orders.fulfill", { id: reference, type: "order" });
      await next();
    },
    idempotency("orders.fulfillment"),
    async (context) => {
      const reference = context.req.param("reference");
      const input = await parseJson(context, fulfillmentTransitionRequestSchema);
      return context.json({
        data: await transitionOrderFulfillment(context, reference, input),
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  app.post(
    "/admin/orders/:reference/refunds",
    async (context, next) => {
      const reference = context.req.param("reference");
      await requirePermission(context, "orders.refund", { id: reference, type: "order" });
      await next();
    },
    idempotency("orders.refund"),
    async (context) => {
      const reference = context.req.param("reference");
      const input = await parseJson(context, refundRequestSchema);
      try {
        return context.json({
          data: await refundOrder(
            context,
            reference,
            input,
            options.paymentProvider ?? createStripePaymentProvider(context.env),
          ),
          meta: { requestId: context.get("requestId") },
        });
      } catch (error) {
        if (!(error instanceof PaymentProviderError)) throw error;
        const apiError = new ApiError(error.retryable ? 503 : 422, error.code, error.message);
        return context.json(errorEnvelope(apiError, context.get("requestId")), apiError.status);
      }
    },
  );
  app.post(
    "/admin/orders/:reference/cancel",
    async (context, next) => {
      const reference = context.req.param("reference");
      await requirePermission(context, "orders.cancel", { id: reference, type: "order" });
      await next();
    },
    idempotency("orders.cancel"),
    async (context) => {
      const reference = context.req.param("reference");
      const input = await parseJson(context, cancelOrderRequestSchema);
      try {
        return context.json({
          data: await cancelOrder(
            context,
            reference,
            input,
            options.paymentProvider ?? createStripePaymentProvider(context.env),
          ),
          meta: { requestId: context.get("requestId") },
        });
      } catch (error) {
        if (!(error instanceof PaymentProviderError)) throw error;
        const apiError = new ApiError(error.retryable ? 503 : 422, error.code, error.message);
        return context.json(errorEnvelope(apiError, context.get("requestId")), apiError.status);
      }
    },
  );
  app.get("/admin/operations/jobs", async (context) => {
    await requirePermission(context, "operations.jobs.read", {
      type: "notification_job",
    });
    const parsed = notificationJobQuerySchema.safeParse(context.req.query());
    if (!parsed.success) {
      throw new ApiError(
        422,
        "validation_failed",
        "Request validation failed.",
        parsed.error.issues.map((issue) => ({
          message: issue.message,
          path: issue.path.map(String),
        })),
      );
    }
    const result = await listNotificationJobs(context.env.DB, {
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
      ...(parsed.data.query ? { query: parsed.data.query } : {}),
      ...(parsed.data.status ? { status: parsed.data.status } : {}),
      ...(parsed.data.type ? { type: parsed.data.type } : {}),
    });
    return context.json({
      data: result.data,
      meta: {
        page: result.page,
        pageSize: result.pageSize,
        requestId: context.get("requestId"),
        total: result.total,
      },
    });
  });
  app.post(
    "/admin/operations/jobs/:id/replay",
    async (context, next) => {
      await requirePermission(context, "operations.replay", {
        id: context.req.param("id"),
        type: "notification_job",
      });
      await next();
    },
    idempotency("operations.notifications.replay"),
    async (context) => {
      const input = await parseJson(context, replayNotificationJobRequestSchema);
      try {
        await replayNotificationJob(context.env.DB, context.req.param("id"), {
          actorId: context.get("principal").id,
          reason: input.reason,
          requestId: context.get("requestId"),
        });
      } catch (error) {
        if (!(error instanceof NotificationRecoveryError)) throw error;
        throw new ApiError(409, error.code, error.message);
      }
      const result = await listNotificationJobs(context.env.DB, {
        page: 1,
        pageSize: 1,
        query: context.req.param("id"),
      });
      return context.json({
        data: result.data[0],
        meta: { requestId: context.get("requestId") },
      });
    },
  );
  return app;
}
