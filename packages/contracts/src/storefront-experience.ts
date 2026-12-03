import * as z from "zod";

import { catalogAssetKeySchema, catalogPriceSchema, stableCatalogReferenceSchema } from "./catalog";
import { publicIdSchema } from "./common";
import { publicContactSchema } from "./platform";
import {
  credentialFreeHttpsUrlSchema,
  linkTargetSchema,
  storefrontLinkSchema,
  storefrontResourceKindSchema,
  storefrontResourceReferenceSchema,
} from "./storefront-links";

export {
  linkTargetSchema,
  storefrontLinkSchema,
  storefrontResourceReferenceSchema,
} from "./storefront-links";

export const MAX_STOREFRONT_SECTIONS = 40;
const MAX_BLOCKS_PER_SECTION = 20;
const MAX_SETTINGS_PER_COMPONENT = 32;
const MAX_OVERRIDE_OPERATIONS = 120;
const identifierPattern = /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/;
const semverPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const themeAssetPathPattern = /^assets\/[a-zA-Z0-9][a-zA-Z0-9._/-]*$/;
const htmlTagPattern = /<[a-z][^>]*>/i;
const safeTextSchema = z
  .string()
  .max(5_000)
  .refine((value) => !htmlTagPattern.test(value), "HTML markup is not allowed.");
const editorSettingMetadata = {
  helpText: z.string().trim().min(1).max(500).optional(),
  label: z.string().trim().min(1).max(120).optional(),
};

function compareVersions(left: string, right: string): number {
  const leftParts = left.split(".").map(Number);
  const rightParts = right.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

export const storefrontIdentifierSchema = z.string().min(1).max(100).regex(identifierPattern);
export const storefrontSemverSchema = z.string().regex(semverPattern);
export const storefrontCapabilitySchema = storefrontIdentifierSchema;
export const pageTypeSchema = z.enum([
  "home",
  "collection",
  "product",
  "cart",
  "checkout",
  "order",
  "policy",
  "content",
]);
export const fixtureStateSchema = z.enum([
  "populated",
  "empty",
  "loading",
  "unavailable",
  "validation-error",
  "success",
]);

export const themeAssetReferenceSchema = z
  .object({
    alt: z.string().trim().min(1).max(300),
    height: z.int().positive().max(16_384),
    kind: z.literal("theme"),
    path: z
      .string()
      .regex(themeAssetPathPattern)
      .refine((path) => !path.includes("..") && !path.includes("//"), "Unsafe theme asset path."),
    width: z.int().positive().max(16_384),
  })
  .strict();

export const remoteAssetReferenceSchema = z
  .object({
    alt: z.string().trim().min(1).max(300),
    height: z.int().positive().max(16_384),
    kind: z.literal("remote"),
    url: credentialFreeHttpsUrlSchema,
    width: z.int().positive().max(16_384),
  })
  .strict();

export { catalogAssetKeySchema } from "./catalog";

export const catalogAssetReferenceSchema = z
  .object({
    alt: z.string().trim().min(1).max(300),
    height: z.int().positive().max(16_384),
    key: catalogAssetKeySchema,
    kind: z.literal("catalog"),
    width: z.int().positive().max(16_384),
  })
  .strict();

export const assetReferenceSchema = z.discriminatedUnion("kind", [
  themeAssetReferenceSchema,
  remoteAssetReferenceSchema,
  catalogAssetReferenceSchema,
]);

const textSettingDefinitionSchema = z
  .object({
    ...editorSettingMetadata,
    default: safeTextSchema,
    id: storefrontIdentifierSchema,
    kind: z.literal("text"),
    maxLength: z.int().positive().max(5_000),
    required: z.boolean(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.default.length > value.maxLength) {
      context.addIssue({
        code: "custom",
        message: "The default text exceeds maxLength.",
        path: ["default"],
      });
    }
  });

const numberSettingDefinitionSchema = z
  .object({
    ...editorSettingMetadata,
    default: z.number().finite(),
    id: storefrontIdentifierSchema,
    kind: z.literal("number"),
    max: z.number().finite(),
    min: z.number().finite(),
    required: z.boolean(),
    step: z.number().positive().finite(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.min > value.max || value.default < value.min || value.default > value.max) {
      context.addIssue({
        code: "custom",
        message: "The numeric setting bounds or default are invalid.",
        path: ["default"],
      });
    }
  });

const booleanSettingDefinitionSchema = z
  .object({
    ...editorSettingMetadata,
    default: z.boolean(),
    id: storefrontIdentifierSchema,
    kind: z.literal("boolean"),
    required: z.boolean(),
  })
  .strict();

const selectSettingDefinitionSchema = z
  .object({
    ...editorSettingMetadata,
    default: storefrontIdentifierSchema,
    id: storefrontIdentifierSchema,
    kind: z.literal("select"),
    options: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(100),
            value: storefrontIdentifierSchema,
          })
          .strict(),
      )
      .min(1)
      .max(30),
    required: z.boolean(),
  })
  .strict()
  .superRefine((value, context) => {
    const optionValues = value.options.map(({ value: optionValue }) => optionValue);
    if (new Set(optionValues).size !== optionValues.length) {
      context.addIssue({
        code: "custom",
        message: "Select option values must be unique.",
        path: ["options"],
      });
    }
    if (!optionValues.includes(value.default)) {
      context.addIssue({
        code: "custom",
        message: "The select default must name a declared option.",
        path: ["default"],
      });
    }
  });

