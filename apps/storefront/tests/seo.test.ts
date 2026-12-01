import { describe, expect, test } from "bun:test";
import { editorRelease } from "./fixtures/editor-context";
import { catalogRelease } from "../app/generated/catalog";
import { featuredProducts } from "../app/generated/featured-products";
import {
  breadcrumbStructuredData,
  canonicalUrl,
  productStructuredData,
  storefrontShareImage,
} from "../app/utils/seo";

describe("storefront SEO", () => {
  test("uses frozen brand imagery with product precedence and leaves historical releases without it empty", () => {
    const image = {
      src: "https://media.example.test/catalog-release-media/sha256/" + "a".repeat(64),
      alt: "Shop",
      width: 80,
      height: 40,
    };
    const release = {
      ...editorRelease,
      identity: { ...editorRelease.identity, socialShareMedia: image },
    };
    expect(storefrontShareImage(release)).toBe(image.src);
    expect(storefrontShareImage(release, { media: [{ ...image, src: "/products/bag.png" }] })).toBe(
      new URL("/products/bag.png", release.site.origin).href,
    );
    expect(storefrontShareImage(editorRelease)).toBeUndefined();
  });

  test("uses one canonical origin and published snapshot for visible offer data", () => {
    const product = featuredProducts[0]!;
    const structured = productStructuredData(product, catalogRelease.site.origin);
    expect(canonicalUrl(catalogRelease.site.origin, `/products/${product.slug}`)).toBe(
      "https://shop.example.invalid/products/atlas-carry-on",
    );
    expect(structured).toMatchObject({
      "@type": "Product",
      name: "Atlas Carry-on",
      offers: {
        "@type": "Offer",
        price: "129.00",
        priceCurrency: "USD",
      },
    });
    expect(structured.offers).not.toHaveProperty("availability");
  });

  test("emits ordered breadcrumb structured data", () => {
    expect(
      breadcrumbStructuredData(
        [
          { name: "Home", path: "/" },
          { name: "Travel", path: "/collections/travel-essentials" },
        ],
        catalogRelease.site.origin,
      ).itemListElement,
    ).toHaveLength(2);
  });
});
