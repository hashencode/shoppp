import * as z from "zod";

import { parseArticleMarkdown } from "./article-markdown";
import { isoDateTimeSchema, optionalAuditReasonSchema, publicIdSchema } from "./common";
import {
  credentialFreeHttpsUrlSchema,
  storefrontLinkSchema,
  storefrontResourceReferenceSchema,
  storefrontRoutePathSchema,
} from "./storefront-links";

const stableAuthorityIdSchema = z
  .string()
  .min(3)
  .max(160)
  .regex(/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/);
const contentMediaAssetIdSchema = z.union([stableAuthorityIdSchema, publicIdSchema]);
const slugSchema = z
  .string()
  .min(1)
  .max(160)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const statusSchema = z.enum(["draft", "published", "archived"]);
const safeTextSchema = z
  .string()
  .max(10_000)
  .refine(
    (value) =>
      [...value].every((character) => {
        const code = character.charCodeAt(0);
        return !(
          code <= 0x08 ||
          code === 0x0b ||
          code === 0x0c ||
          (code >= 0x0e && code <= 0x1f) ||
          code === 0x7f
        );
      }),
    "Control characters are not allowed.",
  )
  .refine(
    (value) => !/[\u202A-\u202E\u2066-\u2069]/.test(value),
    "Bidirectional control characters are not allowed.",
  )
  .refine((value) => !/<\/?[a-z][^>]*>/i.test(value), "HTML markup is not allowed.");
const seoSchema = z
  .object({
    description: z.string().trim().max(320),
    title: z.string().trim().min(1).max(160),
  })
  .strict();
const seoInputSchema = seoSchema.extend({ title: z.string().trim().max(160).default("") });
const authorityMetadata = {
  createdAt: isoDateTimeSchema,
  id: stableAuthorityIdSchema,
  updatedAt: isoDateTimeSchema,
  version: z.int().positive(),
};

export const storefrontContentSectionSchema = z.discriminatedUnion("kind", [
  z
    .object({
      id: stableAuthorityIdSchema,
      kind: z.literal("heading"),
      level: z.int().min(2).max(3),
      text: safeTextSchema.trim().min(1).max(200),
    })
    .strict(),
  z
    .object({
      id: stableAuthorityIdSchema,
      kind: z.literal("paragraph"),
      text: safeTextSchema.trim().min(1).max(5_000),
    })
    .strict(),
  z
    .object({
      id: stableAuthorityIdSchema,
      kind: z.literal("list"),
      items: z.array(safeTextSchema.trim().min(1).max(500)).min(1).max(20),
    })
    .strict(),
  z
    .object({
      alt: z.string().trim().min(1).max(300),
      assetId: contentMediaAssetIdSchema,
      caption: safeTextSchema.trim().max(500).optional(),
      id: stableAuthorityIdSchema,
      kind: z.literal("image"),
    })
    .strict(),
  z
    .object({
      id: stableAuthorityIdSchema,
      kind: z.literal("link"),
      link: storefrontLinkSchema,
    })
    .strict(),
]);

type SectionSummary = { id: string; kind: string };

function validateDocument(sections: SectionSummary[], context: z.RefinementCtx, inlineLinks = 0) {
  const ids = sections.map(({ id }) => id);
  if (new Set(ids).size !== ids.length)
    context.addIssue({ code: "custom", message: "Section IDs must be unique." });
  if (new TextEncoder().encode(JSON.stringify(sections)).byteLength > 64_000)
    context.addIssue({ code: "custom", message: "Content document exceeds 64000 bytes." });
  if (inlineLinks + sections.filter(({ kind }) => kind === "link").length > 20)
    context.addIssue({ code: "custom", message: "Content document exceeds 20 links." });
  if (sections.filter(({ kind }) => kind === "image").length > 20)
    context.addIssue({ code: "custom", message: "Content document exceeds 20 media sections." });
}

export const storefrontContentDocumentSchema = z
  .array(storefrontContentSectionSchema)
  .max(40)
  .superRefine(validateDocument);

export const publishableContentSectionSchema = z.discriminatedUnion("kind", [
  storefrontContentSectionSchema.options[0],
  storefrontContentSectionSchema.options[1],
  storefrontContentSectionSchema.options[3],
  storefrontContentSectionSchema.options[4],
]);

export const publishableContentDocumentSchema = z
  .array(publishableContentSectionSchema)
  .min(1)
  .max(40)
  .superRefine(validateDocument);

const markdownSectionShape = z
  .object({
    id: stableAuthorityIdSchema,
    kind: z.literal("markdown"),
    text: z.string().min(1).max(64_000),
  })
  .strict();