const assetSettingDefinitionSchema = z
  .object({
    ...editorSettingMetadata,
    allowCatalogMedia: z.literal(true).optional(),
    default: assetReferenceSchema,
    id: storefrontIdentifierSchema,
    kind: z.literal("asset"),
    required: z.boolean(),
    themeOptions: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(120),
            value: themeAssetReferenceSchema,
          })
          .strict(),
      )
      .min(1)
      .max(30)
      .optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (
      value.themeOptions &&
      !value.themeOptions.some(
        (option) => JSON.stringify(option.value) === JSON.stringify(value.default),
      )
    ) {
      context.addIssue({
        code: "custom",
        message: "The Theme asset default must be one of the bounded Theme options.",
        path: ["default"],
      });
    }
  });

const linkSettingDefinitionSchema = z
  .object({
    ...editorSettingMetadata,
    allowedTargets: z
      .array(z.enum([...storefrontResourceKindSchema.options, "external"]))
      .min(1)
      .max(6),
    default: storefrontLinkSchema.optional(),
    id: storefrontIdentifierSchema,
    kind: z.literal("link"),
    required: z.boolean(),
  })
  .strict()
  .superRefine((value, context) => {
    if (new Set(value.allowedTargets).size !== value.allowedTargets.length) {
      context.addIssue({
        code: "custom",
        message: "Allowed link targets must be unique.",
        path: ["allowedTargets"],
      });
    }
    if (value.default) {
      const targetKind =
        value.default.target.kind === "external" ? "external" : value.default.target.reference.kind;
      if (!value.allowedTargets.includes(targetKind)) {
        context.addIssue({
          code: "custom",
          message: "The default link target must use a declared target type.",
          path: ["default", "target"],
        });
      }
    }
  });

const resourceReferenceSettingDefinitionSchema = z.discriminatedUnion("kind", [
  z
    .object({
      ...editorSettingMetadata,
      id: storefrontIdentifierSchema,
      kind: z.literal("navigation-reference"),
      required: z.boolean(),
    })
    .strict(),
  z
    .object({
      ...editorSettingMetadata,
      cardinality: z.literal("one").optional(),
      id: storefrontIdentifierSchema,
      kind: z.literal("product-reference"),
      required: z.boolean(),
    })
    .strict(),
  z
    .object({
      ...editorSettingMetadata,
      cardinality: z.literal("one").optional(),
      id: storefrontIdentifierSchema,
      kind: z.literal("collection-reference"),
      required: z.boolean(),
    })
    .strict(),
  z
    .object({
      ...editorSettingMetadata,
      cardinality: z.literal("one").optional(),
      id: storefrontIdentifierSchema,
      kind: z.literal("page-reference"),
      required: z.boolean(),
    })
    .strict(),
  z
    .object({
      ...editorSettingMetadata,
      cardinality: z.literal("one").optional(),
      id: storefrontIdentifierSchema,
      kind: z.literal("article-reference"),
      required: z.boolean(),
    })
    .strict(),
  z
    .object({
      ...editorSettingMetadata,
      cardinality: z.literal("one").optional(),
      id: storefrontIdentifierSchema,
      kind: z.literal("policy-reference"),
      required: z.boolean(),
    })
    .strict(),
]);

export const settingDefinitionSchema = z.discriminatedUnion("kind", [
  textSettingDefinitionSchema,
  numberSettingDefinitionSchema,
  booleanSettingDefinitionSchema,
  selectSettingDefinitionSchema,
  assetSettingDefinitionSchema,
  linkSettingDefinitionSchema,
  ...resourceReferenceSettingDefinitionSchema.options,
]);

export const navigationReferenceSchema = z
  .object({
    kind: z.literal("navigation"),
    id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{2,159}$/),
  })
  .strict();

export const settingValueSchema = z.union([
  navigationReferenceSchema,
  safeTextSchema,
  z.number().finite(),
  z.boolean(),
  assetReferenceSchema,
  storefrontLinkSchema,
  storefrontResourceReferenceSchema,
]);

const componentDefinitionBase = {
  capabilities: z.array(storefrontCapabilitySchema).max(20),
  settings: z.array(settingDefinitionSchema).max(MAX_SETTINGS_PER_COMPONENT),
  type: storefrontIdentifierSchema,
};

export const blockDefinitionSchema = z
  .object(componentDefinitionBase)
  .strict()
  .superRefine(validateComponentDefinition);

export const sectionDefinitionSchema = z
  .object({
    ...componentDefinitionBase,
    authoring: z
      .object({
        label: z.string().trim().min(1).max(100),
        maxInstances: z.int().min(1).max(MAX_STOREFRONT_SECTIONS),
        pageTypes: z.array(pageTypeSchema).min(1).max(10),
      })
      .strict()
      .optional(),
    allowedBlockTypes: z.array(storefrontIdentifierSchema).max(30),
    blockRules: z
      .array(
        z
          .object({
            blockType: storefrontIdentifierSchema,
            max: z.int().positive().max(MAX_BLOCKS_PER_SECTION),
            min: z.int().nonnegative().max(MAX_BLOCKS_PER_SECTION),
          })
          .strict()
          .refine(({ max, min }) => min <= max, "Block rule minimum must not exceed maximum."),
      )
      .max(30)
      .optional(),
  })
  .strict()
  .superRefine(validateComponentDefinition);

