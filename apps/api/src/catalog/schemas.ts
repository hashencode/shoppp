import * as z from "zod";

import { productOptionDefinitionsSchema, productPresentationSchema } from "@shoppp/contracts";

const priceSchema = z
  .object({
    amount: z.int().nonnegative(),
    compareAtAmount: z.int().nonnegative().optional(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    priceListCode: z.string().min(2).max(64),
  })
  .strict()
  .superRefine((price, context) => {
    if (price.compareAtAmount !== undefined && price.compareAtAmount <= price.amount) {
      context.addIssue({
        code: "custom",
        message: "Compare-at amount must be greater than the current amount.",
        path: ["compareAtAmount"],
      });
    }
  });

const variantSchema = z
  .object({
    optionValues: z.record(z.string(), z.string().min(1)).default({}),
    prices: z.array(priceSchema).min(1),
    sku: z.string().trim().min(1).max(100),
    title: z.string().trim().min(1).max(160),
    weightGrams: z.int().nonnegative(),
    dimensionsMm: z
      .object({
        height: z.int().nonnegative(),
        length: z.int().nonnegative(),
        width: z.int().nonnegative(),
      })
      .strict()
      .default({ height: 0, length: 0, width: 0 }),
  })
  .strict();

const mediaSchema = z
  .object({
    altText: z.string().trim().min(1).max(300),
    height: z.int().positive(),
    r2Key: z.string().regex(/^catalog\/[a-zA-Z0-9/_\-.]+$/),
    width: z.int().positive(),
  })
  .strict();

export const productDraftSchema = z
  .object({
    categories: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(160),
            slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
          })
          .strict(),
      )
      .default([]),
    collections: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(160),
            slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
          })
          .strict(),
      )
      .default([]),
    description: z.string().trim().min(1).max(20_000),
    media: z.array(mediaSchema).min(1).max(20),
    name: z.string().trim().min(1).max(200),
    expectedVersion: z.int().positive().optional(),
    optionDefinitions: productOptionDefinitionsSchema.optional(),
    seoDescription: z.string().trim().min(1).max(320),
    seoTitle: z.string().trim().min(1).max(70),
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    publicationStatus: z.enum(["draft", "scheduled"]).default("draft"),
    scheduledAt: z.iso.datetime().nullable().default(null),
    variants: z.array(variantSchema).min(1).max(100),
  })
  .strict();

export const publicationSchema = z
  .object({
    expectedVersion: z.int().positive().optional(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const productUpdateSchema = productDraftSchema.extend({
  media: z
    .array(mediaSchema.extend({ id: z.string().min(1).max(100).optional() }))
    .min(1)
    .max(20),
});

export const productOptionDefinitionsInputSchema = z
  .object({
    expectedVersion: z.int().positive(),
    optionDefinitions: productOptionDefinitionsSchema,
  })
  .strict();

export const productPresentationInputSchema = z
  .object({
    expectedVersion: z.int().positive(),
    presentation: productPresentationSchema,
  })
  .strict();

const publishedRevisionMediaSchema = mediaSchema.extend({
  id: z.string().trim().min(1).max(100),
});

export const publishedProductRevisionContentSchema = z
  .object({
    description: z.string().trim().min(1).max(20_000),
    media: z.array(publishedRevisionMediaSchema).min(1).max(20),
    name: z.string().trim().min(1).max(200),
    optionDefinitions: productOptionDefinitionsSchema.optional(),
    presentation: productPresentationSchema.nullable(),
    seoDescription: z.string().trim().min(1).max(320),
    seoTitle: z.string().trim().min(1).max(70),
    variantOptions: z
      .array(
        z
          .object({
            id: z.string().trim().min(1).max(100),
            optionValues: z.record(z.string(), z.string().trim().min(1).max(160)),
            title: z.string().trim().min(1).max(160),
          })
          .strict(),
      )
      .min(1)
      .max(500)
      .optional(),
  })
  .strict()
  .superRefine((content, context) => {
    if ((content.optionDefinitions === undefined) !== (content.variantOptions === undefined)) {
      context.addIssue({
        code: "custom",
        message: "Option definitions and Variant option labels must be revised together.",
        path: ["variantOptions"],
      });
    }
  });

export const publishedProductRevisionInputSchema = z
  .object({
    expectedProductVersion: z.int().positive(),
    expectedPublishedRevisionId: z.string().min(1).nullable(),
    expectedDraftVersion: z.int().positive().nullable(),
    content: publishedProductRevisionContentSchema,
  })
  .strict();

export const publishedProductReleaseInputSchema = z
  .object({
    expectedDraftVersion: z.int().positive().nullable(),
    expectedProductVersion: z.int().positive(),
    expectedPublishedRevisionId: z.string().min(1).nullable(),
    reason: z.string().trim().min(3).max(500),
    revisionId: z.string().min(1).nullable(),
  })
  .strict();

export type ProductDraftInput = z.infer<typeof productDraftSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
export type ProductOptionDefinitionsInput = z.infer<typeof productOptionDefinitionsInputSchema>;
export type ProductPresentationInput = z.infer<typeof productPresentationInputSchema>;
export type PublishedProductRevisionInput = z.infer<typeof publishedProductRevisionInputSchema>;
export type PublishedProductRevisionContent = z.infer<typeof publishedProductRevisionContentSchema>;
export type PublishedProductReleaseInput = z.infer<typeof publishedProductReleaseInputSchema>;
