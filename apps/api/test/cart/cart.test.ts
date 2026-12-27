import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, test } from "vitest";

import { canonicalCatalogReleaseSchema } from "@shoppp/contracts";

import { createApp } from "../../src/http/app";
import { getCanonicalDeployedCatalogRelease } from "../../src/storefront-experience/catalog-resources";

const now = "2026-07-30T00:00:00.000Z";
const ids = {
  flat: "ship_01J00000000000000000000001",
  free: "ship_01J00000000000000000000003",
  product: "prd_01J00000000000000000000000",
  variant: "var_01J00000000000000000000000",
  warehouse: "wh_01J000000000000000000000000",
  weight: "ship_01J00000000000000000000002",
  zone: "zone_01J0000000000000000000000",
};

async function resetAndSeed(): Promise<void> {
  await env.DB.batch([
    env.DB.prepare("PRAGMA defer_foreign_keys = ON"),
    env.DB.prepare("DELETE FROM idempotency_claims"),
    env.DB.prepare("DELETE FROM cart_lines"),
    env.DB.prepare("DELETE FROM carts"),
    env.DB.prepare("DELETE FROM settings WHERE key = 'launch_configuration'"),
    env.DB.prepare("DELETE FROM shipping_methods"),
    env.DB.prepare("DELETE FROM shipping_zone_countries"),
    env.DB.prepare("DELETE FROM shipping_zones"),
    env.DB.prepare("DELETE FROM inventory_items"),
    env.DB.prepare("DELETE FROM warehouses"),
    env.DB.prepare("DELETE FROM product_media"),
    env.DB.prepare("DELETE FROM product_media_assets"),
    env.DB.prepare("DELETE FROM product_reviews"),
    env.DB.prepare("DELETE FROM product_revisions"),
    env.DB.prepare("DELETE FROM prices"),
    env.DB.prepare("DELETE FROM price_lists"),
    env.DB.prepare("DELETE FROM product_variants"),
    env.DB.prepare("DELETE FROM products"),
    env.DB.prepare("DELETE FROM catalog_releases"),
  ]);
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO products (id, slug, name, description, status, seo_title, seo_description, published_at, created_at, updated_at) VALUES (?, 'atlas', 'Atlas', 'Carry-on', 'published', 'Atlas', 'Atlas carry-on', ?, ?, ?)",
    ).bind(ids.product, now, now, now),
    env.DB.prepare(
      "INSERT INTO product_variants (id, product_id, sku, title, option_values_json, weight_grams, length_mm, width_mm, height_mm, status, created_at, updated_at) VALUES (?, ?, 'ATLAS-BLK', 'Black', '{\"color\":\"Black\"}', 2900, 550, 350, 220, 'active', ?, ?)",
    ).bind(ids.variant, ids.product, now, now),
    env.DB.prepare(
      "INSERT INTO price_lists (id, code, currency, status, created_at, updated_at) VALUES ('pl_usd', 'GLOBAL-USD', 'USD', 'active', ?, ?)",
    ).bind(now, now),
    env.DB.prepare(
      "INSERT INTO prices (id, price_list_id, variant_id, amount, compare_at_amount, created_at, updated_at) VALUES ('price_usd', 'pl_usd', ?, 12900, 15000, ?, ?)",
    ).bind(ids.variant, now, now),
    env.DB.prepare(
      "INSERT INTO warehouses (id, code, name, created_at) VALUES (?, 'PRIMARY', 'Primary', ?)",
    ).bind(ids.warehouse, now),
    env.DB.prepare(
      "INSERT INTO inventory_items (variant_id, warehouse_id, on_hand_quantity, reserved_quantity, oversell_limit, version, updated_at) VALUES (?, ?, 10, 0, 0, 0, ?)",
    ).bind(ids.variant, ids.warehouse, now),
    env.DB.prepare(
      "INSERT INTO shipping_zones (id, name, status, created_at, updated_at) VALUES (?, 'US', 'active', ?, ?)",
    ).bind(ids.zone, now, now),
    env.DB.prepare(
      "INSERT INTO shipping_zone_countries (zone_id, country_code) VALUES (?, 'US')",
    ).bind(ids.zone),
    ...[
      [ids.flat, "Ground", "flat", 700, null, null, null],
      [ids.weight, "Weight", "weight", 450, null, 1, 5_000],
      [ids.free, "Free threshold", "flat", 900, 10_000, null, null],
    ].map(([id, name, type, amount, threshold, min, max]) =>
      env.DB.prepare(
        "INSERT INTO shipping_methods (id, zone_id, name, calculation_type, price_amount, currency, free_threshold_amount, min_weight_grams, max_weight_grams, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'USD', ?, ?, ?, 'active', ?, ?)",
      ).bind(id, ids.zone, name, type, amount, threshold, min, max, now, now),
    ),
  ]);
}