function validateComponentDefinition(
  value: { capabilities: string[]; settings: { id: string }[] },
  context: z.RefinementCtx,
): void {
  const settingIds = value.settings.map(({ id }) => id);
  if (new Set(settingIds).size !== settingIds.length) {
    context.addIssue({
      code: "custom",
      message: "Component setting IDs must be unique.",
      path: ["settings"],
    });
  }
  if (new Set(value.capabilities).size !== value.capabilities.length) {
    context.addIssue({
      code: "custom",
      message: "Component capabilities must be unique.",
      path: ["capabilities"],
    });
  }
}

export const storefrontActionSchema = z.discriminatedUnion("kind", [
  z
    .object({
      id: storefrontIdentifierSchema,
      intent: storefrontIdentifierSchema,
      kind: z.literal("intent"),
    })
    .strict(),
  z
    .object({
      id: storefrontIdentifierSchema,
      kind: z.literal("navigate"),
      target: linkTargetSchema,
    })
    .strict(),
]);

const settingsRecordSchema = z.record(storefrontIdentifierSchema, settingValueSchema);

export const MAX_EDITOR_NAME_LENGTH = 80;
const editorNameSchema = z.string().trim().min(1).max(MAX_EDITOR_NAME_LENGTH);

export const blockInstanceSchema = z
  .object({
    actions: z.array(storefrontActionSchema).max(8).default([]),
    editorName: editorNameSchema.optional(),
    capabilities: z.array(storefrontCapabilitySchema).max(20),
    id: storefrontIdentifierSchema,
    settings: settingsRecordSchema,
    type: storefrontIdentifierSchema,
    visible: z.boolean().default(true),
  })
  .strict();

export const sectionInstanceSchema = z
  .object({
    blocks: z.array(blockInstanceSchema).max(MAX_BLOCKS_PER_SECTION),
    editorName: editorNameSchema.optional(),
    capabilities: z.array(storefrontCapabilitySchema).max(20),
    id: storefrontIdentifierSchema,
    required: z.boolean().optional(),
    settings: settingsRecordSchema,
    type: storefrontIdentifierSchema,
    visible: z.boolean(),
  })
  .strict();

export const themeStylesSchema = z
  .object({
    accent: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    background: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    text: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    font: z.enum(["figtree", "outfit"]).optional(),
    spacing: z.number().min(0).max(80).optional(),
    buttonRadius: z.number().min(0).max(40).optional(),
  })
  .strict();

export const pageTemplateSchema = z
  .object({
    id: storefrontIdentifierSchema,
    pageType: pageTypeSchema,
    requiredCapabilities: z.array(storefrontCapabilitySchema).max(30),
    sections: z.array(sectionInstanceSchema).max(MAX_STOREFRONT_SECTIONS),
    styles: themeStylesSchema.optional(),
    shell: z
      .object({
        capabilities: z.array(storefrontCapabilitySchema).max(30),
        settings: settingsRecordSchema,
      })
      .strict()
      .optional(),
  })
  .strict();

export const themePresetSchema = z
  .object({
    id: storefrontIdentifierSchema,
    label: z.string().trim().min(1).max(100),
    templates: z.array(pageTemplateSchema).min(1).max(10),
  })
  .strict();

export const themeProvenanceSchema = z
  .object({
    approvedAt: z.iso.datetime(),
    approvedBy: z.string().trim().min(1).max(120),
    license: z.string().trim().min(1).max(200),
    source: z.string().trim().min(1).max(1_000),
  })
  .strict();

export const platformCompatibilitySchema = z
  .object({
    maxExclusive: storefrontSemverSchema,
    min: storefrontSemverSchema,
  })
  .strict()
  .superRefine((value, context) => {
    if (compareVersions(value.min, value.maxExclusive) >= 0) {
      context.addIssue({
        code: "custom",
        message: "Platform compatibility min must be below maxExclusive.",
      });
    }
  });

export const themeManifestSchema = z
  .object({
    approvedRemoteMediaHosts: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(253)
          .toLowerCase()
          .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/),
      )
      .max(20)
      .refine(
        (hosts) => new Set(hosts).size === hosts.length,
        "Approved media hosts must be unique.",
      )
      .default([]),
    componentRegistry: z
      .object({
        blocks: z.array(blockDefinitionSchema).max(60),
        sections: z.array(sectionDefinitionSchema).max(60),
      })
      .strict(),
    configurationSchemaVersion: z.int().positive(),
    shellSettings: z.array(settingDefinitionSchema).max(MAX_SETTINGS_PER_COMPONENT).optional(),
    shellCapabilities: z.array(storefrontCapabilitySchema).max(30).optional(),
    designTokens: z
      .record(
        z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/),
        z
          .string()
          .trim()
          .min(1)
          .max(200)
          .refine(
            (value) => !/[{};]/.test(value) && !/url\s*\(|@import/i.test(value),
            "Design tokens cannot contain raw CSS constructs.",
          ),
      )
      .superRefine((tokens, context) => {
        if (Object.keys(tokens).length > 100) {
          context.addIssue({ code: "custom", message: "A theme may define at most 100 tokens." });
        }
      }),
    id: storefrontIdentifierSchema,
    platformCompatibility: platformCompatibilitySchema,
    platformContractVersion: storefrontSemverSchema,
    provenance: themeProvenanceSchema,
    supportedPageTemplates: z.array(pageTypeSchema).min(1).max(10),
    themeVersion: storefrontSemverSchema,
  })
  .strict();

