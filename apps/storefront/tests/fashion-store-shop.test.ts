import { describe, expect, test } from "bun:test";

import { availableCollectionItems, normalizeFashionStoreCatalogPresentation } from "../app/themes/fashion-store/contracts/catalog-presentation";
import {
  fashionStoreShopData,
  fashionStoreShopFixtures,
  filterFashionStoreShopProducts,
} from "../app/themes/fashion-store/fixtures/pages/shop";
import {
  fashionStoreShopSourcePages,
  resolveFashionStoreShopLayout,
} from "../app/themes/fashion-store/contracts/pages/shop";
import { fashionStoreEnabledPageContracts } from "../app/themes/fashion-store/page-contracts";

describe("Fashion Store Shop layout family", () => {
  test("loads every product across availability batches", async () => {
    const { useCommerceApi } = await import("../app/composables/use-commerce-api");
    const requests: string[][] = [];
    const ids = Array.from({ length: 65 }, (_, index) => String(index));
    const config = Object.getOwnPropertyDescriptor(globalThis, "useRuntimeConfig");
    const fetch = Object.getOwnPropertyDescriptor(globalThis, "$fetch");
    try {
      Object.defineProperty(globalThis, "useRuntimeConfig", { configurable: true, value: () => ({ public: { apiBase: "/api" } }) });
      Object.defineProperty(globalThis, "$fetch", { configurable: true, value: (
        path: string, options: { body: { productIds: string[]; currency: string } },
      ) => {
        expect(path).toBe("/catalog/products/availability");
        expect(options.body.currency).toBe("USD");
        requests.push(options.body.productIds);
        return { data: { variants: options.body.productIds.map((productId) => ({ productId })) } };
      } });
      const data = await useCommerceApi().getCatalogAvailability("USD", ids, new AbortController().signal);
      expect(requests.map((batch) => batch.length)).toEqual([32, 32, 1]);
      expect(data.map(({ productId }) => productId)).toEqual(ids);
    } finally {
      if (config) Object.defineProperty(globalThis, "useRuntimeConfig", config);
      else Reflect.deleteProperty(globalThis, "useRuntimeConfig");
      if (fetch) Object.defineProperty(globalThis, "$fetch", fetch);
      else Reflect.deleteProperty(globalThis, "$fetch");
    }
  });

  test("matches size and color on the same sellable variant and sorts on the price displayed", () => {
    const grid = normalizeFashionStoreCatalogPresentation(
      fashionStoreShopFixtures["fashion-store-shop"].viewModels.shop, "/shop",
    );
    if (grid.variant !== "grid") throw new Error("Expected product list");
    const items = grid.items.slice(0, 3);
    const [a, b] = items.map((item) => item.product.productId);
    const variants = [
      { productId: a!, variantId: "one", amount: 2000, options: { color: "Blue", size: "XL" } },
      { productId: a!, variantId: "two", amount: 1000, options: { Color: "Red", Size: "M" } },
      { productId: b!, variantId: "three", amount: 1500, options: { color: "Blue", size: "M" } },
    ];
    const matches = availableCollectionItems(items, variants, { color: "Blue", size: "M" }, "featured", "USD");
    expect(matches.map((item) => item.product.productId)).toEqual([b]);
    const sorted = availableCollectionItems(items, variants, {}, "price-desc", "USD");
    expect(sorted.map((item) => item.product.priceLabel)).toEqual(["$15.00", "$10.00", "Unavailable"]);
    expect(sorted.at(-1)?.product.actionState.kind).toBe("unavailable");
    expect(sorted.at(-1)?.product.destination).toEqual(items[2]!.product.destination);
    expect(items[2]!.product.actionState.kind).toBe("available");
  });

  test("pins the three source identities to one explicit layout model", () => {
    expect(
      fashionStoreShopSourcePages.map(({ id, layout, route, sourceEntry, sourceSha256 }) => ({
        id,
        layout,
        route,
        sourceEntry,
        sourceSha256,
      })),
    ).toEqual([
      {
        id: "shop-left",
        layout: "left",
        route: "/shop",
        sourceEntry: "demo-fashion-store-shop.html",
        sourceSha256: "1efb50af3ca47307a3c214457dacebb1493e97fb610dad5c28cc6c639c149af3",
      },
      {
        id: "shop-none",
        layout: "none",
        route: "/shop/no-sidebar",
        sourceEntry: "demo-fashion-store-no-sidebar.html",
        sourceSha256: "b4b91a8b91aac11fe333a1618e2923be8db5dafca734431dc897830ad8c29bc6",
      },
      {
        id: "shop-right",
        layout: "right",
        route: "/shop/right-sidebar",
        sourceEntry: "demo-fashion-store-right-sidebar.html",
        sourceSha256: "54d681fffdb48e25c230264a3fa896c12a488d3b3d817581d73a49784b6afbe9",
      },
    ]);
    expect(resolveFashionStoreShopLayout("/shop/").layout).toBe("left");
    expect(resolveFashionStoreShopLayout("/shop/no-sidebar").layout).toBe("none");
    expect(resolveFashionStoreShopLayout("/shop/right-sidebar").layout).toBe("right");
    expect(() => resolveFashionStoreShopLayout("/shop/unknown")).toThrow(
      "Unknown Fashion Store Shop route",
    );
  });

  test("keeps source product order and filters without adding result copy", () => {
    expect(fashionStoreShopData.products).toHaveLength(12);
    expect(fashionStoreShopData.products.map(({ name }) => name)).toEqual([
      "Textured sweater",
      "Traveller shirt",
      "Crewneck sweatshirt",
      "Skinny trousers",
      "Sleeve sweater",
      "Pocket sweatshirt",
      "Cotton sweater",
      "Texture regular",
      "Sequined dress",
      "Bermuda shorts",
      "Traveller shirt",
      "Textured sweater",
    ]);
    expect(filterFashionStoreShopProducts(fashionStoreShopData.products, {})).toHaveLength(12);
    expect(
      fashionStoreShopData.arrivals.flat().map(({ name, originalPrice, price }) => ({
        name,
        originalPrice,
        price,
      })),
    ).toEqual([
      { name: "Textured sweater", originalPrice: "$30.00", price: "$23.00" },
      { name: "Traveller shirt", originalPrice: "$50.00", price: "$43.00" },
      { name: "Crewneck tshirt", originalPrice: "$20.00", price: "$15.00" },
      { name: "Skinny trousers", originalPrice: "$15.00", price: "$10.00" },
      { name: "Sleeve sweater", originalPrice: "$35.00", price: "$30.00" },
      { name: "Pocket white", originalPrice: "$20.00", price: "$15.00" },
    ]);
    expect(
      filterFashionStoreShopProducts(fashionStoreShopData.products, {
        category: "Jeans",
        color: "Blue",
        size: "M",
        tag: "Cotton",
      }).map(({ id }) => id),
    ).toEqual(["textured-sweater-01"]);
  });

  test("keeps the complete Shop family enabled as later pages become ready", () => {
    expect(fashionStoreEnabledPageContracts.map(({ id }) => id)).toEqual([
      "home",
      "shop-left",
      "shop-none",
      "shop-right",
      "collection",
      "product",
      "cart",
      "checkout",
      "wishlist",
      "account",
      "magazine",
      "article",
      "about",
      "faq",
      "contact",
    ]);
  });

  test("normalizes every fixture Shop route into the accepted shared grid", () => {
    for (const { layout, route } of fashionStoreShopSourcePages) {
      const presentation = normalizeFashionStoreCatalogPresentation(
        fashionStoreShopFixtures["fashion-store-shop"].viewModels.shop,
        route,
      );
      expect(presentation.variant).toBe("grid");
      if (presentation.variant !== "grid") throw new Error("Expected a Shop grid.");
      expect(presentation.layout).toBe(layout);
      expect(presentation.items).toHaveLength(12);
      expect(presentation.pagination).toBe(true);
      expect(presentation.filters.category).toHaveLength(7);
    }
  });
});