async function seedDeployedRelease(
  releaseId: string,
  productId = ids.product,
  variantId = ids.variant,
  variantStatus: "active" | "disabled" = "active",
): Promise<void> {
  const manifest = canonicalCatalogReleaseSchema.parse({
    collections: [],
    generatedAt: now,
    policies: [
      {
        description: "Privacy policy",
        effectiveDate: "2026-07-30",
        sections: [{ body: "Private storefront policy.", heading: "Privacy" }],
        slug: "privacy",
        title: "Privacy",
      },
    ],
    products: [
      {
        collectionIds: [],
        collectionSlugs: [],
        description: "Carry-on",
        id: productId,
        media: [],
        name: "Atlas",
        seoDescription: "Atlas carry-on",
        seoTitle: "Atlas",
        slug: "atlas-release-slug",
        status: "published",
        variants: [
          {
            id: variantId,
            optionValues: { color: "Black" },
            prices: [{ amount: 12_900, currency: "USD" }],
            sku: "ATLAS-BLK",
            status: variantStatus,
            title: "Black",
            weightGrams: 2_900,
          },
        ],
      },
    ],
    redirects: [],
    releaseId,
    routes: ["/products/atlas-release-slug", "/policies/privacy"],
    schemaVersion: 2,
    site: {
      defaultCurrency: "USD",
      freshnessHours: 24,
      name: "Fashion staging",
      origin: "https://preview.example.test",
    },
  });
  await env.DB.prepare(
    `INSERT INTO catalog_releases
       (id, status, manifest_json, approved_at, deployed_at, created_at, updated_at)
     VALUES (?, 'deployed', ?, ?, ?, ?, ?)`,
  )
    .bind(releaseId, JSON.stringify(manifest), now, now, now, now)
    .run();
}