export const themePackageSchema = z
  .object({
    manifest: themeManifestSchema,
    presets: z.array(themePresetSchema).min(1).max(20),
  })
  .strict()
  .superRefine((themePackage, context) => {
    validateThemePackage(themePackage, context);
  });

export const themePackageRegistrationSchema = z
  .object({
    lifecycle: z.enum(["historical", "successor"]),
    package: themePackageSchema,
  })
  .strict();

const exactThemePackageVersionSchema = z
  .object({
    configurationSchemaVersion: z.int().positive(),
    themeVersion: storefrontSemverSchema,
  })
  .strict();

export const themePackageMigrationBoundarySchema = z
  .object({
    source: exactThemePackageVersionSchema,
    target: exactThemePackageVersionSchema,
    themeId: storefrontIdentifierSchema,
  })
  .strict()
  .refine(
    ({ source, target }) =>
      source.themeVersion !== target.themeVersion ||
      source.configurationSchemaVersion !== target.configurationSchemaVersion,
    { message: "A migration boundary must identify different exact package versions." },
  );

export const fixtureBindingSchema = z
  .object({
    fixtureId: storefrontIdentifierSchema,
    id: storefrontIdentifierSchema,
    instanceId: storefrontIdentifierSchema,
    kind: z.literal("fixture"),
    resource: storefrontIdentifierSchema,
    state: fixtureStateSchema,
  })
  .strict();

export const catalogResourceReferenceSchema = stableCatalogReferenceSchema;

export const catalogResourceBindingSchema = z
  .object({
    id: storefrontIdentifierSchema,
    instanceId: storefrontIdentifierSchema,
    kind: z.literal("catalog"),
    reference: catalogResourceReferenceSchema,
    settingId: storefrontIdentifierSchema,
  })
  .strict();

export const experienceResourceBindingSchema = z.discriminatedUnion("kind", [
  fixtureBindingSchema,
  catalogResourceBindingSchema,
]);

export const presentationViewModelKindSchema = z.enum([
  "announcement",
  "cart",
  "checkout",
  "collection-grid",
  "editorial",
  "footer",
  "hero",
  "home",
  "navigation",
  "order",
  "policy",
  "product",
  "product-grid",
  "promotion",
  "state",
  "theme-section",
  "trust-strip",
]);

export const sectionCompositionBindingSlotSchema = z
  .object({
    cardinality: z.enum(["required", "optional"]),
    name: storefrontIdentifierSchema,
    referenceKind: z.enum(["collection", "product"]),
    settingId: storefrontIdentifierSchema,
  })
  .strict();

export const sectionCompositionDescriptorSchema = z
  .object({
    bindings: z.array(sectionCompositionBindingSlotSchema).max(20),
    fixture: z.object({ kind: presentationViewModelKindSchema }).strict(),
    live: z
      .object({
        kind: presentationViewModelKindSchema,
        resolver: z.enum([
          "collection",
          "content",
          "home",
          "home-sections",
          "product",
          "theme-section",
          "transaction",
        ]),
      })
      .strict(),
    shell: z.enum(["none", "page"]),
  })
  .strict()
  .superRefine((descriptor, context) => {
    if (descriptor.fixture.kind !== descriptor.live.kind) {
      context.addIssue({
        code: "custom",
        message: "Fixture and live ViewModel kinds must match.",
        path: ["fixture", "kind"],
      });
    }
    const names = descriptor.bindings.map(({ name }) => name);
    if (new Set(names).size !== names.length) {
      context.addIssue({
        code: "custom",
        message: "Section composition binding slot names must be unique.",
        path: ["bindings"],
      });
    }
    const settingIds = descriptor.bindings.map(({ settingId }) => settingId);
    if (new Set(settingIds).size !== settingIds.length) {
      context.addIssue({
        code: "custom",
        message: "Section composition binding setting IDs must be unique.",
        path: ["bindings"],
      });
    }
  });

export const themeCompositionDescriptorSchema = z
  .object({
    pageTypes: z.array(pageTypeSchema).min(1).max(10).optional(),
    rendererShell: z
      .object({
        fixtureResource: storefrontIdentifierSchema,
        liveResolver: z.literal("experience-shell"),
        owner: z.literal("renderer"),
        sourceSectionType: storefrontIdentifierSchema,
      })
      .strict()
      .optional(),
    sections: z.record(storefrontIdentifierSchema, sectionCompositionDescriptorSchema),
  })
  .strict();

export const presentationAvailabilitySchema = z.enum([
  "in-stock",
  "out-of-stock",
  "unavailable",
  "unknown",
]);

export const presentationMediaSchema = z
  .object({
    alt: z.string().trim().min(1).max(300),
    height: z.int().positive().max(16_384),
    src: z.string().min(1).max(2_000),
    width: z.int().positive().max(16_384),
  })
  .strict();