function readMarkdownSection(text: string, context: z.RefinementCtx, path: PropertyKey[]) {
  const parsed = parseArticleMarkdown(text);
  if (parsed.ok && parsed.blocks.length) return parsed;
  context.addIssue({
    code: "custom",
    path,
    message: parsed.ok
      ? "Write some article text."
      : `Invalid article Markdown at line ${parsed.line} (${parsed.error}).`,
  });
  return undefined;
}

const articleSectionShape = z.discriminatedUnion("kind", [
  ...publishableContentSectionSchema.options,
  markdownSectionShape,
]);
export const articleContentSectionSchema = articleSectionShape.superRefine((section, context) => {
  if (section.kind === "markdown") readMarkdownSection(section.text, context, ["text"]);
});
export type ArticleContentSection = z.infer<typeof articleContentSectionSchema>;

function validateArticleDocument(
  sections: (ArticleContentSection | z.infer<typeof storefrontContentSectionSchema>)[],
  context: z.RefinementCtx,
) {
  let blockCount = sections.length;
  let inlineLinks = 0;
  for (const [index, section] of sections.entries()) {
    if (section.kind !== "markdown") continue;
    const parsed = readMarkdownSection(section.text, context, [index, "text"]);
    if (parsed) {
      blockCount += parsed.blocks.length - 1;
      inlineLinks += parsed.linkCount;
    }
  }
  if (blockCount > 40)
    context.addIssue({ code: "custom", message: "Content document exceeds 40 blocks." });
  validateDocument(sections, context, inlineLinks);
}

export const articleContentDocumentSchema = z
  .array(articleSectionShape)
  .min(1)
  .max(40)
  .superRefine(validateArticleDocument);

// Older schema-v3 manifests also allow empty documents and policy-style lists.
export const releasedArticleDocumentSchema = z
  .array(
    z.discriminatedUnion("kind", [...storefrontContentSectionSchema.options, markdownSectionShape]),
  )
  .max(40)
  .superRefine(validateArticleDocument);

export const storeIdentitySchema = z
  .object({
    ...authorityMetadata,
    faviconAssetId: contentMediaAssetIdSchema.optional(),
    logoAssets: z
      .array(
        z
          .object({
            assetId: contentMediaAssetIdSchema,
            variant: z.enum(["primary", "light", "dark", "compact"]),
          })
          .strict(),
      )
      .min(1)
      .max(4),
    seo: seoSchema,
    socialShareAssetId: contentMediaAssetIdSchema.optional(),
    status: statusSchema,
    storefrontName: z.string().trim().min(1).max(120),
    tagline: safeTextSchema.trim().max(240),
  })
  .strict()
  .superRefine((identity, context) => {
    if (identity.id !== "identity.primary") {
      context.addIssue({
        code: "custom",
        path: ["id"],
        message: "Store Identity uses the fixed identity.primary singleton ID.",
      });
    }
    const assetIds = identity.logoAssets.map(({ assetId }) => assetId);
    const variants = identity.logoAssets.map(({ variant }) => variant);
    if (new Set(assetIds).size !== assetIds.length) {
      context.addIssue({
        code: "custom",
        path: ["logoAssets"],
        message: "Logo asset IDs must be unique.",
      });
    }
    if (new Set(variants).size !== variants.length) {
      context.addIssue({
        code: "custom",
        path: ["logoAssets"],
        message: "Logo variants must be unique.",
      });
    }
  });

export const policyAuthoritySchema = z
  .object({
    ...authorityMetadata,
    approvalDigest: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    approvedAt: isoDateTimeSchema.optional(),
    approvedBy: z.union([publicIdSchema, stableAuthorityIdSchema]).optional(),
    effectiveDate: z.iso.date(),
    kind: z.enum(["privacy", "returns", "shipping", "terms"]),
    publishedAt: isoDateTimeSchema.optional(),
    sections: storefrontContentDocumentSchema.min(1),
    slug: slugSchema,
    status: z.enum(["draft", "approved", "published", "archived"]),
    title: z.string().trim().min(1).max(160),
  })
  .strict()
  .superRefine((policy, context) => {
    if (["approved", "published"].includes(policy.status)) {
      for (const field of ["approvalDigest", "approvedAt", "approvedBy"] as const) {
        if (!policy[field])
          context.addIssue({
            code: "custom",
            path: [field],
            message: `${field} is required after approval.`,
          });
      }
    }
    if (policy.status === "published" && !policy.publishedAt) {
      context.addIssue({
        code: "custom",
        path: ["publishedAt"],
        message: "publishedAt is required when published.",
      });
    }
  });