function cartRequest(path: string, token?: string, init: RequestInit = {}): Request {
  return new Request(`https://api.example.test${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `CartToken ${token}` } : {}),
      ...init.headers,
    },
  });
}

describe("guest cart authority", () => {
  beforeEach(resetAndSeed);

  test("blocks a published Product whose color and SKU association is unverified", async () => {
    await seedDeployedRelease("release-assortment-review");
    const app = createApp();
    const created = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-assortment-review" },
        method: "POST",
      }),
      env,
    );
    const { data } = await created.json<{ data: { token: string } }>();
    const add = (key: string) =>
      app.fetch(
        cartRequest("/cart/lines", data.token, {
          body: JSON.stringify({
            quantity: 1,
            releaseId: "release-assortment-review",
            variantId: ids.variant,
          }),
          headers: { "Idempotency-Key": key },
          method: "POST",
        }),
        env,
      );
    expect((await add("cart-add-before-assortment-review")).status).toBe(200);

    await env.DB.prepare(
      `INSERT INTO product_revisions
        (id, product_id, base_product_version, version, status, content_json, created_by, created_at, updated_at, published_at)
       VALUES (?, ?, 1, 1, 'published', ?, 'catalog-test', ?, ?, ?)`,
    )
      .bind(
        "revision-assortment-review",
        ids.product,
        JSON.stringify({
          description: "Carry-on",
          media: [
            {
              altText: "Carry-on",
              height: 100,
              id: "media-assortment-review",
              r2Key: "catalog/products/atlas.jpg",
              width: 100,
            },
          ],
          name: "Atlas",
          presentation: { purchaseStatus: "unverified", specifications: [] },
          seoDescription: "Atlas carry-on",
          seoTitle: "Atlas",
        }),
        now,
        now,
        now,
      )
      .run();

    const live = await app.fetch(
      new Request("https://api.example.test/catalog/products/atlas/live?currency=USD"),
      env,
    );
    expect(live.status).toBe(409);
    expect(await live.json()).toMatchObject({ error: { code: "product_assortment_unverified" } });
    const rejected = await add("cart-add-after-assortment-review");
    expect(rejected.status).toBe(422);
    expect(await rejected.json()).toMatchObject({ error: { code: "cart_quantity_unavailable" } });
    const cart = await app.fetch(cartRequest("/cart", data.token), env);
    expect(await cart.json()).toMatchObject({
      data: { adjustments: [expect.objectContaining({ code: "availability_changed" })] },
    });

    await env.DB.prepare(
      `INSERT INTO product_revisions
        (id, product_id, base_product_version, base_published_revision_id, version, status, content_json, created_by, created_at, updated_at, published_at)
       SELECT 'revision-assortment-verified', product_id, base_product_version, id, 1,
              'published', json_remove(content_json, '$.presentation.purchaseStatus'),
              created_by, created_at, updated_at, '2026-07-31T00:00:00.000Z'
         FROM product_revisions WHERE id = 'revision-assortment-review'`,
    ).run();
    const verified = await app.fetch(
      new Request("https://api.example.test/catalog/products/atlas/live?currency=USD"),
      env,
    );
    expect(verified.status).toBe(200);
    expect((await add("cart-add-after-assortment-verified")).status).toBe(200);
  });

  test("serves live currency and availability from API authority", async () => {
    const response = await createApp().fetch(
      new Request("https://api.example.test/catalog/products/atlas/live?currency=USD"),
      env,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: {
        slug: "atlas",
        variants: [
          {
            available: true,
            id: ids.variant,
            price: { amount: 12_900, compareAtAmount: 15_000, currency: "USD" },
          },
        ],
      },
    });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  test("uses the same deterministic eligible price for live product and cart totals", async () => {
    await seedDeployedRelease("release-price-parity");
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO price_lists (id, code, currency, status, created_at, updated_at) VALUES ('pl_usd_priority', 'A-USD', 'USD', 'active', ?, ?)",
      ).bind(now, now),
      env.DB.prepare(
        "INSERT INTO prices (id, price_list_id, variant_id, amount, compare_at_amount, created_at, updated_at) VALUES ('price_usd_priority', 'pl_usd_priority', ?, 9900, 12000, ?, ?)",
      ).bind(ids.variant, now, now),
    ]);
    const app = createApp();
    const live = await app.fetch(
      new Request("https://api.example.test/catalog/products/atlas/live?currency=USD"),
      env,
    );
    expect(live.status).toBe(200);
    expect(await live.json()).toMatchObject({
      data: {
        variants: [
          {
            id: ids.variant,
            price: { amount: 9_900, compareAtAmount: 12_000, currency: "USD" },
          },
        ],
      },
    });

    const created = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-price-parity-01" },
        method: "POST",
      }),
      env,
    );
    const { data } = await created.json<{ data: { token: string } }>();
    const added = await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({
          expectedUnitPrice: { amount: 12_900, currency: "USD" },
          quantity: 2,
          releaseId: "release-price-parity",
          variantId: ids.variant,
        }),
        headers: { "Idempotency-Key": "cart-add-price-parity-0001" },
        method: "POST",
      }),
      env,
    );
    expect(added.status).toBe(200);
    expect(await added.json()).toMatchObject({
      data: {
        adjustments: [],
        canCheckout: true,
        lines: [
          {
            lineTotal: { amount: 19_800, currency: "USD" },
            unitPrice: { amount: 9_900, currency: "USD" },
          },
        ],
        totals: { grandTotal: 19_800, subtotal: 19_800 },
      },
    });
  });

  test("accepts a proof-marked building release only in staging", async () => {
    await seedDeployedRelease("release-staging-proof");
    await env.DB.prepare(
      "UPDATE catalog_releases SET status = 'building', deployed_at = NULL, build_correlation_id = 'staging-proof:test-run' WHERE id = ?",
    )
      .bind("release-staging-proof")
      .run();
    const app = createApp();
    const created = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-staging-proof-01" },
        method: "POST",
      }),
      env,
    );
    const { data } = await created.json<{ data: { token: string } }>();
    const lineRequest = (idempotencyKey: string) =>
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({
          quantity: 1,
          releaseId: "release-staging-proof",
          variantId: ids.variant,
        }),
        headers: { "Idempotency-Key": idempotencyKey },
        method: "POST",
      });

    expect((await app.fetch(lineRequest("cart-add-staging-proof-0001"), env)).status).toBe(200);
    await expect(
      getCanonicalDeployedCatalogRelease(env.DB, "release-staging-proof"),
    ).rejects.toMatchObject({ code: "catalog_release_unavailable", status: 422 });
  });

  test("keeps unavailable price-list states out of live product output", async () => {
    const app = createApp();
    const expectCurrencyUnavailable = async () => {
      const response = await app.fetch(
        new Request("https://api.example.test/catalog/products/atlas/live?currency=USD"),
        env,
      );
      expect(response.status).toBe(422);
      expect(await response.json()).toMatchObject({ error: { code: "currency_unavailable" } });
    };

    await env.DB.prepare("UPDATE price_lists SET status = 'archived' WHERE id = 'pl_usd'").run();
    await expectCurrencyUnavailable();
    await env.DB.prepare(
      "UPDATE price_lists SET status = 'active', starts_at = '2099-01-01T00:00:00.000Z' WHERE id = 'pl_usd'",
    ).run();
    await expectCurrencyUnavailable();
    await env.DB.prepare(
      "UPDATE price_lists SET starts_at = NULL, ends_at = '2020-01-01T00:00:00.000Z' WHERE id = 'pl_usd'",
    ).run();
    await expectCurrencyUnavailable();
    await env.DB.prepare(
      "UPDATE price_lists SET ends_at = NULL, currency = 'EUR' WHERE id = 'pl_usd'",
    ).run();
    await expectCurrencyUnavailable();
    await env.DB.prepare("UPDATE price_lists SET currency = 'USD' WHERE id = 'pl_usd'").run();
    await env.DB.prepare("DELETE FROM prices WHERE variant_id = ?").bind(ids.variant).run();
    await expectCurrencyUnavailable();
  });

  test("returns sellable variants in a bounded availability request for the deployed release", async () => {
    await seedDeployedRelease("availability-release");
    const app = createApp();
    const batch = (productIds: string[], currency = "USD") => app.fetch(
      new Request("https://api.example.test/catalog/products/availability", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-preview-catalog-release": "availability-release" },
        body: JSON.stringify({ currency, productIds }),
      }), env,
    );
    const available = await batch([ids.product]);
    expect(available.status).toBe(200);
    expect(await available.json()).toMatchObject({ data: { variants: [{
      productId: ids.product, variantId: ids.variant, amount: 12900, options: { color: "Black" },
    }] } });
    expect(await (await batch([ids.product], "JPY")).json()).toMatchObject({ data: { variants: [] } });
    expect((await batch(Array(33).fill(ids.product))).status).toBe(422);
    await env.DB.prepare("UPDATE inventory_items SET on_hand_quantity = 0, oversell_limit = 0 WHERE variant_id = ?")
      .bind(ids.variant).run();
    expect(await (await batch([ids.product])).json()).toMatchObject({ data: { variants: [] } });
  });

  test("resolves a live product by stable ID after its slug changes", async () => {
    await seedDeployedRelease("release-stable-product");
    await env.DB.prepare("UPDATE products SET slug = 'atlas-renamed' WHERE id = ?")
      .bind(ids.product)
      .run();
    const response = await createApp().fetch(
      new Request(
        `https://api.example.test/catalog/products/by-id/${ids.product}/live?currency=USD`,
        { headers: { "X-Preview-Catalog-Release": "release-stable-product" } },
      ),
      env,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: { id: ids.product, slug: "atlas-renamed", variants: [{ id: ids.variant }] },
    });
  });

  test("binds the first deployed release and rejects foreign variants or later release changes", async () => {
    await seedDeployedRelease("release-cart-a");
    await seedDeployedRelease(
      "release-cart-b",
      "prd_01JFOREIGNPRODUCT0000000000",
      "var_01JFOREIGNVARIANT0000000000",
    );
    await seedDeployedRelease("release-cart-disabled", ids.product, ids.variant, "disabled");
    const app = createApp();
    const created = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-release-bound-1" },
        method: "POST",
      }),
      env,
    );
    const { data } = await created.json<{ data: { token: string } }>();
    const added = await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({
          quantity: 1,
          releaseId: "release-cart-b",
          variantId: ids.variant,
        }),
        headers: {
          "Idempotency-Key": "cart-add-release-bound-001",
          "X-Preview-Catalog-Release": "release-cart-a",
        },
        method: "POST",
      }),
      env,
    );
    expect(added.status).toBe(200);

    const conflict = await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({ quantity: 1, variantId: ids.variant }),
        headers: {
          "Idempotency-Key": "cart-add-release-conflict-1",
          "X-Preview-Catalog-Release": "release-cart-b",
        },
        method: "POST",
      }),
      env,
    );
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({ error: { code: "cart_release_conflict" } });

    const switchedSessionRequests = [
      cartRequest("/cart", data.token, {
        headers: { "X-Preview-Catalog-Release": "release-cart-b" },
      }),
      cartRequest(`/cart/lines/${ids.variant}`, data.token, {
        body: JSON.stringify({ quantity: 2 }),
        headers: {
          "Idempotency-Key": "cart-release-switch-update-1",
          "X-Preview-Catalog-Release": "release-cart-b",
        },
        method: "PATCH",
      }),
      cartRequest(`/cart/lines/${ids.variant}`, data.token, {
        headers: {
          "Idempotency-Key": "cart-release-switch-delete-1",
          "X-Preview-Catalog-Release": "release-cart-b",
        },
        method: "DELETE",
      }),
      cartRequest("/cart/shipping", data.token, {
        body: JSON.stringify({
          shippingAddress: {
            city: "Portland",
            countryCode: "US",
            line1: "100 Market Street",
            name: "Example Shopper",
            postalCode: "97205",
            region: "OR",
          },
        }),
        headers: {
          "Idempotency-Key": "cart-release-switch-shipping-1",
          "X-Preview-Catalog-Release": "release-cart-b",
        },
        method: "PUT",
      }),
    ];
    for (const request of switchedSessionRequests) {
      const response = await app.fetch(request, env);
      expect(response.status).toBe(409);
      expect(await response.json()).toMatchObject({
        error: { code: "cart_release_conflict" },
      });
    }
    const retained = await app.fetch(
      cartRequest("/cart", data.token, {
        headers: { "X-Preview-Catalog-Release": "release-cart-a" },
      }),
      env,
    );
    expect(await retained.json()).toMatchObject({
      data: { lines: [{ quantity: 1 }], shippingAddress: null },
    });

    const foreign = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-foreign-release-1" },
        method: "POST",
      }),
      env,
    );
    const foreignCart = await foreign.json<{ data: { token: string } }>();
    const rejected = await app.fetch(
      cartRequest("/cart/lines", foreignCart.data.token, {
        body: JSON.stringify({ quantity: 1, variantId: ids.variant }),
        headers: {
          "Idempotency-Key": "cart-add-foreign-variant-01",
          "X-Preview-Catalog-Release": "release-cart-b",
        },
        method: "POST",
      }),
      env,
    );
    expect(rejected.status).toBe(422);
    expect(await rejected.json()).toMatchObject({
      error: { code: "catalog_variant_not_in_release" },
    });

    const disabled = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-disabled-release-1" },
        method: "POST",
      }),
      env,
    );
    const disabledCart = await disabled.json<{ data: { token: string } }>();
    const disabledVariant = await app.fetch(
      cartRequest("/cart/lines", disabledCart.data.token, {
        body: JSON.stringify({ quantity: 1, variantId: ids.variant }),
        headers: {
          "Idempotency-Key": "cart-add-disabled-variant-01",
          "X-Preview-Catalog-Release": "release-cart-disabled",
        },
        method: "POST",
      }),
      env,
    );
    expect(disabledVariant.status).toBe(422);
    expect(await disabledVariant.json()).toMatchObject({
      error: { code: "catalog_variant_not_in_release" },
    });
  });

  test("creates, resumes, mutates, and safely replays one opaque-token cart", async () => {
    await seedDeployedRelease("release-static-001");
    const app = createApp();
    const createdResponse = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-resume-000001" },
        method: "POST",
      }),
      env,
    );
    expect(createdResponse.status).toBe(201);
    const created = await createdResponse.json<{
      data: { cart: { lines: unknown[] }; token: string };
    }>();
    expect(created.data.token).not.toContain("cart_");
    expect(created.data.cart.lines).toEqual([]);

    const mutation = () =>
      app.fetch(
        cartRequest("/cart/lines", created.data.token, {
          body: JSON.stringify({
            expectedUnitPrice: { amount: 12_900, currency: "USD" },
            quantity: 2,
            releaseId: "release-static-001",
            variantId: ids.variant,
          }),
          headers: { "Idempotency-Key": "cart-line-add-00000001" },
          method: "POST",
        }),
        env,
      );
    const first = await mutation();
    const replay = await mutation();
    expect(first.status).toBe(200);
    expect(await replay.text()).toBe(await first.text());

    const resumed = await app.fetch(cartRequest("/cart", created.data.token), env);
    expect(await resumed.json()).toMatchObject({
      data: {
        currency: "USD",
        lines: [{ quantity: 2, unitPrice: { amount: 12_900, currency: "USD" } }],
        totals: { grandTotal: 25_800, subtotal: 25_800 },
      },
    });

    expect(
      (
        await app.fetch(
          cartRequest(`/cart/lines/${ids.variant}`, created.data.token, {
            body: JSON.stringify({ quantity: 3 }),
            headers: { "Idempotency-Key": "cart-line-update-000001" },
            method: "PATCH",
          }),
          env,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await app.fetch(
          cartRequest(`/cart/lines/${ids.variant}`, created.data.token, {
            headers: { "Idempotency-Key": "cart-line-delete-000001" },
            method: "DELETE",
          }),
          env,
        )
      ).status,
    ).toBe(200);
  });

  test("quotes current prices for an older client and cart without requiring confirmation", async () => {
    await seedDeployedRelease("stale-release");
    const app = createApp();
    const response = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-stale-0000001" },
        method: "POST",
      }),
      env,
    );
    const { data } = await response.json<{ data: { cart: { id: string }; token: string } }>();
    const added = await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({
          expectedUnitPrice: { amount: 11_900, currency: "USD" },
          quantity: 2,
          releaseId: "stale-release",
          variantId: ids.variant,
        }),
        headers: { "Idempotency-Key": "cart-stale-price-000001" },
        method: "POST",
      }),
      env,
    );
    expect(added.status).toBe(200);
    expect(await added.json()).toMatchObject({
      data: {
        adjustments: [],
        canCheckout: true,
        lines: [{ unitPrice: { amount: 12_900, currency: "USD" }, quantity: 2 }],
        totals: { grandTotal: 25_800, subtotal: 25_800 },
      },
    });
    const key = `price_changed:${ids.variant}:USD:12900`;
    await env.DB.batch([
      env.DB.prepare("UPDATE prices SET amount = 13900 WHERE variant_id = ?").bind(ids.variant),
      env.DB.prepare("UPDATE carts SET pricing_context_json = ? WHERE id = ?").bind(JSON.stringify({
        pendingAdjustments: [{
          code: "price_changed",
          key,
          message: "The price changed.",
          requiresAcknowledgement: true,
          currentUnitPrice: { amount: 12_900, currency: "USD" },
          variantId: ids.variant,
        }],
        priceSnapshots: { [ids.variant]: 12_900 },
        releaseId: "stale-release",
      }), data.cart.id),
    ]);
    const latest = {
      adjustments: [],
      canCheckout: true,
      lines: [{
        lineTotal: { amount: 27_800, currency: "USD" },
        unitPrice: { amount: 13_900, currency: "USD" },
      }],
      totals: { grandTotal: 27_800, subtotal: 27_800 },
    };
    const resumed = await app.fetch(cartRequest("/cart", data.token), env);
    expect(await resumed.json()).toMatchObject({ data: latest });

    const oldClientRetry = await app.fetch(cartRequest("/cart/adjustments/acknowledge", data.token, {
      body: JSON.stringify({ codes: [key] }),
      headers: { "Idempotency-Key": "cart-ack-legacy-client-01" },
      method: "POST",
    }), env);
    expect(oldClientRetry.status).toBe(200);
    expect(await oldClientRetry.json()).toMatchObject({ data: latest });

    await env.DB.prepare("UPDATE prices SET amount = 9900 WHERE variant_id = ?")
      .bind(ids.variant).run();
    const discounted = await app.fetch(cartRequest("/cart", data.token), env);
    expect(await discounted.json()).toMatchObject({
      data: {
        adjustments: [],
        canCheckout: true,
        lines: [{ unitPrice: { amount: 9_900 }, lineTotal: { amount: 19_800 } }],
        totals: { grandTotal: 19_800, subtotal: 19_800 },
      },
    });

    const wrongRelease = await app.fetch(cartRequest("/cart", data.token, {
      headers: { "X-Preview-Catalog-Release": "another-release" },
    }), env);
    expect(await wrongRelease.json()).toMatchObject({
      error: { code: "cart_release_conflict" },
    });
  });

  test("returns recoverable field errors and authoritative shipping quotes", async () => {
    const app = createApp();
    const created = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-shipping-0001" },
        method: "POST",
      }),
      env,
    );
    const { data } = await created.json<{ data: { token: string } }>();
    const invalid = await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({ quantity: 0, variantId: ids.variant }),
        headers: { "Idempotency-Key": "cart-invalid-quantity-01" },
        method: "POST",
      }),
      env,
    );
    expect(invalid.status).toBe(422);
    expect(await invalid.json()).toMatchObject({
      error: {
        code: "validation_failed",
        details: [expect.objectContaining({ path: ["quantity"] })],
      },
    });
    const wrongCurrency = await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({
          expectedUnitPrice: { amount: 12_900, currency: "EUR" },
          quantity: 1,
          variantId: ids.variant,
        }),
        headers: { "Idempotency-Key": "cart-invalid-currency-01" },
        method: "POST",
      }),
      env,
    );
    expect(wrongCurrency.status).toBe(422);
    expect(await wrongCurrency.json()).toMatchObject({
      error: { code: "currency_mismatch" },
    });
    const overflow = await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({ quantity: 21, variantId: ids.variant }),
        headers: { "Idempotency-Key": "cart-quantity-overflow-1" },
        method: "POST",
      }),
      env,
    );
    expect(overflow.status).toBe(422);
    expect(await overflow.json()).toMatchObject({
      error: {
        code: "validation_failed",
        details: [expect.objectContaining({ path: ["quantity"] })],
      },
    });

    await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({ quantity: 1, variantId: ids.variant }),
        headers: { "Idempotency-Key": "cart-shipping-line-0001" },
        method: "POST",
      }),
      env,
    );
    const estimate = () => app.fetch(
      cartRequest("/cart/shipping/estimate", data.token, {
        body: JSON.stringify({ countryCode: "US", city: "Austin", postalCode: "78701" }),
        method: "POST",
      }),
      env,
    );
    const storedDestination = () => env.DB.prepare(
      "SELECT shipping_address_json, shipping_country, shipping_method_id FROM carts LIMIT 1",
    ).first();
    const emptyDestination = await storedDestination();
    expect(await (await estimate()).json()).toMatchObject({
      data: { shippingMethods: [{ id: ids.flat }, { id: ids.weight }, { id: ids.free }] },
    });
    expect(await storedDestination()).toEqual(emptyDestination);
    const quote = await app.fetch(
      cartRequest("/cart/shipping", data.token, {
        body: JSON.stringify({
          shippingAddress: {
            city: "Portland",
            countryCode: "US",
            line1: "100 Market Street",
            name: "Example Shopper",
            postalCode: "97205",
            region: "OR",
          },
          shippingMethodId: ids.flat,
        }),
        headers: { "Idempotency-Key": "cart-shipping-quote-001" },
        method: "PUT",
      }),
      env,
    );
    expect(await quote.json()).toMatchObject({
      data: {
        selectedShippingMethodId: ids.flat,
        shippingMethods: [
          { amount: 700, id: ids.flat },
          { amount: 1_350, id: ids.weight },
          { amount: 0, id: ids.free },
        ],
        totals: { grandTotal: 13_600, shippingTotal: 700 },
      },
    });
    expect(
      await env.DB.prepare(
        `SELECT state, response_status
           FROM idempotency_claims
          WHERE scope = 'cart.shipping.quote' AND key = 'cart-shipping-quote-001'`,
      ).first(),
    ).toEqual({ response_status: 200, state: "completed" });
    expect(await env.DB.prepare("SELECT shipping_method_id FROM carts LIMIT 1").first()).toEqual({
      shipping_method_id: ids.flat,
    });
    const confirmedDestination = await storedDestination();
    expect(confirmedDestination?.shipping_method_id).toBe(ids.flat);
    expect((await estimate()).status).toBe(200);
    expect(await storedDestination()).toEqual(confirmedDestination);
    const unavailableMethod = await app.fetch(
      cartRequest("/cart/shipping", data.token, {
        body: JSON.stringify({
          shippingAddress: {
            city: "Portland",
            countryCode: "US",
            line1: "100 Market Street",
            name: "Example Shopper",
            postalCode: "97205",
          },
          shippingMethodId: "ship_01J00000000000000000000999",
        }),
        headers: { "Idempotency-Key": "cart-shipping-method-bad" },
        method: "PUT",
      }),
      env,
    );
    expect(unavailableMethod.status).toBe(422);
    expect(await env.DB.prepare("SELECT shipping_method_id FROM carts LIMIT 1").first()).toEqual({
      shipping_method_id: ids.flat,
    });

    const invalidAddress = await app.fetch(
      cartRequest("/cart/shipping", data.token, {
        body: JSON.stringify({
          shippingAddress: {
            city: "Portland",
            countryCode: "US",
            line1: "100 Market Street",
            name: "Example Shopper",
            postalCode: "!!",
          },
        }),
        headers: { "Idempotency-Key": "cart-shipping-address-bad" },
        method: "PUT",
      }),
      env,
    );
    expect(invalidAddress.status).toBe(422);
    expect(await invalidAddress.json()).toMatchObject({
      error: {
        code: "validation_failed",
        details: expect.arrayContaining([
          expect.objectContaining({ path: ["shippingAddress", "postalCode"] }),
        ]),
      },
    });

    const unsupported = await app.fetch(
      cartRequest("/cart/shipping", data.token, {
        body: JSON.stringify({
          shippingAddress: {
            city: "Paris",
            countryCode: "FR",
            line1: "1 Rue Exemple",
            name: "Example Shopper",
            postalCode: "75001",
          },
        }),
        headers: { "Idempotency-Key": "cart-shipping-unsupported" },
        method: "PUT",
      }),
      env,
    );
    expect(unsupported.status).toBe(422);
    expect(await unsupported.json()).toMatchObject({
      error: { code: "shipping_destination_unavailable" },
    });

    const emptied = await app.fetch(cartRequest(`/cart/lines/${ids.variant}`, data.token, {
      headers: { "Idempotency-Key": "cart-remove-last-shipping-line" },
      method: "DELETE",
    }), env);
    const emptyQuote = {
      adjustments: [],
      canCheckout: false,
      lines: [],
      selectedShippingMethodId: null,
      shippingMethods: [],
      totals: { grandTotal: 0, shippingTotal: 0, subtotal: 0, taxTotal: 0 },
    };
    expect(await emptied.json()).toMatchObject({ data: emptyQuote });
    const resumed = await app.fetch(cartRequest("/cart", data.token), env);
    expect(await resumed.json()).toMatchObject({ data: emptyQuote });
    expect(await storedDestination()).toEqual(confirmedDestination);
  });

  test("selects and persists the first eligible configured method for an optionless quote", async () => {
    await env.DB.prepare(
      `INSERT INTO settings (key, value_json, updated_at)
       VALUES ('launch_configuration', ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`,
    )
      .bind(
        JSON.stringify({
          defaultCurrency: "USD",
          legalApproved: true,
          orderNumberPrefix: "SHOP",
          oversellPolicy: "deny",
          paymentMode: "test",
          paymentProvider: "stripe",
          policies: {
            contact: "https://shop.example.test/contact",
            cookies: "https://shop.example.test/cookies",
            privacy: "https://shop.example.test/privacy",
            returns: "https://shop.example.test/returns",
            shipping: "https://shop.example.test/shipping",
            terms: "https://shop.example.test/terms",
          },
          privacyContactEmail: "privacy@example.test",
          providerConfigured: true,
          reservationTtlMinutes: 15,
          sellableCurrencies: ["USD"],
          shippingCountries: ["US"],
          shippingMethodIds: [ids.free, ids.weight, ids.flat],
          supportEmail: "support@example.test",
          taxMode: "zero",
          webhookConfigured: true,
        }),
        now,
      )
      .run();
    const app = createApp();
    const created = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-default-ship-1" },
        method: "POST",
      }),
      env,
    );
    const { data } = await created.json<{ data: { token: string } }>();
    await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({ quantity: 1, variantId: ids.variant }),
        headers: { "Idempotency-Key": "cart-default-ship-line-1" },
        method: "POST",
      }),
      env,
    );

    const response = await app.fetch(
      cartRequest("/cart/shipping", data.token, {
        body: JSON.stringify({
          shippingAddress: {
            city: "Portland",
            countryCode: "US",
            line1: "100 Market Street",
            name: "Example Shopper",
            postalCode: "97205",
          },
        }),
        headers: { "Idempotency-Key": "cart-default-ship-quote-1" },
        method: "PUT",
      }),
      env,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      data: {
        selectedShippingMethodId: ids.free,
        shippingMethods: [{ id: ids.free }, { id: ids.weight }, { id: ids.flat }],
        totals: { grandTotal: 12_900, shippingTotal: 0 },
      },
    });
    expect(await env.DB.prepare("SELECT shipping_method_id FROM carts LIMIT 1").first()).toEqual({
      shipping_method_id: ids.free,
    });
  });

  test("preserves cart expiry checks when quoting shipping in one D1 batch", async () => {
    const app = createApp();
    const created = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-expired-00001" },
        method: "POST",
      }),
      env,
    );
    const { data } = await created.json<{ data: { token: string } }>();
    await env.DB.prepare("UPDATE carts SET expires_at = ?").bind("2020-01-01T00:00:00.000Z").run();

    const quote = await app.fetch(
      cartRequest("/cart/shipping", data.token, {
        body: JSON.stringify({
          shippingAddress: {
            city: "Portland",
            countryCode: "US",
            line1: "100 Market Street",
            name: "Example Shopper",
            postalCode: "97205",
          },
        }),
        headers: { "Idempotency-Key": "cart-shipping-expired-001" },
        method: "PUT",
      }),
      env,
    );

    expect(quote.status).toBe(409);
    expect(await quote.json()).toMatchObject({ error: { code: "cart_expired" } });
    expect(await env.DB.prepare("SELECT status FROM carts LIMIT 1").first()).toEqual({
      status: "expired",
    });
  });

  test("accumulates quantity when adding the same variant repeatedly and enforces stock limits", async () => {
    const app = createApp();
    const created = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-accum-000001" },
        method: "POST",
      }),
      env,
    );
    const { data } = await created.json<{ data: { token: string } }>();

    const firstAdd = await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({ quantity: 2, variantId: ids.variant }),
        headers: { "Idempotency-Key": "cart-accum-add-00000001" },
        method: "POST",
      }),
      env,
    );
    expect(firstAdd.status).toBe(200);
    expect(await firstAdd.json()).toMatchObject({
      data: { lines: [{ quantity: 2, variantId: ids.variant }] },
    });

    const secondAdd = await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({ quantity: 3, variantId: ids.variant }),
        headers: { "Idempotency-Key": "cart-accum-add-00000002" },
        method: "POST",
      }),
      env,
    );
    expect(secondAdd.status).toBe(200);
    expect(await secondAdd.json()).toMatchObject({
      data: { lines: [{ quantity: 5, variantId: ids.variant }] },
    });

    const exceedStock = await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({ quantity: 6, variantId: ids.variant }),
        headers: { "Idempotency-Key": "cart-accum-add-00000003" },
        method: "POST",
      }),
      env,
    );
    expect(exceedStock.status).toBe(422);
  });

  test("blocks an existing quoted cart when the merchant disables its shipping country or currency", async () => {
    const app = createApp();
    const created = await app.fetch(
      cartRequest("/cart", undefined, {
        body: JSON.stringify({ currency: "USD" }),
        headers: { "Idempotency-Key": "cart-create-disabled-cfg1" },
        method: "POST",
      }),
      env,
    );
    const { data } = await created.json<{ data: { token: string } }>();

    await app.fetch(
      cartRequest("/cart/lines", data.token, {
        body: JSON.stringify({ quantity: 1, variantId: ids.variant }),
        headers: { "Idempotency-Key": "cart-line-disabled-cfg-01" },
        method: "POST",
      }),
      env,
    );
    const quoted = await app.fetch(
      cartRequest("/cart/shipping", data.token, {
        body: JSON.stringify({
          shippingAddress: {
            city: "Portland",
            countryCode: "US",
            line1: "100 Market Street",
            name: "Example Shopper",
            postalCode: "97205",
            region: "OR",
          },
          shippingMethodId: ids.flat,
        }),
        headers: { "Idempotency-Key": "cart-ship-disabled-cfg-01" },
        method: "PUT",
      }),
      env,
    );
    expect(quoted.status).toBe(200);

    const launchConfig = {
      defaultCurrency: "USD",
      legalApproved: true,
      orderNumberPrefix: "ORD",
      oversellPolicy: "deny",
      paymentMode: "test",
      paymentProvider: "stripe",
      policies: {
        contact: "https://shop.example.test/contact",
        cookies: "https://shop.example.test/cookies",
        privacy: "https://shop.example.test/privacy",
        returns: "https://shop.example.test/returns",
        shipping: "https://shop.example.test/shipping",
        terms: "https://shop.example.test/terms",
      },
      privacyContactEmail: "privacy@example.test",
      providerConfigured: true,
      reservationTtlMinutes: 30,
      sellableCurrencies: ["USD"],
      shippingCountries: ["CA"],
      shippingMethodIds: [ids.flat],
      supportEmail: "support@example.test",
      taxMode: "zero",
      webhookConfigured: true,
    };
    await env.DB.prepare(
      "INSERT OR REPLACE INTO settings (key, value_json, updated_at) VALUES ('launch_configuration', ?, ?)",
    )
      .bind(JSON.stringify(launchConfig), now)
      .run();

    const afterCountryDisabled = await app.fetch(cartRequest("/cart", data.token), env);
    expect(afterCountryDisabled.status).toBe(200);
    expect(await afterCountryDisabled.json()).toMatchObject({
      data: {
        adjustments: [expect.objectContaining({ code: "destination_changed", key: "destination_changed:country" })],
        canCheckout: false,
        selectedShippingMethodId: null,
        shippingMethods: [],
      },
    });

    await env.DB.prepare(
      "UPDATE settings SET value_json = ? WHERE key = 'launch_configuration'",
    )
      .bind(
        JSON.stringify({
          ...launchConfig,
          defaultCurrency: "CAD",
          sellableCurrencies: ["CAD"],
          shippingCountries: ["US"],
        }),
      )
      .run();

    const afterCurrencyDisabled = await app.fetch(cartRequest("/cart", data.token), env);
    expect(afterCurrencyDisabled.status).toBe(200);
    expect(await afterCurrencyDisabled.json()).toMatchObject({
      data: {
        adjustments: [expect.objectContaining({ code: "product_changed", key: "product_changed:currency" })],
        canCheckout: false,
      },
    });
  });
});