export const presentationProductSchema = z
  .object({
    availability: presentationAvailabilitySchema,
    id: publicIdSchema,
    kind: z.literal("product"),
    media: z.array(presentationMediaSchema).max(50),
    money: catalogPriceSchema,
    name: z.string().trim().min(1).max(300),
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    variantIds: z.array(publicIdSchema).min(1).max(500),
  })
  .strict();

export const presentationCollectionSchema = z
  .object({
    id: publicIdSchema,
    kind: z.literal("collection"),
    name: z.string().trim().min(1).max(300),
    productIds: z.array(publicIdSchema).max(5_000),
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  })
  .strict();

const productOpenIntentSchema = z
  .object({ kind: z.literal("product.open"), productId: publicIdSchema })
  .strict();
const collectionOpenIntentSchema = z
  .object({ collectionId: publicIdSchema, kind: z.literal("collection.open") })
  .strict();
const variantSelectIntentSchema = z
  .object({
    kind: z.literal("variant.select"),
    productId: publicIdSchema,
    variantId: publicIdSchema,
  })
  .strict();
const cartAddIntentSchema = z
  .object({
    kind: z.literal("cart.add"),
    productId: publicIdSchema,
    quantity: z.int().positive().max(20),
    variantId: publicIdSchema,
  })
  .strict();
const cartRemoveIntentSchema = z
  .object({ kind: z.literal("cart.remove"), variantId: publicIdSchema })
  .strict();
const cartQuantityIntentSchema = z
  .object({
    kind: z.literal("cart.quantity"),
    quantity: z.int().nonnegative().max(20),
    variantId: publicIdSchema,
  })
  .strict();

export const storefrontIntentSchema = z.discriminatedUnion("kind", [
  productOpenIntentSchema,
  collectionOpenIntentSchema,
  variantSelectIntentSchema,
  cartAddIntentSchema,
  cartRemoveIntentSchema,
  cartQuantityIntentSchema,
]);

export const storefrontIntentActionSchema = z
  .object({
    id: storefrontIdentifierSchema,
    intent: storefrontIntentSchema,
    label: z.string().trim().min(1).max(120),
  })
  .strict();

const reorderSectionsOperationSchema = z
  .object({
    instanceIds: z.array(storefrontIdentifierSchema).min(1).max(MAX_STOREFRONT_SECTIONS),
    kind: z.literal("reorder-sections"),
  })
  .strict();
const setVisibilityOperationSchema = z
  .object({
    instanceId: storefrontIdentifierSchema,
    kind: z.literal("set-visibility"),
    visible: z.boolean(),
  })
  .strict();
const setSettingOperationSchema = z
  .object({
    instanceId: storefrontIdentifierSchema,
    kind: z.literal("set-setting"),
    settingId: storefrontIdentifierSchema,
    value: settingValueSchema,
  })
  .strict();
const resetSettingOperationSchema = z
  .object({
    instanceId: storefrontIdentifierSchema,
    kind: z.literal("reset-setting"),
    settingId: storefrontIdentifierSchema,
  })
  .strict();
const addBlockOperationSchema = z
  .object({
    block: blockInstanceSchema,
    kind: z.literal("add-block"),
    sectionId: storefrontIdentifierSchema,
  })
  .strict();
const removeBlockOperationSchema = z
  .object({ instanceId: storefrontIdentifierSchema, kind: z.literal("remove-block") })
  .strict();
const reorderBlocksOperationSchema = z
  .object({
    instanceIds: z.array(storefrontIdentifierSchema).max(MAX_BLOCKS_PER_SECTION),
    kind: z.literal("reorder-blocks"),
    sectionId: storefrontIdentifierSchema,
  })
  .strict();
export const themeOverrideOperationSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("set-shell-presentation"), settings: settingsRecordSchema }).strict(),
  z.object({ kind: z.literal("add-section"), section: sectionInstanceSchema }).strict(),
  z.object({ kind: z.literal("remove-section"), instanceId: storefrontIdentifierSchema }).strict(),
  z.object({ kind: z.literal("set-theme-styles"), styles: themeStylesSchema }).strict(),
  addBlockOperationSchema,
  removeBlockOperationSchema,
  reorderBlocksOperationSchema,
  reorderSectionsOperationSchema,
  z.object({ kind: z.literal("set-editor-name"), instanceId: storefrontIdentifierSchema, name: editorNameSchema.nullable() }).strict(),
  setVisibilityOperationSchema,
  setSettingOperationSchema,
  resetSettingOperationSchema,
]);

export const themeOverrideSchema = z
  .object({
    operations: z.array(themeOverrideOperationSchema).max(MAX_OVERRIDE_OPERATIONS),
    presetId: storefrontIdentifierSchema,
    schemaVersion: z.int().positive(),
    templateId: storefrontIdentifierSchema,
  })
  .strict();

export const experienceDraftSchema = z
  .object({
    bindings: z.array(experienceResourceBindingSchema).max(100),
    experienceId: storefrontIdentifierSchema,
    id: storefrontIdentifierSchema,
    overrides: z.array(themeOverrideSchema).max(10),
    themeId: storefrontIdentifierSchema,
    themeVersion: storefrontSemverSchema,
    version: z.int().positive(),
  })
  .strict();