const contentAuthorityShape = {
  ...authorityMetadata,
  body: publishableContentDocumentSchema,
  publishedAt: isoDateTimeSchema.optional(),
  seo: seoSchema,
  slug: slugSchema,
  status: statusSchema,
  summary: safeTextSchema.trim().max(500),
  title: z.string().trim().min(1).max(160),
};

export const contentPageSchema = z.object(contentAuthorityShape).strict();
export const contentArticleSchema = z
  .object({
    ...contentAuthorityShape,
    body: articleContentDocumentSchema,
    coverAssetId: contentMediaAssetIdSchema.optional(),
  })
  .strict();

const contentEditableFields = {
  body: publishableContentDocumentSchema,
  seo: seoInputSchema,
  slug: slugSchema,
  summary: safeTextSchema.trim().max(500),
  title: z.string().trim().min(1).max(160),
};

export const contentPageWriteRequestSchema = z
  .object({
    ...contentEditableFields,
    expectedVersion: z.int().positive().optional(),
    reason: optionalAuditReasonSchema,
  })
  .strict()
  .transform((value) => ({
    ...value,
    seo: { ...value.seo, title: value.seo.title || value.title },
  }));

export const contentArticleWriteRequestSchema = z
  .object({
    ...contentEditableFields,
    body: articleContentDocumentSchema,
    coverAssetId: contentMediaAssetIdSchema.nullable(),
    expectedVersion: z.int().positive().optional(),
    reason: optionalAuditReasonSchema,
  })
  .strict()
  .transform((value) => ({
    ...value,
    seo: { ...value.seo, title: value.seo.title || value.title },
  }));

export const contentTransitionRequestSchema = z
  .object({
    confirm: z.literal(true),
    expectedVersion: z.int().positive(),
    reason: z.string().trim().min(3).max(500),
    redirectFromOldSlug: z.boolean().optional().default(false),
  })
  .strict();

export const contentListQuerySchema = z
  .object({
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    query: z.string().trim().max(160).optional(),
    status: statusSchema.optional(),
  })
  .strict();

export const navigationTargetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("internal"), reference: storefrontResourceReferenceSchema }).strict(),
  z.object({ kind: z.literal("route"), path: storefrontRoutePathSchema }).strict(),
  z.object({ kind: z.literal("external"), url: credentialFreeHttpsUrlSchema }).strict(),
]);

export const navigationMenuSchema = z
  .object({
    ...authorityMetadata,
    items: z
      .array(
        z
          .object({
            id: stableAuthorityIdSchema,
            label: z.string().trim().min(1).max(120),
            parentId: stableAuthorityIdSchema.nullable(),
            position: z.int().nonnegative(),
            target: navigationTargetSchema,
          })
          .strict(),
      )
      .max(100),
    placement: z.enum(["header", "footer"]),
    status: statusSchema,
  })
  .strict()
  .superRefine((menu, context) => {
    const ids = new Set(menu.items.map(({ id }) => id));
    if (ids.size !== menu.items.length)
      context.addIssue({
        code: "custom",
        path: ["items"],
        message: "Navigation item IDs must be unique.",
      });
    const siblingPositions = menu.items.map(
      ({ parentId, position }) => `${parentId ?? "root"}:${position}`,
    );
    if (new Set(siblingPositions).size !== siblingPositions.length)
      context.addIssue({
        code: "custom",
        path: ["items"],
        message: "Sibling positions must be unique.",
      });
    for (const [index, item] of menu.items.entries()) {
      if (
        item.parentId &&
        (!ids.has(item.parentId) || menu.items.find(({ id }) => id === item.parentId)?.parentId)
      ) {
        context.addIssue({
          code: "custom",
          path: ["items", index, "parentId"],
          message: "Navigation supports at most two levels and requires a declared parent.",
        });
      }
    }
  });

export const navigationMenuItemInputSchema = z
  .object({
    id: stableAuthorityIdSchema,
    label: z.string().trim().min(1).max(120),
    parentId: stableAuthorityIdSchema.nullable(),
    position: z.int().nonnegative(),
    target: navigationTargetSchema,
  })
  .strict();

export const navigationMenuWriteRequestSchema = z
  .object({
    expectedVersion: z.int().positive().optional(),
    items: z.array(navigationMenuItemInputSchema).max(100),
    reason: optionalAuditReasonSchema,
  })
  .strict()
  .superRefine((input, context) => {
    const parsed = navigationMenuSchema.safeParse({
      createdAt: "2000-01-01T00:00:00.000Z",
      id: "menu.validation",
      items: input.items,
      placement: "header",
      status: "draft",
      updatedAt: "2000-01-01T00:00:00.000Z",
      version: 1,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        context.addIssue({ code: "custom", message: issue.message, path: issue.path.slice(1) });
      }
    }
  });

