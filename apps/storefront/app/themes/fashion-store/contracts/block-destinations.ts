import type { SectionInstance } from "@shoppp/contracts";

import type { PresentationViewModel } from "../../../theme-engine/view-models";
import { fashionStoreRoutePaths } from "../page-contracts";

type LiveHomeViewModel = Extract<PresentationViewModel, { kind: "home" }>;

export function fashionStoreBlockReferenceId(
  block: SectionInstance["blocks"][number],
  key: string,
  kind: "article" | "collection",
): string | undefined {
  const value = block.settings[key];
  return typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === kind &&
    "id" in value &&
    typeof value.id === "string"
    ? value.id
    : undefined;
}

export function resolveFashionStoreBlockReferenceHref(
  data: Pick<LiveHomeViewModel, "resourceDestinations"> | null,
  block: SectionInstance["blocks"][number],
  key: string,
  kind: "article" | "collection",
): string | undefined {
  const id = fashionStoreBlockReferenceId(block, key, kind);
  if (!id) {
    return data
      ? undefined
      : kind === "article"
        ? fashionStoreRoutePaths.article
        : fashionStoreRoutePaths.collection;
  }
  if (!data) {
    return kind === "article" ? fashionStoreRoutePaths.article : fashionStoreRoutePaths.collection;
  }
  return data.resourceDestinations.find(
    (destination) => destination.id === id && destination.kind === kind,
  )?.href;
}

export function campaignReference(block: SectionInstance["blocks"][number]) {
  const link = block.settings.destination;
  if (!link || typeof link !== "object") return undefined;
  if ("kind" in link && link.kind === "collection") return link;
  if ("target" in link && link.target.kind === "internal") {
    const reference = link.target.reference;
    if (reference.kind === "collection" || reference.kind === "product" || reference.kind === "page")
      return reference;
  }
  return undefined;
}

export function campaignPresentation(
  block: SectionInstance["blocks"][number],
  destinations: Pick<LiveHomeViewModel, "resourceDestinations"> | null,
) {
  const reference = campaignReference(block);
  const destination = reference && destinations?.resourceDestinations.find(
    ({ id, kind }) => reference.kind === kind && reference.id === id,
  );
  const manualPrice = typeof block.settings.price === "string" ? block.settings.price.trim() : "";
  if (destinations && !block.settings.destination && manualPrice) {
    return {
      buttonLabel: "Shop all products",
      href: fashionStoreRoutePaths["shop-left"],
      price: manualPrice,
    };
  }
  const buttonLabel = block.settings["button-label"];
  return {
    buttonLabel: typeof buttonLabel === "string" ? buttonLabel : undefined,
    href: destinations ? destination?.href ?? "" : fashionStoreRoutePaths.collection,
    price: manualPrice || destination?.startingPrice || "",
  };
}