const experienceSnapshotBaseSchema = z
  .object({
    bindings: z.array(experienceResourceBindingSchema).max(100),
    contact: z
      .object({
        publicContact: publicContactSchema,
        version: z.string().regex(/^[a-f0-9]{64}$/),
      })
      .strict()
      .optional(),
    configurationSchemaVersion: z.int().positive(),
    experienceId: storefrontIdentifierSchema,
    id: storefrontIdentifierSchema,
    overrides: z.array(themeOverrideSchema).max(10),
    platformContractVersion: storefrontSemverSchema,
    provenance: themeProvenanceSchema,
    resolvedTemplates: z.array(pageTemplateSchema).min(1).max(10),
    themeId: storefrontIdentifierSchema,
    themeVersion: storefrontSemverSchema,
    version: z.int().positive(),
  })
  .strict();

export const experienceSnapshotSchema = z.discriminatedUnion("kind", [
  experienceSnapshotBaseSchema.extend({
    approvedAt: z.null(),
    approvedBy: z.null(),
    kind: z.literal("preview"),
  }),
  experienceSnapshotBaseSchema.extend({
    approvedAt: z.iso.datetime(),
    approvedBy: z.string().trim().min(1).max(120),
    kind: z.literal("approved"),
  }),
]);

export const storefrontThemeDescriptorSchema = z
  .object({
    configurationSchemaVersion: z.int().positive(),
    id: storefrontIdentifierSchema,
    platformCompatibility: platformCompatibilitySchema,
    platformContractVersion: storefrontSemverSchema,
    presets: z.array(storefrontIdentifierSchema).min(1).max(20),
    supportedPageTemplates: z.array(pageTypeSchema).min(1).max(10),
    themeVersion: storefrontSemverSchema,
  })
  .strict();

function addIssue(context: z.RefinementCtx, path: PropertyKey[], message: string): void {
  context.addIssue({ code: "custom", message, path });
}

function validateUnique(
  values: readonly string[],
  context: z.RefinementCtx,
  path: PropertyKey[],
  message: string,
): void {
  if (new Set(values).size !== values.length) addIssue(context, path, message);
}

function settingMatchesDefinition(
  value: z.infer<typeof settingValueSchema>,
  definition: z.infer<typeof settingDefinitionSchema>,
  boundedThemeAssets: boolean,
): boolean {
  switch (definition.kind) {
    case "navigation-reference":
      return navigationReferenceSchema.safeParse(value).success;
    case "asset": {
      const asset = assetReferenceSchema.safeParse(value);
      if (!asset.success) return false;
      if (!boundedThemeAssets || !definition.themeOptions) return true;
      const media = asset.data;
      return media.kind === "theme"
        ? definition.themeOptions.some((option) => option.value.path === media.path)
        : media.kind === "catalog" && definition.allowCatalogMedia === true;
    }
    case "boolean":
      return typeof value === "boolean";
    case "link": {
      const link = storefrontLinkSchema.safeParse(value);
      if (!link.success) return false;
      return definition.allowedTargets.includes(
        link.data.target.kind === "external" ? "external" : link.data.target.reference.kind,
      );
    }
    case "number":
      return typeof value === "number" && value >= definition.min && value <= definition.max;
    case "select":
      return (
        typeof value === "string" &&
        definition.options.some(({ value: optionValue }) => optionValue === value)
      );
    case "text":
      return typeof value === "string" && value.length <= definition.maxLength;
    case "collection-reference":
    case "product-reference":
    case "page-reference":
    case "article-reference":
    case "policy-reference": {
      const reference = storefrontResourceReferenceSchema.safeParse(value);
      return reference.success && definition.kind === `${reference.data.kind}-reference`;
    }
  }
}

function validateInstanceSettings(
  settings: Record<string, z.infer<typeof settingValueSchema>>,
  definitions: z.infer<typeof settingDefinitionSchema>[],
  approvedRemoteMediaHosts: Set<string>,
  context: z.RefinementCtx,
  path: PropertyKey[],
  boundedThemeAssets = false,
): void {
  const definitionsById = new Map(definitions.map((definition) => [definition.id, definition]));
  for (const [settingId, value] of Object.entries(settings)) {
    const definition = definitionsById.get(settingId);
    if (!definition) {
      addIssue(context, [...path, "settings", settingId], "The setting is not declared.");
      continue;
    }
    if (!settingMatchesDefinition(value, definition, boundedThemeAssets)) {
      addIssue(context, [...path, "settings", settingId], "The setting value has the wrong type.");
    }
    if (typeof value === "object" && value !== null && "kind" in value && value.kind === "remote") {
      const hostname = new URL(value.url).hostname.toLowerCase();
      if (!approvedRemoteMediaHosts.has(hostname)) {
        addIssue(context, [...path, "settings", settingId], "Remote media host is not approved.");
      }
    }
  }
  for (const definition of definitions) {
    if (definition.kind.endsWith("-reference")) {
      continue;
    }
    if (definition.required && !(definition.id in settings)) {
      addIssue(
        context,
        [...path, "settings", definition.id],
        "A required component setting is missing.",
      );
    }
  }
}