export const navigationTransitionRequestSchema = z
  .object({
    confirm: z.literal(true),
    expectedVersion: z.int().positive(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const collectionAuthoritySchema = z
  .object({
    ...authorityMetadata,
    coverAssetId: stableAuthorityIdSchema.nullable(),
    description: safeTextSchema.trim().max(5_000),
    memberships: z
      .array(z.object({ position: z.int().nonnegative(), productId: publicIdSchema }).strict())
      .max(5_000),
    name: z.string().trim().min(1).max(160),
    seo: seoSchema,
    slug: slugSchema,
    status: statusSchema,
  })
  .strict()
  .superRefine((collection, context) => {
    const products = collection.memberships.map(({ productId }) => productId);
    const positions = collection.memberships.map(({ position }) => position);
    if (new Set(products).size !== products.length)
      context.addIssue({
        code: "custom",
        path: ["memberships"],
        message: "Products must be unique.",
      });
    if (new Set(positions).size !== positions.length)
      context.addIssue({
        code: "custom",
        path: ["memberships"],
        message: "Positions must be unique.",
      });
  });

export const authorityWriteRequestSchema = z
  .object({ expectedVersion: z.int().positive(), reason: z.string().trim().min(3).max(500) })
  .strict();

const identityEditableFields = {
  faviconAssetId: contentMediaAssetIdSchema.nullable(),
  logoAssets: storeIdentitySchema.shape.logoAssets,
  seo: seoInputSchema,
  socialShareAssetId: contentMediaAssetIdSchema.nullable(),
  storefrontName: z.string().trim().min(1).max(120),
  tagline: safeTextSchema.trim().max(240),
};

export const updateStoreIdentityRequestSchema = z
  .object({
    ...identityEditableFields,
    expectedVersion: z.int().positive().nullable(),
    reason: optionalAuditReasonSchema,
  })
  .strict()
  .transform((value) => ({
    ...value,
    seo: { ...value.seo, title: value.seo.title || value.storefrontName },
  }));

const policyEditableFields = {
  effectiveDate: z.iso.date(),
  kind: policyAuthoritySchema.shape.kind,
  sections: storefrontContentDocumentSchema.min(1),
  slug: slugSchema,
  title: z.string().trim().min(1).max(160),
};

export const createPolicyRequestSchema = z
  .object({
    ...policyEditableFields,
    reason: optionalAuditReasonSchema,
  })
  .strict();

export const updatePolicyRequestSchema = z
  .object({
    ...policyEditableFields,
    expectedVersion: z.int().positive(),
    reason: optionalAuditReasonSchema,
  })
  .strict();

export const policyTransitionRequestSchema = z
  .object({
    confirm: z.literal(true),
    expectedVersion: z.int().positive(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export type CollectionAuthority = z.infer<typeof collectionAuthoritySchema>;
export type NavigationMenu = z.infer<typeof navigationMenuSchema>;
export type NavigationMenuItemInput = z.infer<typeof navigationMenuItemInputSchema>;
export type NavigationMenuWriteRequest = z.infer<typeof navigationMenuWriteRequestSchema>;
export type NavigationTransitionRequest = z.infer<typeof navigationTransitionRequestSchema>;
export type PolicyAuthority = z.infer<typeof policyAuthoritySchema>;
export type StoreIdentity = z.infer<typeof storeIdentitySchema>;
export type StorefrontContentSection = z.infer<typeof storefrontContentSectionSchema>;
export type PublishableContentSection = z.infer<typeof publishableContentSectionSchema>;
export type ContentPage = z.infer<typeof contentPageSchema>;
export type ContentArticle = z.infer<typeof contentArticleSchema>;
export type ContentPageWriteRequest = z.infer<typeof contentPageWriteRequestSchema>;
export type ContentArticleWriteRequest = z.infer<typeof contentArticleWriteRequestSchema>;
export type ContentTransitionRequest = z.infer<typeof contentTransitionRequestSchema>;
export type CreatePolicyRequest = z.infer<typeof createPolicyRequestSchema>;
export type PolicyTransitionRequest = z.infer<typeof policyTransitionRequestSchema>;
export type UpdatePolicyRequest = z.infer<typeof updatePolicyRequestSchema>;
export type UpdateStoreIdentityRequest = z.infer<typeof updateStoreIdentityRequestSchema>;