function validateThemePackage(
  themePackage: z.infer<typeof themePackageSchema>,
  context: z.RefinementCtx,
): void {
  const { manifest, presets } = themePackage;
  const { blocks, sections } = manifest.componentRegistry;
  const blockByType = new Map(blocks.map((definition) => [definition.type, definition]));
  const sectionByType = new Map(sections.map((definition) => [definition.type, definition]));
  const approvedRemoteMediaHosts = new Set(manifest.approvedRemoteMediaHosts);

  validateUnique(
    blocks.map(({ type }) => type),
    context,
    ["manifest", "componentRegistry", "blocks"],
    "Block component types must be unique.",
  );
  validateUnique(
    sections.map(({ type }) => type),
    context,
    ["manifest", "componentRegistry", "sections"],
    "Section component types must be unique.",
  );
  for (const [kind, definitions] of [
    ["blocks", blocks],
    ["sections", sections],
  ] as const) {
    definitions.forEach((definition, index) => {
      if (!definition.type.startsWith("core.") && !definition.type.startsWith(`${manifest.id}.`)) {
        addIssue(
          context,
          ["manifest", "componentRegistry", kind, index, "type"],
          "Theme components must use the theme namespace or core namespace.",
        );
      }
      const defaultValue = definition.settings
        .filter((setting) => setting.kind === "asset")
        .map((setting) => setting.default)
        .find((asset) => asset.kind === "remote");
      if (
        defaultValue?.kind === "remote" &&
        !approvedRemoteMediaHosts.has(new URL(defaultValue.url).hostname.toLowerCase())
      ) {
        addIssue(
          context,
          ["manifest", "componentRegistry", kind, index, "settings"],
          "A default remote media host is not approved.",
        );
      }
    });
  }
  sections.forEach((definition, index) => {
    definition.allowedBlockTypes.forEach((blockType, blockIndex) => {
      if (!blockByType.has(blockType)) {
        addIssue(
          context,
          ["manifest", "componentRegistry", "sections", index, "allowedBlockTypes", blockIndex],
          "The allowed block type is not declared.",
        );
      }
    });
  });

  if (
    compareVersions(manifest.platformCompatibility.min, manifest.platformContractVersion) > 0 ||
    compareVersions(
      manifest.platformContractVersion,
      manifest.platformCompatibility.maxExclusive,
    ) >= 0
  ) {
    addIssue(
      context,
      ["manifest", "platformCompatibility"],
      "The package platform contract version is outside its compatibility range.",
    );
  }

  validateUnique(
    presets.map(({ id }) => id),
    context,
    ["presets"],
    "Preset IDs must be unique.",
  );
  presets.forEach((preset, presetIndex) => {
    validateUnique(
      preset.templates.map(({ id }) => id),
      context,
      ["presets", presetIndex, "templates"],
      "Template IDs must be unique within a preset.",
    );
    preset.templates.forEach((template, templateIndex) => {
      const templatePath = ["presets", presetIndex, "templates", templateIndex] as PropertyKey[];
      if (template.styles && manifest.configurationSchemaVersion < 4)
        addIssue(
          context,
          [...templatePath, "styles"],
          "This package does not declare editable theme styles.",
        );
      if (manifest.shellSettings) {
        if (!template.shell)
          addIssue(
            context,
            [...templatePath, "shell"],
            "The shared header and footer presentation is required.",
          );
        else {
          validateInstanceSettings(
            template.shell.settings,
            manifest.shellSettings,
            approvedRemoteMediaHosts,
            context,
            [...templatePath, "shell"],
            manifest.configurationSchemaVersion >= 4,
          );
          if (
            JSON.stringify(template.shell.capabilities) !==
            JSON.stringify(manifest.shellCapabilities ?? [])
          )
            addIssue(
              context,
              [...templatePath, "shell"],
              "Shared shell capabilities must match the package.",
            );
        }
      } else if (template.shell)
        addIssue(
          context,
          [...templatePath, "shell"],
          "This package does not declare shared shell presentation.",
        );
      for (const definition of sections) {
        const instances = template.sections.filter(({ type }) => type === definition.type);
        if (
          definition.authoring &&
          instances.length > 0 &&
          (!definition.authoring.pageTypes.includes(template.pageType) ||
            instances.length > definition.authoring.maxInstances)
        )
          addIssue(
            context,
            [...templatePath, "sections"],
            "The section exceeds its declared page or instance limit.",
          );
      }
      if (!manifest.supportedPageTemplates.includes(template.pageType)) {
        addIssue(context, [...templatePath, "pageType"], "The page template is not supported.");
      }
      validateUnique(
        template.sections.map(({ id }) => id),
        context,
        [...templatePath, "sections"],
        "Section instance IDs must be unique.",
      );
      validateUnique(
        template.sections.flatMap((section) => [section.id, ...section.blocks.map(({ id }) => id)]),
        context,
        [...templatePath, "sections"],
        "Section and block instance IDs must be unique within a template.",
      );
      const visibleCapabilities = new Set<string>(template.shell?.capabilities ?? []);
      template.sections.forEach((section, sectionIndex) => {
        const sectionPath = [...templatePath, "sections", sectionIndex] as PropertyKey[];
        const definition = sectionByType.get(section.type);
        if (!definition) {
          addIssue(
            context,
            [...sectionPath, "type"],
            "The section component type is not declared.",
          );
          return;
        }
        validateInstanceSettings(
          section.settings,
          definition.settings,
          approvedRemoteMediaHosts,
          context,
          sectionPath,
          manifest.configurationSchemaVersion >= 4,
        );
        if (section.required && !section.visible) {
          addIssue(context, [...sectionPath, "visible"], "A required section cannot be hidden.");
        }
        for (const capability of section.capabilities) {
          if (!definition.capabilities.includes(capability)) {
            addIssue(
              context,
              [...sectionPath, "capabilities"],
              "The section instance declares an unsupported capability.",
            );
          }
          if (section.visible) visibleCapabilities.add(capability);
        }
        validateUnique(
          section.blocks.map(({ id }) => id),
          context,
          [...sectionPath, "blocks"],
          "Block instance IDs must be unique within a section.",
        );
        for (const rule of definition.blockRules ?? []) {
          if (!definition.allowedBlockTypes.includes(rule.blockType)) {
            addIssue(
              context,
              [...sectionPath, "blocks"],
              "A block rule references a disallowed block type.",
            );
            continue;
          }
          const count = section.blocks.filter(({ type }) => type === rule.blockType).length;
          if (count < rule.min || count > rule.max) {
            addIssue(
              context,
              [...sectionPath, "blocks"],
              `Block type ${rule.blockType} requires ${rule.min}-${rule.max} instances.`,
            );
          }
        }
        section.blocks.forEach((block, blockIndex) => {
          const blockPath = [...sectionPath, "blocks", blockIndex] as PropertyKey[];
          const blockDefinition = blockByType.get(block.type);
          if (!blockDefinition) {
            addIssue(context, [...blockPath, "type"], "The block component type is not declared.");
            return;
          }
          if (!definition.allowedBlockTypes.includes(block.type)) {
            addIssue(
              context,
              [...blockPath, "type"],
              "The block type is not allowed in this section.",
            );
          }
          validateInstanceSettings(
            block.settings,
            blockDefinition.settings,
            approvedRemoteMediaHosts,
            context,
            blockPath,
            manifest.configurationSchemaVersion >= 4,
          );
          for (const capability of block.capabilities) {
            if (!blockDefinition.capabilities.includes(capability)) {
              addIssue(
                context,
                [...blockPath, "capabilities"],
                "The block instance declares an unsupported capability.",
              );
            }
            if (section.visible && block.visible) visibleCapabilities.add(capability);
          }
        });
      });
      for (const capability of template.requiredCapabilities) {
        if (!visibleCapabilities.has(capability)) {
          addIssue(
            context,
            [...templatePath, "requiredCapabilities"],
            `Required capability ${capability} is not provided by a visible instance.`,
          );
        }
      }
    });
  });
}

export type AssetReference = z.infer<typeof assetReferenceSchema>;
export type BlockDefinition = z.infer<typeof blockDefinitionSchema>;
export type BlockInstance = z.infer<typeof blockInstanceSchema>;
export type ExperienceDraft = z.infer<typeof experienceDraftSchema>;
export type ExperienceSnapshot = z.infer<typeof experienceSnapshotSchema>;
export type FixtureBinding = z.infer<typeof fixtureBindingSchema>;
export type PresentationViewModelKind = z.infer<typeof presentationViewModelKindSchema>;
export type SectionCompositionBindingSlot = z.infer<typeof sectionCompositionBindingSlotSchema>;
export type SectionCompositionDescriptor = z.infer<typeof sectionCompositionDescriptorSchema>;
export type ThemeCompositionDescriptor = z.infer<typeof themeCompositionDescriptorSchema>;
export type CatalogResourceBinding = z.infer<typeof catalogResourceBindingSchema>;
export type CatalogResourceReference = z.infer<typeof catalogResourceReferenceSchema>;
export type SettingDefinition = z.infer<typeof settingDefinitionSchema>;
export type ExperienceResourceBinding = z.infer<typeof experienceResourceBindingSchema>;
export type PresentationAvailability = z.infer<typeof presentationAvailabilitySchema>;
export type PresentationCollection = z.infer<typeof presentationCollectionSchema>;
export type PresentationProduct = z.infer<typeof presentationProductSchema>;
export type StorefrontIntent = z.infer<typeof storefrontIntentSchema>;
export type StorefrontIntentAction = z.infer<typeof storefrontIntentActionSchema>;
export type PageTemplate = z.infer<typeof pageTemplateSchema>;
export type SectionInstance = z.infer<typeof sectionInstanceSchema>;
export type SectionDefinition = z.infer<typeof sectionDefinitionSchema>;
export type StorefrontAction = z.infer<typeof storefrontActionSchema>;
export type StorefrontThemeDescriptor = z.infer<typeof storefrontThemeDescriptorSchema>;
export type ThemeManifest = z.infer<typeof themeManifestSchema>;
export type ThemeOverride = z.infer<typeof themeOverrideSchema>;
export type ThemeOverrideOperation = z.infer<typeof themeOverrideOperationSchema>;
export type ThemePackage = z.infer<typeof themePackageSchema>;
export type ThemePackageMigrationBoundary = z.infer<typeof themePackageMigrationBoundarySchema>;
export type ThemePackageRegistration = z.infer<typeof themePackageRegistrationSchema>;
export type ThemePreset = z.infer<typeof themePresetSchema>;
