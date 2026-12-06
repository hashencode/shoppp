import { mkdir, readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type Route } from "@playwright/test";

import { orderAccessToken, paidOrderAccess, shippingAddress } from "./support/guest-order";
import { expectFashionStoreProductComposition } from "./support/fashion-store-product-composition";

test.setTimeout(60_000);

test("Release-backed Page and Article preserve SSR output through hydration and safe links", async ({
  page,
}) => {
  const hydrationErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /hydration|mismatch/i.test(message.text())) {
      hydrationErrors.push(message.text());
    }
  });
  const response = await page.goto("/pages/released-story", { waitUntil: "networkidle" });
  expect(response?.status()).toBe(200);
  const released = page.locator("[data-fashion-store-released-content]");
  await expect(released.getByRole("heading", { level: 1, name: "Released story" })).toBeVisible();
  await expect(released.getByText("Server-rendered released Page content.")).toBeVisible();
  await expect(released.getByRole("link", { name: "Safe external reference" })).toHaveAttribute(
    "href",
    "https://example.com/released-story",
  );
  await expect(released.getByRole("link", { name: "Safe external reference" })).toHaveAttribute(
    "rel",
    "noopener noreferrer",
  );
  await expect(released.getByRole("link", { name: "Safe external reference" })).toHaveAttribute(
    "target",
    "_blank",
  );
  expect(hydrationErrors).toEqual([]);

  await page.goto("/magazine/released-notes", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1, name: "Released notes" })).toBeVisible();
  await expect(page.getByText("Server-rendered released Article content.")).toBeVisible();
  await expect(page.getByText("Article", { exact: true })).toBeVisible();
  expect(hydrationErrors).toEqual([]);
});

test("Release-backed Content remains meaningful in static no-JavaScript HTML", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    const response = await page.goto("/pages/released-story", { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);
    expect(await response!.text()).toContain("Server-rendered released Page content.");
    await expect(page.locator("[data-fashion-store-released-content]")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Released story" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Safe external reference" })).toHaveAttribute(
      "href",
      "https://example.com/released-story",
    );
  } finally {
    await context.close();
  }
});

test("exact-limit released Content survives build, SSR, and hydration without truncation", async ({
  browser,
  page,
}) => {
  const assertExactDocument = async (target: Page) => {
    const paragraphs = await target
      .locator("[data-fashion-store-released-content] .released-content__body > p")
      .allTextContents();
    expect(paragraphs).toHaveLength(13);
    const reconstructed = paragraphs.map((text, index) => ({
      id: `section.bytes${index}`,
      kind: "paragraph",
      text,
    }));
    expect(new TextEncoder().encode(JSON.stringify(reconstructed)).byteLength).toBe(64_000);
  };

  const hydrated = await page.goto("/pages/boundary-document", { waitUntil: "networkidle" });
  expect(hydrated?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Boundary document" })).toBeVisible();
  await assertExactDocument(page);

  const context = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await context.newPage();
  try {
    const response = await staticPage.goto("/pages/boundary-document", {
      waitUntil: "domcontentloaded",
    });
    expect(response?.status()).toBe(200);
    await assertExactDocument(staticPage);
  } finally {
    await context.close();
  }
});

test("exact text, section, link, and media ceilings survive SSR, no-JS, and hydration", async ({
  browser,
  page,
}) => {
  const assertTextBoundary = async (target: Page) => {
    const paragraph = target.locator(
      "[data-fashion-store-released-content] .released-content__body > p",
    );
    await expect(paragraph).toHaveCount(1);
    expect(await paragraph.textContent()).toBe("x".repeat(5_000));
  };
  const assertCardinalityBoundary = async (target: Page) => {
    const body = target.locator("[data-fashion-store-released-content] .released-content__body");
    await expect(body.locator(":scope > *")).toHaveCount(40);
    await expect(body.locator(":scope > p > a")).toHaveCount(20);
    await expect(body.locator(":scope > figure > img")).toHaveCount(20);
    await expect(body.locator(":scope > figure > img").first()).toHaveAttribute(
      "alt",
      "Boundary media 1",
    );
  };

  for (const [path, assertion] of [
    ["/pages/text-boundary", assertTextBoundary],
    ["/pages/cardinality-boundary", assertCardinalityBoundary],
  ] as const) {
    const hydrated = await page.goto(path, { waitUntil: "networkidle" });
    expect(hydrated?.status()).toBe(200);
    await assertion(page);
  }

  const context = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await context.newPage();
  try {
    for (const [path, assertion] of [
      ["/pages/text-boundary", assertTextBoundary],
      ["/pages/cardinality-boundary", assertCardinalityBoundary],
    ] as const) {
      const response = await staticPage.goto(path, { waitUntil: "domcontentloaded" });
      expect(response?.status()).toBe(200);
      await assertion(staticPage);
    }
  } finally {
    await context.close();
  }
});

const cartToken = "fashion_live_cart_token_12345678901234567890";
const shippingMethodId = "ship_01J00000000000000000000000";
const variantId = "var_01JFSHIRTGREENXL000000001";
const atlasVariantId = "var_01J00000000000000000000000";
const texturedVariantId = "var_01JFS8SHOP00000000000001";
const checkoutAttemptId = "chk_01J00000000000000000000000";
const liveProductCompositionIdentity = {
  catalogReleaseId: "fashion-store-live-2026-09-16-v2-shopper-release",
  productId: "prod_01JFASHIONLIVE0000000002",
  route: "/products/relaxed-corduroy-shirt",
  selectedVariantId: variantId,
} as const;

function cart(
  options: {
    address?: typeof shippingAddress | null;
    quantity?: number;
    selectedShippingMethodId?: string | null;
    unitAmount?: number;
    variantId?: string;
  } = {},
) {
  const quantity = options.quantity ?? 1;
  const lineVariantId = options.variantId ?? variantId;
  const atlas = lineVariantId === atlasVariantId;
  const textured = lineVariantId === texturedVariantId;
  const selectedShippingMethodId = options.selectedShippingMethodId ?? null;
  const shippingTotal = selectedShippingMethodId ? 1_200 : 0;
  const unitAmount = options.unitAmount ?? (atlas ? 12_900 : textured ? 18_900 : 6_500);
  const subtotal = quantity * unitAmount;
  return {
    adjustments: [],
    canCheckout: true,
    currency: "USD",
    expiresAt: "2026-08-12T01:00:00.000Z",
    id: "cart_01J00000000000000000000000",
    lines:
      quantity === 0
        ? []
        : [
            {
              availableQuantity: 20,
              lineTotal: { amount: subtotal, currency: "USD" },
              productName: atlas
                ? "Atlas Carry-on"
                : textured
                  ? "Textured sweater"
                  : "Relaxed corduroy shirt",
              quantity,
              unitPrice: { amount: unitAmount, currency: "USD" },
              variantId: lineVariantId,
              variantName: atlas ? "Standard" : textured ? "Blue / M" : "Green / XL",
            },
          ],
    selectedShippingMethodId,
    shippingAddress: options.address ?? null,
    shippingMethods: [
      {
        amount: 1_200,
        currency: "USD",
        estimatedDaysMax: 5,
        estimatedDaysMin: 3,
        id: shippingMethodId,
        name: "Tracked delivery",
      },
    ],
    totals: {
      discountTotal: 0,
      grandTotal: subtotal + shippingTotal,
      shippingTotal,
      subtotal,
      taxTotal: 0,
    },
  };
}

async function installLiveCommerce(page: Page, onRequest: (route: Route) => Promise<void>) {
  await page.addInitScript(({ token }) => localStorage.setItem("shoppp.guest-cart-token", token), {
    token: cartToken,
  });
  await page.route("**/api/**", onRequest);
}

async function expectLiveCanonicalShell(page: Page, home = false): Promise<void> {
  const header = page.locator("[data-fashion-store-header]");
  const footer = page.locator("footer.fashion-store-footer-canonical");
  const expectedSurface = home ? "transparent-overlay" : "solid";

  await expect(header).toHaveCount(1);
  await expect(header).toHaveClass(/\bfashion-store-header-canonical\b/);
  await expect(header).toHaveClass(
    new RegExp(`\\bfashion-store-header-surface-${expectedSurface}\\b`),
  );
  await expect(header).not.toHaveClass(/fashion-store-header-(?:home|layout-(?:fashion|decor))/);
  await expect(header.locator(".navbar")).not.toHaveClass(/\bcenter-logo\b/);
  const cartPadding = page.viewportSize()!.width <= 991 ? "10px" : "14px";
  await expect(header.locator(".header-cart > button")).toHaveCSS("padding-left", cartPadding);
  await expect(footer).toHaveCount(1);
  await expect(footer).not.toHaveClass(/fashion-store-footer-home/);
  await expect(footer.getByText("Quick contact", { exact: true })).toBeVisible();
  await expect(footer.getByRole("link", { name: "support@shoppp.example" })).toBeVisible();
  await expect(footer.getByRole("link", { name: /Instagram/ })).toBeVisible();
  await expect(footer.getByRole("link", { name: /Facebook/ })).toBeVisible();
  await expect(footer.getByRole("link", { name: "Footer privacy", exact: true })).toHaveAttribute(
    "href",
    "/policies/privacy",
  );
  await expect(footer.getByRole("link", { name: "Demo community" })).toHaveCount(0);
  await expect(footer.getByText("Become a member", { exact: true })).toHaveCount(0);
  await expect(footer.getByText("Newsletter sign-up is currently unavailable.")).toBeVisible();
  await expect(footer.locator("form")).toHaveCount(0);
  if (page.viewportSize()!.width <= 575) {
    const [quickContact, footerRow] = await Promise.all([
      footer.getByText("Quick contact", { exact: true }).locator("..").boundingBox(),
      footer.locator(".row.justify-content-center.fs-15").boundingBox(),
    ]);
    expect(quickContact).not.toBeNull();
    expect(footerRow).not.toBeNull();
    expect(quickContact!.width).toBeLessThanOrEqual(footerRow!.width * 0.6);
  }
  await expect(footer.getByRole("link", { name: "My account", exact: true })).toHaveAttribute(
    "href",
    "/account",
  );
  await expect(page.locator("body")).toHaveClass(home ? /fashion-store-home/ : /^$/);
}

test("direct contact details stay on Contact and in the footer while header social links remain available", async ({ page }) => {
  await page.setViewportSize({ width: 1599, height: 1000 });
  await page.goto("/contact", { waitUntil: "networkidle" });
  await expectLiveCanonicalShell(page);

  const header = page.locator("[data-fashion-store-header]");
  const contact = page.locator("[data-fashion-store-contact-live]");
  const instagramLink = header.locator('a[aria-label^="Instagram"]');
  const facebookLink = header.locator('a[aria-label^="Facebook"]');
  await expect(header.locator('a[href^="mailto:"], a[href^="tel:"]')).toHaveCount(0);
  for (const link of [instagramLink, facebookLink]) {
    expect(await link.locator("..").evaluate((element) => getComputedStyle(element).display)).toBe(
      "none",
    );
  }
  expect(
    await page.locator("body").evaluate((body) => body.scrollWidth - body.clientWidth),
  ).toBeLessThanOrEqual(1);
  await expect(contact.getByRole("link", { name: "support@shoppp.example" })).toBeVisible();
  await expect(page.locator('footer a[href="mailto:support@shoppp.example"]').first()).toBeVisible();
  await expect(contact.getByText("Shoppp Demo Studio", { exact: true })).toBeVisible();
  await expect(contact.locator("form")).toHaveCount(0);
  await expect(contact.locator(".fashion-contact-marker")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Demo community" })).toHaveCount(0);

  await page.setViewportSize({ width: 1600, height: 1000 });
  for (const link of [instagramLink, facebookLink]) {
    expect(
      await link.locator("..").evaluate((element) => getComputedStyle(element).display),
    ).not.toBe("none");
  }
  expect(
    await page.locator("body").evaluate((body) => body.scrollWidth - body.clientWidth),
  ).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 390, height: 844 });
  await expectLiveCanonicalShell(page);
  expect(
    await page.locator("body").evaluate((body) => body.scrollWidth - body.clientWidth),
  ).toBeLessThanOrEqual(1);
});

function liveProduct(productId: string, mediaOrigin?: string) {
  const atlas = productId.endsWith("0000000001");
  const textured = productId.endsWith("0000000003");
  const name = atlas ? "Atlas Carry-on" : textured ? "Textured sweater" : "Relaxed corduroy shirt";
  const slug = atlas
    ? "atlas-carry-on"
    : textured
      ? "textured-sweater-01"
      : "relaxed-corduroy-shirt";
  const ids = atlas
    ? [atlasVariantId]
    : textured
      ? [texturedVariantId]
      : ["var_01JFSHIRTGOLDS00000000001", "var_01JFSHIRTGOLDM00000000001", variantId];
  const optionValues = atlas
    ? [{ color: "Black" }]
    : textured
      ? [{ color: "Blue", size: "M" }]
      : [
          { color: "Gold", size: "M" },
          { color: "Gold", size: "XL" },
          { color: "Green", size: "XL" },
        ];
  return {
    description: `${name} live description`,
    id: productId,
    media: mediaOrigin
      ? [
          {
            alt: name,
            height: atlas ? 1_200 : 765,
            id: atlas ? "media_01J00000000000000000000001" : "media_01J00000000000000000000002",
            position: 0,
            src: new URL(
              atlas ? "/media/atlas-carry-on.svg" : "/media/relaxed-corduroy-shirt.jpg",
              mediaOrigin,
            ).href,
            width: atlas ? 1_200 : 600,
          },
        ]
      : [],
    name,
    optionDefinitions: atlas
      ? [
          {
            name: "color",
            presentation: "text",
            values: [{ label: "Black" }],
          },
        ]
      : textured
        ? [
            {
              name: "color",
              presentation: "color",
              values: [{ label: "Blue", swatch: "#5881bf" }],
            },
            { name: "size", presentation: "text", values: [{ label: "M" }] },
          ]
        : [
            {
              name: "color",
              presentation: "color",
              values: [
                { label: "Gold", swatch: "#d4af37" },
                { label: "Blue", swatch: "#5881bf" },
                { label: "Green", swatch: "#87a968" },
              ],
            },
            {
              name: "size",
              presentation: "text",
              values: [{ label: "S" }, { label: "M" }, { label: "L" }, { label: "XL" }],
            },
          ],
    options: atlas
      ? [{ name: "color", values: ["Black"] }]
      : textured
        ? [
            { name: "color", values: ["Blue"] },
            { name: "size", values: ["M"] },
          ]
        : [
            { name: "color", values: ["Gold", "Green"] },
            { name: "size", values: ["M", "XL"] },
          ],
    seo: { description: `${name} description`, title: name },
    slug,
    status: "published",
    variants: ids.map((id, index) => ({
      available: true,
      id,
      options: optionValues[index]!,
      price: { amount: atlas ? 12_900 : textured ? 18_900 : 6_500 + index * 100, currency: "USD" },
      sku: `${atlas ? "ATLAS" : textured ? "TEXTURED" : "SHIRT"}-${index + 1}`,
    })),
  };
}

async function installOrderAccessState(page: Page) {
  await page.addInitScript(
    ({ attemptId, token }) => {
      sessionStorage.setItem("shoppp.current-order-access", JSON.stringify({ attemptId, token }));
    },
    { attemptId: checkoutAttemptId, token: orderAccessToken },
  );
}

test("payment cancellation and duplicate return preserve the authoritative cart", async ({
  page,
}) => {
  let lookups = 0;
  await installOrderAccessState(page);
  await installLiveCommerce(page, async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    if (path === `/orders/${orderAccessToken}`) {
      lookups += 1;
      await route.fulfill({
        contentType: "application/json",
        json: { data: { status: "pending" } },
      });
      return;
    }
    await route.abort();
  });

  await page.goto("/checkout/complete?return=canceled", { waitUntil: "networkidle" });
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("Payment was not confirmed");
  await expect(heading).toBeFocused();
  await expect(page.getByRole("status")).toContainText("Your items are still in your bag.");
  await expect(page.getByRole("link", { name: "Return to bag" })).toHaveAttribute("href", "/cart");

  expect(lookups).toBe(1);
  await page.reload();
  await expect(heading).toHaveText("Payment return already received");
  await expect(heading).toBeFocused();
  await expect(page.getByRole("status")).toContainText("Payment confirmation is pending");
  expect(lookups).toBe(2);
});

test("payment return retries a failed lookup and refreshes the cart only after confirmation", async ({
  page,
}) => {
  let orderRequests = 0;
  let cartRefreshes = 0;
  await installOrderAccessState(page);
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    if (path === `/orders/${orderAccessToken}`) {
      orderRequests += 1;
      if (orderRequests === 1) {
        await route.abort("failed");
      } else {
        await route.fulfill({ contentType: "application/json", json: { data: paidOrderAccess() } });
      }
      return;
    }
    if (path === "/cart" && request.method() === "GET") {
      cartRefreshes += 1;
      await route.fulfill({
        contentType: "application/json",
        json: { data: cart({ quantity: 0 }) },
      });
      return;
    }
    await route.abort();
  });

  await page.goto("/checkout/complete", { waitUntil: "networkidle" });
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("Payment status could not be checked");
  await expect(heading).toBeFocused();
  expect(cartRefreshes).toBe(1);

  await page.getByRole("button", { name: "Retry status check" }).click();
  await expect(heading).toHaveText("Payment confirmed");
  await expect(heading).toBeFocused();
  await expect(page.getByRole("link", { name: "View order" })).toHaveAttribute(
    "href",
    `/orders/${orderAccessToken}`,
  );
  expect(cartRefreshes).toBe(2);
});

test("live Cart and Checkout remain content-complete and transaction-read-only without JavaScript", async ({
  browser,
}, testInfo) => {
  const baseURL = String(testInfo.project.use.baseURL);
  const noJsContext = await browser.newContext({ javaScriptEnabled: false });
  try {
    const noJsPage = await noJsContext.newPage();
    await noJsPage.goto(new URL("/cart", baseURL).href);
    const cartPage = noJsPage.locator("[data-fashion-store-cart]");
    await expect(cartPage.getByRole("heading", { name: "Shopping cart" })).toBeVisible();
    await expect(noJsPage.getByRole("region", { name: "JavaScript limitations" })).toContainText(
      "Shopping actions require JavaScript.",
    );
    const cartButtons = cartPage.getByRole("button");
    expect(await cartButtons.count()).toBeGreaterThan(0);
    for (const button of await cartButtons.all()) await expect(button).toBeDisabled();

    await noJsPage.goto(new URL("/checkout", baseURL).href);
    const checkoutPage = noJsPage.locator("[data-fashion-store-checkout]");
    await expect(checkoutPage.getByText("Billing details")).toBeVisible();
    await expect(noJsPage.getByRole("region", { name: "JavaScript limitations" })).toContainText(
      "Shopping actions require JavaScript.",
    );
    await expect(checkoutPage.getByRole("button", { name: "Continue to secure payment" })).toBeDisabled();
    await expect(checkoutPage.getByRole("link", { name: "Return to bag" })).toHaveAttribute(
      "href",
      "/cart",
    );
  } finally {
    await noJsContext.close();
  }
});

test("live non-Home and platform routes share Experience presentation around authoritative facts", async ({
  page,
}) => {
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    const productMatch = path.match(/^\/catalog\/products\/by-id\/([^/]+)\/live$/);
    if (productMatch && request.method() === "GET") {
      await route.fulfill({
        contentType: "application/json",
        json: { data: liveProduct(decodeURIComponent(productMatch[1]!)) },
      });
      return;
    }
    if (path === `/orders/${orderAccessToken}` && request.method() === "GET") {
      await route.fulfill({ contentType: "application/json", json: { data: paidOrderAccess() } });
      return;
    }
    await route.abort();
  });

  await page.goto("/products/atlas-carry-on", { waitUntil: "networkidle" });
  await expectLiveCanonicalShell(page);
  await expect(page.locator(".header-top-bar")).toHaveCount(0);
  await expect(page.locator("[data-fashion-store-header]")).not.toContainText(
    "Live Experience announcement",
  );
  await expect(page.locator("[data-fashion-store-header]")).not.toContainText(
    "support@shoppp.example",
  );
  await expect(page.locator("[data-fashion-store-header]")).not.toContainText(
    "Live Experience header support",
  );
  await expect(page.locator("footer")).toContainText("support@shoppp.example");
  await expect(page.locator("footer")).not.toContainText("Live Experience footer support");

  await page.goto(`/orders/${orderAccessToken}`, { waitUntil: "networkidle" });
  await expectLiveCanonicalShell(page);
  await expect(page.locator("[data-order-presentation-help]")).toContainText(
    "Live Experience order help",
  );
  await expect(page.locator("[data-order-presentation-policy-link]")).toHaveAttribute(
    "href",
    "/policies/privacy",
  );
  await expect(page.getByText("Order SHOPPP-ABC123", { exact: true })).toBeVisible();
  await expect(page.getByText("ada@example.test", { exact: true })).toBeVisible();

  await page.goto("/policies/privacy", { waitUntil: "networkidle" });
  await expectLiveCanonicalShell(page);
  await expect(page.locator("[data-policy-presentation]")).toContainText(
    "Live Experience policy help",
  );
  await expect(page.locator("[data-policy-presentation-document-link]")).toHaveAttribute(
    "href",
    "/policies/shipping",
  );
  await expect(page.locator("[data-policy-presentation-related-link]")).toHaveAttribute(
    "href",
    "/policies/returns",
  );
  await expect(page.getByText(/We process contact, delivery, order/)).toBeVisible();
});

test("a mobile collection filters a single sellable variant and recovers when inventory is unavailable", async ({ page, browser, baseURL }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  let requests = 0;
  const path = "/collections/travel-essentials";
  const cards = page.locator("[data-fashion-store-product-card]");
  await page.route("**/catalog/products/availability", async (route) => {
    const { productIds, currency } = route.request().postDataJSON();
    expect(currency).toBe("USD");
    expect(productIds).toHaveLength(5);
    requests++;
    if (requests === 1) return route.fulfill({ status: 503, json: { error: {} } });
    return route.fulfill({ json: { data: { variants: [
      { productId: productIds[0], variantId: "a", amount: 5000, options: { color: "Blue", size: "XL" } },
      { productId: productIds[0], variantId: "b", amount: 6000, options: { color: "Red", size: "M" } },
      { productId: productIds[1], variantId: "c", amount: 2000, options: { color: "Blue", size: "M" } },
    ] } } });
  });
  await page.goto(path, { waitUntil: "networkidle" });
  await expect(cards).toHaveCount(5);
  expect(requests).toBe(0);
  const filters = page.getByRole("button", { name: /^Filters/ });
  const dialog = page.getByRole("dialog", { name: "Filters" });
  const close = dialog.getByRole("button", { name: "Close filters" });
  const color = dialog.getByRole("button", { name: "Blue", exact: true });
  const size = dialog.getByRole("button", { name: "M", exact: true });
  const sort = page.getByRole("combobox", { name: "Sort by", exact: true });
  const resultCount = page.locator(".catalog-result-count");
  await expect(resultCount).toHaveText("5 products");
  await expect(dialog).toBeHidden();
  await expect(sort).toBeVisible();
  await filters.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await expect(close).toBeFocused();
  await expect(dialog.getByRole("button", { name: "Clear filters" })).toBeDisabled();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("group", { name: "Color" }).getByRole("button").first()).toBeFocused();
  await expect(color.locator(".catalog-swatch-dot")).toHaveCount(1);
  await color.click();
  await expect(dialog.getByRole("button", { name: "Clear filters" })).toBeEnabled();
  await expect(dialog.getByText("Couldn’t check availability.")).toBeVisible();
  await expect(cards).toHaveCount(5);
  await expect(resultCount).toHaveText("5 products");
  await expect(dialog.getByRole("button", { name: "View products", exact: true })).toBeDisabled();
  const retry = dialog.getByRole("button", { name: "Try again" });
  await dialog.getByRole("group", { name: "Size" }).getByRole("button").last().focus();
  await page.keyboard.press("Tab");
  await expect(retry).toBeFocused();
  await expect(retry).toHaveCSS("outline-width", "2px");
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("button", { name: "View 2 products" })).toBeEnabled();
  await size.click();
  await expect(cards).toHaveCount(5);
  await dialog.getByRole("button", { name: "View 1 product", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(filters).toBeFocused();
  await expect(cards).toHaveCount(1);
  await expect(resultCount).toHaveText("1 product");
  await expect(cards.first()).toContainText("Textured sweater");
  await expect(filters).toHaveAccessibleName("Filters (2)");
  await sort.selectOption("price-asc");
  await filters.click();
  await dialog.getByRole("button", { name: "S", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "View 0 products" })).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(filters).toBeFocused();
  await expect(cards).toHaveCount(1);
  await expect(sort).toHaveValue("price-asc");
  const removeSize = page.getByRole("button", { name: "Remove size filter: M" });
  await removeSize.focus();
  await page.keyboard.press("Enter");
  await expect(filters).toBeFocused();
  await expect(resultCount).toHaveText("2 products");
  await expect(cards.first()).toContainText("$20.00");
  await filters.click();
  await expect(color).toHaveAttribute("aria-pressed", "true");
  await expect(size).toHaveAttribute("aria-pressed", "false");
  await dialog.getByRole("button", { name: "S", exact: true }).click();
  await dialog.getByRole("button", { name: "View 0 products" }).click();
  await expect(page.getByText("No products match your selection.")).toBeVisible();
  await expect(resultCount).toHaveText("0 products");
  await filters.click();
  await dialog.getByRole("button", { name: "Clear filters" }).click();
  await expect(resultCount).toHaveText("0 products");
  await dialog.getByRole("button", { name: "View 5 products" }).click();
  await expect(filters).toHaveAccessibleName("Filters");
  await expect(resultCount).toHaveText("5 products");
  await expect(sort).toHaveValue("price-asc");
  expect(requests).toBe(2);

  const staticContext = await browser.newContext({ javaScriptEnabled: false, baseURL });
  try {
    const staticPage = await staticContext.newPage();
    await staticPage.goto(path, { waitUntil: "domcontentloaded" });
    await expect(staticPage.locator("[data-fashion-store-product-card]")).toHaveCount(5);
    await expect(staticPage.getByRole("link", { name: "Textured sweater", exact: true })).toHaveAttribute(
      "href", "/products/textured-sweater-01",
    );
    await expect(staticPage.getByRole("button", { name: "Filters", exact: true })).toHaveCount(0);
  } finally {
    await staticContext.close();
  }
});

test("live Collection landing, collection detail, and Shop share the accepted catalog presentation", async ({
  page,
}) => {
  await page.goto("/collections", { waitUntil: "networkidle" });
  const landing = page.locator("[data-fashion-store-collection]");
  await expect(landing).toBeVisible();
  await expect(landing.locator("[data-fashion-store-catalog-grid]")).toHaveCount(0);
  const collectionLink = landing.getByRole("link", { name: "Travel essentials" }).first();
  await expect(collectionLink).toHaveAttribute("href", "/collections/travel-essentials");

  await collectionLink.click();
  const collectionGrid = page.locator("[data-fashion-store-catalog-grid]");
  await expect(page).toHaveURL(/\/collections\/travel-essentials$/);
  await expect(collectionGrid).toHaveAttribute("data-layout", "none");
  await expect(collectionGrid.getByRole("heading", { level: 1 })).toHaveText("Travel essentials");
  await expect(collectionGrid.locator("[data-fashion-store-product-card]")).toHaveCount(5);
  await expect(collectionGrid.locator(".shop-sidebar, .pagination")).toHaveCount(0);

  await page.goto("/shop", { waitUntil: "networkidle" });
  const shop = page.locator("[data-fashion-store-catalog-grid]");
  await expect(shop).toHaveAttribute("data-layout", "left");
  await expect(shop.getByRole("heading", { level: 1 })).toHaveText("Shop");
  await expect(shop.locator("[data-fashion-store-product-card]")).toHaveCount(5);
  await expect(shop.locator(".shop-sidebar, .pagination")).toHaveCount(0);
  const gridUsesFullRow = await shop.locator(".shop-wrapper").evaluate((grid) => {
    const column = grid.parentElement!;
    return Math.abs(column.clientWidth - column.parentElement!.clientWidth) <= 1;
  });
  expect(gridUsesFullRow).toBe(true);

  await page.goBack();
  await expect(page).toHaveURL(/\/collections\/travel-essentials$/);
  await expect(page.locator("[data-fashion-store-catalog-grid]")).toHaveAttribute(
    "data-layout",
    "none",
  );
});

test("live browse-to-order journey converges on an authoritative paid return", async ({
  page,
}, testInfo) => {
  let currentCart = cart({ quantity: 0 });
  let checkoutInput: Record<string, unknown> | undefined;
  let checkoutSessions = 0;
  let cartRefreshesAfterCheckout = 0;
  let checkoutCreated = false;
  const returnUrl = new URL("/checkout/complete", String(testInfo.project.use.baseURL)).href;
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    const productMatch = path.match(/^\/catalog\/products\/by-id\/([^/]+)\/live$/);
    if (productMatch && request.method() === "GET") {
      await route.fulfill({
        contentType: "application/json",
        json: { data: liveProduct(decodeURIComponent(productMatch[1]!)) },
      });
      return;
    }
    if (path === "/cart" && request.method() === "GET") {
      if (checkoutCreated) cartRefreshesAfterCheckout += 1;
      await route.fulfill({ contentType: "application/json", json: { data: currentCart } });
      return;
    }
    if (path === "/cart/lines" && request.method() === "POST") {
      currentCart = cart();
      await route.fulfill({ contentType: "application/json", json: { data: currentCart } });
      return;
    }
    if (path === "/platform/config") {
      await route.fulfill({
        contentType: "application/json",
        json: { data: { turnstile: { required: false, siteKey: null } } },
      });
      return;
    }
    if (path === "/cart/shipping" && request.method() === "PUT") {
      currentCart = cart({
        address: shippingAddress,
        selectedShippingMethodId: shippingMethodId,
      });
      await route.fulfill({ contentType: "application/json", json: { data: currentCart } });
      return;
    }
    if (path === "/checkout/sessions" && request.method() === "POST") {
      checkoutSessions += 1;
      checkoutInput = request.postDataJSON() as Record<string, unknown>;
      checkoutCreated = true;
      currentCart = cart({ quantity: 0 });
      await route.fulfill({
        contentType: "application/json",
        json: {
          data: {
            attemptId: checkoutAttemptId,
            checkoutUrl: returnUrl,
            expiresAt: "2026-08-14T12:00:00.000Z",
            orderAccessToken,
            status: "payment_pending",
          },
        },
        status: 201,
      });
      return;
    }
    if (path === `/orders/${orderAccessToken}` && request.method() === "GET") {
      await route.fulfill({ contentType: "application/json", json: { data: paidOrderAccess() } });
      return;
    }
    await route.abort();
  });

  await page.goto("/", { waitUntil: "networkidle" });
  await expectLiveCanonicalShell(page, true);
  await page
    .locator("[data-fashion-store-product-card]")
    .filter({ hasText: "Relaxed corduroy shirt" })
    .first()
    .getByRole("link", { name: "Relaxed corduroy shirt", exact: true })
    .click();
  await expect(page).toHaveURL(/\/products\/relaxed-corduroy-shirt$/);

  const product = page.locator("[data-fashion-store-product]");
  await product.getByRole("radio", { name: "Green" }).check();
  await product.getByRole("radio", { name: "XL" }).check();
  await product.locator("button.btn-cart").click();
  await expect(product.locator("[data-live-product-status]")).toContainText(
    "was added to your cart",
  );
  const headerCart = page.locator(".header-cart");
  await headerCart.hover();
  await headerCart.locator('a[href="/cart"]').click();

  await page.locator("[data-fashion-store-cart][data-runtime-status='ready']").waitFor();
  await page.getByRole("link", { name: "Proceed to checkout" }).click();
  await page.locator("[data-fashion-store-checkout][data-runtime-status='ready']").waitFor();
  await page.getByLabel("First name *").fill("Ada");
  await page.getByLabel("Last name *").fill("Buyer");
  await page.getByLabel("Street address *").fill(shippingAddress.line1);
  await page.getByLabel("Town / City *").fill(shippingAddress.city);
  await page.getByLabel("Country *", { exact: true }).selectOption("US");
  await page.getByLabel("State *").fill(shippingAddress.region);
  await page.getByLabel("ZIP *").fill(shippingAddress.postalCode);
  await page.getByLabel("Phone (optional)").fill("");
  await page.getByLabel("Email address *").fill("ada@example.test");
  await expect(page.getByRole("radio", { name: "Tracked delivery" })).toBeChecked();
  const terms = page.locator("#fashion-checkout-terms");
  const submit = page.getByRole("button", { name: "Continue to secure payment" });
  await expect(submit).toBeEnabled();
  await page.getByRole("link", { name: "privacy policy." }).focus();
  await page.keyboard.press("Tab");
  await expect(terms).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "terms and conditions." })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(submit).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(terms).toBeFocused();
  expect(checkoutSessions).toBe(0);
  await page.keyboard.press("Space");
  await expect(terms).toBeChecked();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(submit).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/checkout\/complete$/);
  const returnHeading = page.getByRole("heading", { level: 1 });
  await expect(returnHeading).toHaveText("Payment confirmed");
  await expect(returnHeading).toBeFocused();
  await expect(page.getByRole("status")).toContainText("SHOPPP-ABC123");
  expect(checkoutInput).toMatchObject({
    acceptTerms: true,
    cartId: "cart_01J00000000000000000000000",
    currency: "USD",
    email: "ada@example.test",
    shippingMethodId,
    shippingAddress: { phone: "" },
  });
  expect(cartRefreshesAfterCheckout).toBe(1);
  expect(checkoutSessions).toBe(1);
});

test("live Product requires a valid grouped option combination and stays truthful without JavaScript", async ({
  browser,
  page,
}) => {
  let submitted: Record<string, unknown> | undefined;
  let addRequests = 0;
  let finishCartRequest!: () => void;
  const cartResponse = new Promise<void>((resolve) => { finishCartRequest = resolve; });
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    const productMatch = path.match(/^\/catalog\/products\/by-id\/([^/]+)\/live$/);
    if (productMatch && request.method() === "GET") {
      await route.fulfill({
        contentType: "application/json",
        json: { data: liveProduct(decodeURIComponent(productMatch[1]!)) },
      });
      return;
    }
    if (path === "/cart" && request.method() === "GET") {
      await route.fulfill({
        contentType: "application/json",
        json: { data: cart({ quantity: 0 }) },
      });
      return;
    }
    if (path === "/cart/lines" && request.method() === "POST") {
      addRequests += 1;
      submitted = request.postDataJSON() as Record<string, unknown>;
      await cartResponse;
      await route.fulfill({
        contentType: "application/json",
        json: { data: cart({ quantity: Number(submitted.quantity), variantId: String(submitted.variantId) }) },
      });
      return;
    }
    await route.abort();
  });

  await page.goto("/products/relaxed-corduroy-shirt", { waitUntil: "networkidle" });
  const product = page.locator("[data-fashion-store-product]");
  await expect(product.getByRole("group", { name: "Color" })).toBeVisible();
  await expect(product.getByRole("group", { name: "Size" })).toBeVisible();
  await expect(product.getByRole("radio", { name: "Green" })).toBeChecked();
  await expect(product.getByRole("radio", { name: "XL" })).toBeChecked();
  const purchaseStatus = product.locator("[data-live-product-status]");
  await expect(purchaseStatus).toContainText("The price has changed.");
  await product.getByRole("radio", { name: "Gold" }).check();
  await product.getByRole("radio", { name: "S" }).check();
  await expect(purchaseStatus).toHaveText("");
  await product.getByRole("radio", { name: "Green" }).check();
  await expect(product.getByRole("radio", { name: "M" })).toBeDisabled();
  await product.getByRole("radio", { name: "XL" }).check();
  await expect(product.locator("[data-live-product-price]")).toContainText("$67.00");
  await expect(purchaseStatus).toContainText("The price has changed.");
  await product.getByLabel("Quantity", { exact: true }).fill("3.8");
  await product.getByLabel("Quantity", { exact: true }).press("Tab");
  await expect(product.getByLabel("Quantity", { exact: true })).toHaveValue("3");
  expect(addRequests).toBe(0);
  const originalViewport = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 568 });
  const addButton = product.locator("button.btn-cart");
  await addButton.focus();
  await addButton.evaluate((button) => {
    window.scrollBy(0, button.getBoundingClientRect().bottom - innerHeight + 7);
  });
  try {
    await page.keyboard.press("Enter");
    await expect.poll(() => addRequests).toBe(1);
    await expect(addButton).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Space");
  } finally {
    finishCartRequest();
  }
  await expect(addButton).toHaveText("Added · Add another");
  await expect(addButton).toBeFocused();
  await expect(addButton).toBeInViewport({ ratio: 1 });
  await page.setViewportSize(originalViewport);
  await expect(product.locator("[data-live-product-status]")).toContainText(
    "was added to your cart",
  );
  expect(submitted).toMatchObject({ quantity: 3, variantId });
  expect(addRequests).toBe(1);

  await addButton.click();
  await expect.poll(() => addRequests).toBe(2);
  await expect(addButton).toHaveText("Added · Add another");

  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  await product
    .locator("[data-fashion-store-product-card]")
    .filter({ hasText: "Textured sweater" })
    .getByRole("link", { name: "Textured sweater", exact: true })
    .click();
  await expect(page).toHaveURL(/\/products\/textured-sweater-01$/);
  await expect(page.locator(".product-info h1")).toHaveText("Textured sweater");
  const sweaterOptions = product.locator(".fashion-product-options");
  const blue = sweaterOptions.getByRole("group", { name: "Color" }).getByRole("radio", { name: "Blue" });
  const medium = sweaterOptions.getByRole("group", { name: "Size" }).getByRole("radio", { name: "M" });
  await expect(blue).toBeChecked();
  await expect(blue).toBeEnabled();
  await expect(medium).toBeChecked();
  await expect(medium).toBeEnabled();
  const thumbnail = product.getByRole("button", { name: "View product image 1" });
  await expect(thumbnail).toHaveAttribute("aria-current", "true");
  await thumbnail.click();
  await expect(product.locator("[data-gallery-index]")).toHaveAttribute("data-gallery-index", "0");
  await expect(page.locator("[data-live-product-price]")).toContainText("$189.00");
  await expect(page.getByLabel("Quantity", { exact: true })).toHaveValue("1");
  await expect(page.locator("[data-fashion-store-product]")).toHaveAttribute(
    "data-cart-add-count",
    "0",
  );
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
  await addButton.click();
  await expect(addButton).toHaveText("Added · Add another");
  expect(submitted).toMatchObject({ quantity: 1, variantId: texturedVariantId });
  expect(addRequests).toBe(3);

  await page.goBack();
  await expect(page).toHaveURL(/\/products\/relaxed-corduroy-shirt$/);
  await expect(page.locator(".product-info h1")).toHaveText("Relaxed corduroy shirt");
  await expect(page.getByRole("group", { name: "Color" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Size" })).toBeVisible();
  await expect(page.getByLabel("Quantity", { exact: true })).toHaveValue("1");

  const accessibility = await new AxeBuilder({ page })
    .include("[data-fashion-store-product]")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    accessibility.violations.filter(({ impact }) => impact === "critical" || impact === "serious"),
    JSON.stringify(accessibility.violations, null, 2),
  ).toEqual([]);

  const noJsContext = await browser.newContext({ javaScriptEnabled: false });
  try {
    const noJsPage = await noJsContext.newPage();
    await noJsPage.goto(new URL("/products/relaxed-corduroy-shirt", page.url()).href);
    const noJsProduct = noJsPage.locator("[data-fashion-store-product]");
    await expect(noJsProduct.getByText("Shopping actions require JavaScript.")).toBeVisible();
    await expect(noJsProduct.locator("button.btn-cart")).toBeDisabled();
    await expect(
      noJsProduct.getByRole("link", { name: "Return to the storefront" }),
    ).toHaveAttribute("href", "/");
  } finally {
    await noJsContext.close();
  }
});

test("live Product keeps the title, price, and gallery on the first screen across breakpoints", async ({
  page,
}) => {
  const requestedProductIds: string[] = [];
  let submitted: Record<string, unknown> | undefined;
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    const productMatch = path.match(/^\/catalog\/products\/by-id\/([^/]+)\/live$/);
    if (productMatch && request.method() === "GET") {
      const productId = decodeURIComponent(productMatch[1]!);
      requestedProductIds.push(productId);
      await route.fulfill({
        contentType: "application/json",
        json: { data: liveProduct(productId, new URL(request.url()).origin) },
      });
      return;
    }
    if (path === "/cart" && request.method() === "GET") {
      await route.fulfill({
        contentType: "application/json",
        json: { data: cart({ quantity: 0 }) },
      });
      return;
    }
    if (path === "/cart/lines" && request.method() === "POST") {
      submitted = request.postDataJSON() as Record<string, unknown>;
      await route.fulfill({ contentType: "application/json", json: { data: cart() } });
      return;
    }
    await route.abort();
  });

  const buildInput = JSON.parse(
    await readFile(
      new URL(
        "../fixtures/experience/.generated/fashion-store-live-e2e-input.json",
        import.meta.url,
      ),
      "utf8",
    ),
  ) as {
    catalogRelease: {
      products: Array<{ id: string; slug: string; variants: Array<{ id: string }> }>;
      releaseId: string;
    };
  };
  const retainedProduct = buildInput.catalogRelease.products.find(
    ({ slug }) => slug === liveProductCompositionIdentity.route.split("/").at(-1),
  );
  expect(buildInput.catalogRelease.releaseId).toBe(liveProductCompositionIdentity.catalogReleaseId);
  expect(retainedProduct).toMatchObject({
    id: liveProductCompositionIdentity.productId,
    slug: "relaxed-corduroy-shirt",
  });
  expect(retainedProduct?.variants.map(({ id }) => id)).toContain(
    liveProductCompositionIdentity.selectedVariantId,
  );

  const runDate = new Date().toISOString().slice(0, 10);
  const captureDirectory = fileURLToPath(
    new URL(`../../../.artifacts/screenshots/${runDate}-fashion-store-product-layout/`, import.meta.url),
  );
  await mkdir(captureDirectory, { recursive: true });

  for (const [viewport, width, height] of [
    ["desktop", 1_440, 1_000],
    ["desktop", 992, 844],
    ["tablet", 991, 844],
    ["tablet", 768, 844],
    ["released-mobile", 767, 844],
    ["released-mobile", 390, 844],
  ] as const) {
    await test.step(`Product layout at ${width}px`, async () => {
      await page.setViewportSize({ width, height });
      await page.goto(liveProductCompositionIdentity.route, { waitUntil: "networkidle" });
      await expectFashionStoreProductComposition(page, {
        assurance: "canonical-partial",
        expectedSwatches: ["#d4af37", "#5881bf", "#87a968"],
        name: "Relaxed corduroy shirt",
        relatedProductCount: 4,
        secondaryActionCount: 0,
        viewport,
      });
      const product = page.locator("[data-fashion-store-product]");
      const heading = product.getByRole("heading", { name: "Relaxed corduroy shirt", level: 1 });
      const price = product.locator("[data-live-product-price]");
      const breadcrumb = product.getByRole("navigation", { name: "Breadcrumb" });
      await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText("Relaxed corduroy shirt");
      await expect(product.getByRole("link", { name: "Purchase options" })).toHaveCount(0);
      await expect(breadcrumb.locator("ul")).toHaveCSS("white-space", "nowrap");
      await expect(breadcrumb.locator('[aria-current="page"]')).toHaveCSS("overflow", "hidden");
      const mainImage = product
        .getByRole("button", { name: "Open product image preview" })
        .locator("img");
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect(price).toBeInViewport({ ratio: 1 });
      await expect(price).toContainText(/\$\d+\.\d{2}/);
      await expect(mainImage).toBeInViewport({ ratio: 0.5 });
      await expect
        .poll(() => mainImage.evaluate((image: HTMLImageElement) => image.naturalWidth))
        .toBeGreaterThan(0);
      await expect(product.getByRole("group", { name: "Color" })).toBeVisible();
      await expect(product.getByRole("group", { name: "Size" })).toBeVisible();
      await expect(product.locator("button.wishlist")).toHaveCount(0);
      if (width === 1_440 || width === 390) {
        await page.screenshot({
          path: `${captureDirectory}/live-revalidated-product-${width}.png`,
          fullPage: true,
        });
      }
    });
  }

  const imagePreview = page.getByRole("button", { name: "Open product image preview" });
  await imagePreview.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(dialog).toContainText(/2 of /);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.locator("[data-gallery-index]")).toHaveAttribute("data-gallery-index", "1");
  await expect(imagePreview).toBeFocused();

  expect(new Set(requestedProductIds)).toEqual(new Set([liveProductCompositionIdentity.productId]));
  await page.getByRole("radio", { name: "Green" }).check();
  await page.getByRole("radio", { name: "XL" }).check();
  await expect(page.locator("[data-live-product-price]")).toContainText("$67.00");
  await page.locator("[data-fashion-store-product] button.btn-cart").click();
  await expect(page.locator("[data-live-product-status]")).toContainText("was added to your cart");
  expect(submitted).toMatchObject({
    releaseId: buildInput.catalogRelease.releaseId,
    variantId: liveProductCompositionIdentity.selectedVariantId,
  });
});

test("live Product enables retry after initial Commerce revalidation fails", async ({ page }) => {
  let productUnavailable = true;
  let cartPosts = 0;
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    const productMatch = path.match(/^\/catalog\/products\/by-id\/([^/]+)\/live$/);
    if (productMatch && request.method() === "GET") {
      if (productUnavailable) await route.abort("failed");
      else {
        await route.fulfill({
          contentType: "application/json",
          json: { data: liveProduct(decodeURIComponent(productMatch[1]!)) },
        });
      }
      return;
    }
    if (path === "/cart" && request.method() === "GET") {
      await route.fulfill({
        contentType: "application/json",
        json: { data: cart({ quantity: 0 }) },
      });
      return;
    }
    if (path === "/cart/lines" && request.method() === "POST") {
      cartPosts += 1;
      await route.fulfill({ contentType: "application/json", json: { data: cart() } });
      return;
    }
    await route.abort();
  });

  await page.goto("/products/relaxed-corduroy-shirt", { waitUntil: "networkidle" });
  const product = page.locator("[data-fashion-store-product]");
  const retry = product.locator(".product-info .btn-cart");
  await expect(retry).toHaveAccessibleName("Add to cart");
  await expect(retry).toBeEnabled();
  productUnavailable = false;
  await retry.click();
  await expect(product.locator("[data-live-product-status]")).toContainText(
    "was added to your cart",
  );
  expect(cartPosts).toBe(1);
});

test("the phone campaign gallery fits its content as viewport height changes", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const gallery = page.locator("#fashion-store-decor-hero");
  await expect(gallery).toHaveAttribute("data-runtime-status", "operational");
  await page.evaluate(() => document.fonts.ready);
  const first = gallery.locator('[data-hero-slide="1"]');
  const next = first.locator('[data-hero-layer="next"]');
  const image = first.locator('[data-hero-layer="product"]');
  const nextBox = await next.boundingBox();
  const imageBox = await image.boundingBox();
  const thumbnailBox = await first.locator('[data-hero-layer="thumbnail"]').boundingBox();
  const galleryBox = await gallery.boundingBox();
  if (!nextBox || !imageBox || !thumbnailBox || !galleryBox) throw new Error("Missing campaign layer");
  expect(nextBox.width).toBe(110);
  expect(nextBox.height).toBe(90);
  expect(thumbnailBox.width).toBe(nextBox.width);
  expect(thumbnailBox.height).toBe(nextBox.height);
  expect(thumbnailBox.x).toBeCloseTo(nextBox.x + nextBox.width, 0);
  expect(nextBox.y + nextBox.height).toBeCloseTo(galleryBox.y + galleryBox.height, 0);
  expect(nextBox.y).toBeGreaterThanOrEqual(imageBox.y + imageBox.height - 1);
  await expect(next).toBeInViewport({ ratio: 1 });

  const initialHeight = await gallery.evaluate((el) => el.clientHeight);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(() => gallery.evaluate((el) => el.clientHeight)).toBe(initialHeight);
  await next.click();
  await expect(gallery).toHaveAttribute("data-active-slide", "2");
});

test("live Home preserves all sections and card outcomes across input modes", async ({
  browser,
  page,
}) => {
  let submitted: Record<string, unknown> | undefined;
  let productRevalidationCount = 0;
  const handleCommerce = async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    const productMatch = path.match(/^\/catalog\/products\/by-id\/([^/]+)\/live$/);
    if (productMatch && request.method() === "GET") {
      productRevalidationCount += 1;
      const productId = decodeURIComponent(productMatch[1]!);
      await route.fulfill({
        contentType: "application/json",
        json: { data: liveProduct(productId) },
      });
      return;
    }
    if (path === "/cart" && request.method() === "GET") {
      await route.fulfill({
        contentType: "application/json",
        json: { data: cart({ quantity: 0 }) },
      });
      return;
    }
    if (path === "/cart/lines" && request.method() === "POST") {
      submitted = request.postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        contentType: "application/json",
        json: { data: cart({ variantId: texturedVariantId, unitAmount: 19_200 }) },
      });
      return;
    }
    await route.abort();
  };
  await installLiveCommerce(page, handleCommerce);

  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expectLiveCanonicalShell(page, true);
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(
    true,
  );
  const home = page.locator("[data-fashion-store-home-ready]");
  await expect(home).toHaveCount(1);
  await expect(home.locator("[data-home-section]")).toHaveCount(11);
  const accessibility = await new AxeBuilder({ page })
    .include("[data-fashion-store-home-ready]")
    .exclude('[data-home-section="product-merchandising"]')
    .exclude('[data-home-section="collection"] [aria-hidden="true"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    accessibility.violations.filter(({ impact }) => impact === "critical" || impact === "serious"),
    JSON.stringify(accessibility.violations, null, 2),
  ).toEqual([]);
  await expect
    .poll(() =>
      home
        .locator("[data-home-section]")
        .evaluateAll((sections) =>
          sections.map((section) => section.getAttribute("data-home-section")),
        ),
    )
    .toEqual([
      "hero",
      "services",
      "categories",
      "best-sellers",
      "promotion",
      "collection",
      "brands",
      "featured-products",
      "marquee",
      "magazine",
      "product-merchandising",
    ]);
  await expect(home.locator('[data-home-section="services"] .row > div')).toHaveCount(4);
  await expect(home.locator('[data-home-section="categories"] .row > div')).toHaveCount(4);
  await expect(
    home.locator('[data-home-section="collection"] [data-fashion-store-collection-carousel]'),
  ).toHaveAttribute("data-semantic-slide-count", "4");
  await expect(home.locator('[data-home-section="brands"] .row > div')).toHaveCount(5);
  await expect(home.locator('[data-home-section="magazine"] article')).toHaveCount(4);
  await expect
    .poll(() =>
      home
        .locator('[data-home-section="hero"] [data-hero-slide="1"] img')
        .evaluateAll((images) =>
          images.every((image) => (image as HTMLImageElement).naturalWidth > 0),
        ),
    )
    .toBe(true);
  const packagedImages = await readdir(
    new URL("../app/themes/fashion-store/upstream/images/", import.meta.url),
  );
  const sectionImages = await home
    .locator(
      '[data-home-section]:not([data-home-section="hero"]):not([data-home-section="best-sellers"]):not([data-home-section="featured-products"]):not([data-home-section="product-merchandising"]) img',
    )
    .evaluateAll((images) =>
      images.map((image) => ({
        src: image.getAttribute("src") ?? "",
        width: (image as HTMLImageElement).naturalWidth,
      })),
    );
  expect(sectionImages.length).toBeGreaterThan(0);
  for (const image of sectionImages) {
    const asset = new URL(image.src, page.url());
    expect(asset.origin).toBe(new URL(page.url()).origin);
    expect(asset.pathname).toMatch(/^\/_nuxt\//);
    const filename = asset.pathname.split("/").at(-1)!.replace(/\.[\w-]{8,}(?=\.[^.]+$)/, "");
    expect(packagedImages).toContain(filename);
    expect(image.width).toBeGreaterThan(0);
  }

  const cards = home.locator(
    '[data-home-section="product-merchandising"] [data-fashion-store-product-card]',
  );
  await expect(cards).toHaveCount(5);
  expect(productRevalidationCount).toBe(0);
  const directCard = cards.filter({ hasText: "Textured sweater" }).first();
  const optionsCard = cards.filter({ hasText: "Relaxed corduroy shirt" }).first();
  await expect(directCard).toHaveAttribute("data-card-variant", "home");
  await expect(directCard).toHaveAttribute("data-action-state", "available");
  const directAdd = directCard.getByRole("button", { name: "Add to cart" });
  await directAdd.focus();
  await expect(directAdd).toBeFocused();
  await expect(directAdd).toHaveCSS("visibility", "visible");
  await expect(directCard.getByRole("button", { name: "Add to wishlist" })).toHaveCount(0);
  await directAdd.press("Enter");
  await expect(directCard).toHaveAttribute("data-action-state", "succeeded");
  await expect(directCard.getByRole("status")).toContainText("was added to your cart");
  await expect(directCard.locator(".price")).toHaveText("$192.00");
  expect(productRevalidationCount).toBe(1);
  expect(submitted).toMatchObject({ quantity: 1, variantId: texturedVariantId });
  expect(submitted).not.toHaveProperty("expectedUnitPrice");

  await optionsCard.hover();
  await expect(optionsCard.getByRole("link", { name: "Choose options" })).toHaveAttribute(
    "href",
    "/products/relaxed-corduroy-shirt",
  );

  for (const width of [575, 576, 767, 768, 991, 992, 1199, 1200, 1399, 1400]) {
    await page.setViewportSize({ height: 900, width });
    await expect(directCard).toBeVisible();
    expect(
      await directCard.evaluate((element) => element.getBoundingClientRect().right <= innerWidth),
    ).toBe(true);
  }

  const productImageLink = optionsCard.locator(".shop-image > a[data-fashion-store-route]").first();
  await expect(productImageLink).toHaveAttribute("href", "/products/relaxed-corduroy-shirt");
  await productImageLink.focus();
  await expect(productImageLink).toBeFocused();
  await productImageLink.press("Enter");
  await expect(page).toHaveURL(/\/products\/relaxed-corduroy-shirt$/);
  await expect(page.locator("body")).not.toHaveClass(/fashion-store-home/);
  await expectLiveCanonicalShell(page);
  await expect(page.getByRole("link", { name: "Account", exact: true })).toHaveCount(0);

  const touchContext = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    reducedMotion: "reduce",
    viewport: { height: 844, width: 390 },
  });
  try {
    const touchPage = await touchContext.newPage();
    await installLiveCommerce(touchPage, handleCommerce);
    await touchPage.goto("/", { waitUntil: "domcontentloaded" });
    const touchCard = touchPage
      .locator("[data-fashion-store-product-card]")
      .filter({ hasText: "Textured sweater" })
      .first();
    await expect(touchCard).toHaveAttribute("data-action-state", "available");
    await touchCard.getByRole("button", { name: "Add to cart" }).tap();
    await expect(touchCard).toHaveAttribute("data-action-state", "succeeded");
    await touchPage.goto("/", { waitUntil: "domcontentloaded" });
    await expect(touchCard).toHaveAttribute("data-action-state", "available");
    await touchPage
      .locator("[data-fashion-store-product-card]")
      .filter({ hasText: "Textured sweater" })
      .first()
      .locator(".shop-image > a")
      .tap();
    await expect(touchPage).toHaveURL(/\/products\/textured-sweater-01$/);
  } finally {
    await touchContext.close();
  }
});

test("live Home card failures stay truthful and recoverable", async ({ page }) => {
  let mode: "cart-error" | "product-error" | "unavailable" = "unavailable";
  let cartPostCount = 0;
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    const productMatch = path.match(/^\/catalog\/products\/by-id\/([^/]+)\/live$/);
    if (productMatch && request.method() === "GET") {
      if (mode === "product-error") {
        await route.abort("failed");
        return;
      }
      const product = liveProduct(decodeURIComponent(productMatch[1]!));
      if (mode === "unavailable") {
        product.variants = product.variants.map((variant) => ({ ...variant, available: false }));
      }
      await route.fulfill({ contentType: "application/json", json: { data: product } });
      return;
    }
    if (path === "/cart" && request.method() === "GET") {
      await route.fulfill({
        contentType: "application/json",
        json: { data: cart({ quantity: 0 }) },
      });
      return;
    }
    if (path === "/cart/lines" && request.method() === "POST") {
      cartPostCount += 1;
      await route.fulfill({
        contentType: "application/json",
        json: { error: { code: "commerce_unavailable", message: "Commerce unavailable" } },
        status: 503,
      });
      return;
    }
    await route.abort();
  });

  const directCard = () =>
    page
      .locator("[data-fashion-store-product-card]")
      .filter({ hasText: "Textured sweater" })
      .first();

  await page.goto("/", { waitUntil: "networkidle" });
  await expect(directCard()).toHaveAttribute("data-action-state", "available");
  await directCard().getByRole("button", { name: "Add to cart" }).click();
  await expect(directCard()).toHaveAttribute("data-action-state", "unavailable");
  await expect(directCard().locator('button[aria-label="Unavailable"]')).toBeDisabled();
  expect(cartPostCount).toBe(0);

  mode = "product-error";
  await page.reload({ waitUntil: "networkidle" });
  await expect(directCard()).toHaveAttribute("data-action-state", "available");
  await directCard().getByRole("button", { name: "Add to cart" }).click();
  await expect(directCard()).toHaveAttribute("data-action-state", "retry");
  await expect(directCard().getByRole("button", { name: "Retry add to cart" })).toBeEnabled();
  expect(cartPostCount).toBe(0);

  mode = "cart-error";
  await page.reload({ waitUntil: "networkidle" });
  await expect(directCard()).toHaveAttribute("data-action-state", "available");
  await directCard().getByRole("button", { name: "Add to cart" }).click();
  await expect(directCard()).toHaveAttribute("data-action-state", "retry");
  await expect(directCard().getByRole("alert")).toContainText("try again");
  await expect(directCard().getByRole("button", { name: "Retry add to cart" })).toBeEnabled();
  expect(cartPostCount).toBe(1);
});

test("live Home card can be added again after MiniCart removal", async ({ page }) => {
  let currentCart = cart({ quantity: 0 });
  let cartPosts = 0;
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    const productMatch = path.match(/^\/catalog\/products\/by-id\/([^/]+)\/live$/);
    if (productMatch && request.method() === "GET") {
      await route.fulfill({
        contentType: "application/json",
        json: { data: liveProduct(decodeURIComponent(productMatch[1]!)) },
      });
      return;
    }
    if (path === "/cart" && request.method() === "GET") {
      await route.fulfill({ contentType: "application/json", json: { data: currentCart } });
      return;
    }
    if (path === "/cart/lines" && request.method() === "POST") {
      cartPosts += 1;
      currentCart = cart({ variantId: texturedVariantId });
      await route.fulfill({ contentType: "application/json", json: { data: currentCart } });
      return;
    }
    if (path === `/cart/lines/${texturedVariantId}` && request.method() === "DELETE") {
      currentCart = cart({ quantity: 0 });
      await route.fulfill({ contentType: "application/json", json: { data: currentCart } });
      return;
    }
    await route.abort();
  });

  await page.goto("/", { waitUntil: "networkidle" });
  const card = page
    .locator("[data-fashion-store-product-card]")
    .filter({ hasText: "Textured sweater" })
    .first();
  await card.getByRole("button", { name: "Add to cart" }).click();
  await expect(card).toHaveAttribute("data-action-state", "succeeded");

  const headerCart = page.locator(".header-cart");
  await headerCart.hover();
  await headerCart.getByRole("button", { name: "Remove Textured sweater from cart" }).click();
  await expect(card).toHaveAttribute("data-action-state", "available");
  await card.getByRole("button", { name: "Add to cart" }).click();
  await expect(card).toHaveAttribute("data-action-state", "succeeded");
  expect(cartPosts).toBe(2);
});

test("live build-local search clears stale results and supports keyboard navigation", async ({
  page,
}) => {
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    if (path === "/cart" && request.method() === "GET") {
      await route.fulfill({ contentType: "application/json", json: { data: cart() } });
      return;
    }
    await route.abort();
  });

  await page.goto("/", { waitUntil: "networkidle" });
  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  await page.getByRole("link", { name: "Search" }).click();
  const input = page.getByPlaceholder("Enter your keywords...");
  await expect(input).toBeFocused();

  await input.fill("corduroy");
  await input.press("Enter");
  await expect(page.getByRole("list", { name: "Catalog search results" })).toContainText(
    "Relaxed corduroy shirt",
  );

  await input.fill("no-published-match");
  await expect(page.getByRole("list", { name: "Catalog search results" })).toHaveCount(0);
  await input.press("Enter");
  await expect(
    page.getByRole("status").filter({
      hasText: "No published catalog results match this search.",
    }),
  ).toHaveText("No published catalog results match this search.");

  await input.fill("a");
  await input.press("Enter");
  const results = page.getByRole("list", { name: "Catalog search results" });
  await expect(results.getByRole("link")).toHaveCount(7);
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(page).toHaveURL(/\/products\/atlas-carry-on$/);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
  await expect(page.locator("body")).not.toHaveClass(/fashion-store-home|show-search-popup/);
  await expect(page.locator("[data-fashion-store-source-parity]")).toHaveAttribute(
    "data-runtime-instance-count",
    "1",
  );
  await expectLiveCanonicalShell(page);
  await page.goBack();
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await expectLiveCanonicalShell(page, true);
});

test("live routes keep unsupported pages truthful and policies Catalog-bound", async ({
  browser,
  page,
}, testInfo) => {
  const nonGetRequests: string[] = [];
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    if (request.method() !== "GET") nonGetRequests.push(`${request.method()} ${request.url()}`);
    const path = new URL(request.url()).pathname;
    if (request.method() === "GET" && path.startsWith("/api/catalog/products/by-id/")) {
      await route.fulfill({
        json: { data: liveProduct(decodeURIComponent(path.split("/").at(-2)!)) },
      });
      return;
    }
    if (request.method() === "GET" && path === "/api/cart") {
      await route.fulfill({ json: { data: cart({ quantity: 0 }) } });
      return;
    }
    await route.fulfill({
      json: { error: { code: "not_found", message: "Not found" } },
      status: 404,
    });
  });

  await page.goto("/account", { waitUntil: "networkidle" });
  const account = page.locator(
    '[data-fashion-store-content][data-fashion-store-content-route="account"]',
  );
  await expect(account.locator("[data-fashion-store-content-state]")).toHaveAttribute(
    "data-content-state",
    "unavailable",
  );
  await expect(account.getByRole("heading", { level: 1 })).toHaveText("Account unavailable");
  await expect(account.getByRole("link", { name: "Continue shopping" })).toHaveAttribute(
    "href",
    "/shop",
  );
  await expect(account.getByRole("link", { name: "Return home" })).toHaveAttribute("href", "/");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  await account.getByRole("link", { name: "Return home" }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/");
  await page.goBack();
  await expect.poll(() => new URL(page.url()).pathname).toBe("/account");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Account unavailable");

  await page.goto("/wishlist", { waitUntil: "networkidle" });
  const wishlist = page.locator(
    '[data-fashion-store-content][data-fashion-store-content-route="wishlist"]',
  );
  await expect(wishlist.locator("[data-fashion-store-content-state]")).toHaveAttribute(
    "data-content-state",
    "unavailable",
  );
  await expect(wishlist.getByRole("heading", { level: 1 })).toHaveText("Wishlist");
  await expect(wishlist).toContainText("Saved wishlists are not available yet.");
  const recoveryCards = wishlist.locator("[data-fashion-store-product-card]");
  await expect(recoveryCards).toHaveCount(4);
  await expect(recoveryCards.nth(0)).toHaveAttribute("data-action-state", "available");
  await expect(recoveryCards.nth(1)).toHaveAttribute("data-action-state", "available");
  await expect(recoveryCards.nth(0)).toHaveAttribute(
    "data-product-id",
    "prod_01JFASHIONLIVE0000000001",
  );
  await expect(recoveryCards.nth(0).getByRole("link").first()).toHaveAttribute(
    "href",
    "/products/atlas-carry-on",
  );
  await expect(wishlist.locator(".fashion-wishlist-remove")).toHaveCount(0);
  await expect(wishlist.getByRole("link", { name: "Continue shopping" })).toHaveAttribute(
    "href",
    "/shop",
  );
  await expect(wishlist.getByRole("link", { name: "Return home" })).toHaveAttribute("href", "/");
  expect(
    (await new AxeBuilder({ page }).include("[data-fashion-store-content]").analyze()).violations,
  ).toEqual([]);

  const noJavaScript = await browser.newContext({ javaScriptEnabled: false });
  try {
    const noJavaScriptPage = await noJavaScript.newPage();
    await noJavaScriptPage.goto(new URL("/account", String(testInfo.project.use.baseURL)).href, {
      waitUntil: "networkidle",
    });
    await expect(
      noJavaScriptPage.locator(
        '[data-fashion-store-content][data-fashion-store-content-route="account"]',
      ),
    ).toContainText("Customer accounts are not available yet.");
    await expect(noJavaScriptPage.getByRole("link", { name: "Continue shopping" })).toHaveAttribute(
      "href",
      "/shop",
    );
  } finally {
    await noJavaScript.close();
  }

  await page.goto("/policies/live-preview-policy-proof", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Live preview policy proof");
  await expect(
    page.getByText("This notice exists only in the selected live preview Catalog Release."),
  ).toBeVisible();
  await expect(page.getByText("Effective date: 2026-08-14")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("Selected release authority");
  await expect(
    page.getByText(
      "Selected-release policy content must never fall back to the generated default Catalog.",
    ),
  ).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://live-policy.example.test/policies/live-preview-policy-proof",
  );

  await page.goto("/shop/no-sidebar", { waitUntil: "networkidle" });
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/shop$/);
  const missing = await page.goto("/shop/unknown", { waitUntil: "networkidle" });
  expect(missing?.status()).toBe(404);
  expect(nonGetRequests).toEqual([]);
});

test("live checkout waits for a complete address, then applies one optionless shipping quote", async ({
  page,
}) => {
  const shippingRequests: unknown[] = [];
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    if (path === "/platform/config") {
      await route.fulfill({
        contentType: "application/json",
        json: { data: { turnstile: { required: false, siteKey: null } } },
      });
      return;
    }
    if (path === "/cart" && request.method() === "GET") {
      await route.fulfill({ contentType: "application/json", json: { data: cart() } });
      return;
    }
    if (path === "/cart/shipping" && request.method() === "PUT") {
      shippingRequests.push(request.postDataJSON());
      await route.fulfill({
        contentType: "application/json",
        json: {
          data: cart({ address: shippingAddress, selectedShippingMethodId: shippingMethodId }),
        },
      });
      return;
    }
    await route.abort();
  });

  await page.goto("/checkout", { waitUntil: "networkidle" });
  await page.locator("[data-fashion-store-checkout][data-runtime-status='ready']").waitFor();
  const shipping = page.getByRole("radio", { name: "Tracked delivery" });
  await expect(shipping).toHaveCount(0);
  await page.waitForTimeout(450);
  expect(shippingRequests).toEqual([]);

  await page.getByLabel("First name *").fill("Ada");
  await page.getByLabel("Last name *").fill("Buyer");
  await page.getByLabel("Street address *").fill(shippingAddress.line1);
  await page.getByLabel("Town / City *").fill(shippingAddress.city);
  await page.getByLabel("Country *", { exact: true }).selectOption("US");
  await page.getByLabel("State *").fill(shippingAddress.region);
  await page.getByLabel("ZIP *").fill(shippingAddress.postalCode);

  await expect.poll(() => shippingRequests).toHaveLength(1);
  expect(shippingRequests[0]).toEqual({
    shippingAddress: { ...shippingAddress, line2: "", phone: "" },
  });
  await expect(shipping).toBeChecked();
  await expect(page.locator(".your-order-box")).toContainText("$77.00");
});

test("an empty cart from the footer checkout link keeps shipping and payment unavailable", async ({ page }) => {
  const writes: string[] = [];
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/cart" && request.method() === "GET") {
      return route.fulfill({ json: { data: { ...cart({ quantity: 0 }), canCheckout: false } } });
    }
    if (path === "/api/platform/config") {
      return route.fulfill({ json: { data: { turnstile: { required: false, siteKey: null } } } });
    }
    if (path.startsWith("/api/cart/") || path === "/api/checkout/sessions") writes.push(path);
    return route.abort();
  });
  await page.goto("/cart");
  await expect(page.locator("main").getByText("Your shopping cart is empty.")).toBeVisible();
  await page.locator("footer").getByRole("link", { name: "Checkout", exact: true }).click();
  const checkout = page.locator("[data-fashion-store-checkout]");
  await expect(checkout.getByText("Your shopping cart is empty.")).toBeVisible();
  await expect(checkout.locator("form")).toHaveCount(0);
  await checkout.getByRole("link", { name: "Continue shopping" }).click();
  await expect(page).toHaveURL(/\/shop\/?$/);
  expect(writes).toEqual([]);
});

for (const routeName of ["cart", "checkout"]) {
  for (const quantity of [0, 1]) {
    test(`${routeName} retries a failed cart read in place and shows ${quantity ? "the existing cart" : "the empty cart"}`, async ({ page }) => {
      let available = false;
      const successfulReads: string[] = [];
      const writes: string[] = [];
      await installLiveCommerce(page, async (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        if (path === "/api/cart" && request.method() === "GET") {
          if (!available) {
            return route.fulfill({ status: 503, json: { error: { message: "Cart is temporarily unavailable." } } });
          }
          successfulReads.push(request.headers().authorization ?? "");
          return route.fulfill({ json: { data: { ...cart({ quantity }), canCheckout: quantity > 0 } } });
        }
        if (path === "/api/platform/config") {
          return route.fulfill({ json: { data: { turnstile: { required: false, siteKey: null } } } });
        }
        if (path.startsWith("/api/cart") || path === "/api/checkout/sessions") writes.push(path);
        return route.abort();
      });

      await page.goto(`/${routeName}`);
      const main = page.locator("main");
      const retry = main.getByRole("button", { name: "Retry loading cart" });
      await expect(main.getByRole("alert")).toContainText("Cart is temporarily unavailable.");
      await expect(retry).toBeEnabled();
      await expect(main.locator(".total-price-table, .fashion-checkout-billing")).toHaveCount(0);
      await expect(main.getByRole("button", { name: /^(Empty cart|Calculate shipping|Continue to secure payment)$/ })).toHaveCount(0);
      await expect(main.getByText("$0.00", { exact: true })).toHaveCount(0);

      const url = page.url();
      available = true;
      await retry.click();
      await expect(page).toHaveURL(url);
      await expect(main).toHaveAttribute("data-runtime-status", "ready");
      await expect(main.getByRole("alert")).toHaveCount(0);
      if (quantity) await expect(main).toContainText("Relaxed corduroy shirt");
      else await expect(main.getByRole("link", { name: "Continue shopping" })).toBeVisible();
      const miniCart = page.locator(".header-cart");
      await miniCart.hover();
      await expect(miniCart.getByRole("alert")).toHaveCount(0);
      await expect(miniCart.getByText(quantity ? "Relaxed corduroy shirt" : "Your cart is empty.", { exact: true })).toBeVisible();
      expect(successfulReads).toEqual([`CartToken ${cartToken}`]);
      expect(writes).toEqual([]);
    });
  }
}

test("a delivery estimate carries only the buyer's destination into checkout", async ({ page }) => {
  const estimates: unknown[] = [];
  const committedAddresses: unknown[] = [];
  const currentCart = cart();
  await installLiveCommerce(page, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/cart/shipping/estimate") {
      estimates.push(route.request().postDataJSON());
      return route.fulfill({ json: { data: { shippingMethods: currentCart.shippingMethods } } });
    }
    if (path === "/api/cart/shipping") {
      committedAddresses.push(route.request().postDataJSON());
      return route.fulfill({ status: 422, json: { error: { message: "Delivery to Canada was disabled." } } });
    }
    if (path === "/api/cart") return route.fulfill({ json: { data: currentCart } });
    if (path === "/api/platform/config") {
      return route.fulfill({ json: { data: { turnstile: { required: false, siteKey: null } } } });
    }
    return route.abort();
  });
  await page.goto("/cart");
  await page.getByRole("button", { name: "Calculate shipping" }).click();
  await page.getByRole("combobox", { name: "Country" }).selectOption("US");
  await page.getByRole("textbox", { name: "Town/City" }).fill("Austin");
  await page.getByRole("textbox", { name: "Postal code" }).fill("78701");
  await page.getByRole("button", { name: "Estimate shipping" }).click();
  await expect(page.getByText("Estimated shipping", { exact: true })).toBeVisible();
  expect(estimates).toEqual([{ city: "Austin", countryCode: "US", postalCode: "78701" }]);
  expect(committedAddresses).toEqual([]);

  await page.getByRole("link", { name: "Proceed to checkout" }).click();
  await expect(page.locator("#fashion-city")).toHaveValue("Austin");
  await expect(page.locator("#fashion-first-name")).toHaveValue("");
  await expect(page.locator("#fashion-address")).toHaveValue("");
  await page.locator("#fashion-state").fill("Oregon");
  await page.locator("#fashion-country").selectOption("CA");
  await expect(page.getByLabel("Province *")).toHaveValue("");
  await page.getByLabel("Province *").fill("Ontario");
  await page.locator("#fashion-first-name").fill("Ada");
  await page.locator("#fashion-last-name").fill("Buyer");
  await page.locator("#fashion-address").fill("100 Test Street");
  await page.locator("#fashion-city").fill("Toronto");
  await page.locator("#fashion-postal").fill("M5V 2T6");
  await expect(page.getByRole("alert")).toContainText("Delivery to Canada was disabled.");
  await expect(page.getByRole("button", { name: "Continue to secure payment" })).toBeDisabled();
  expect(committedAddresses.at(-1)).toMatchObject({
    shippingAddress: { name: "Ada Buyer", line1: "100 Test Street", countryCode: "CA", region: "Ontario" },
  });
});

test("the cart labels unselected shipping and an uncommitted quote as estimates", async ({ page }) => {
  const currentCart = cart();
  const cartWrites: string[] = [];
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/cart") && request.method() !== "GET") cartWrites.push(path);
    if (path === "/api/cart") return route.fulfill({ json: { data: currentCart } });
    if (path === "/api/cart/shipping/estimate") {
      return route.fulfill({ json: { data: { shippingMethods: currentCart.shippingMethods } } });
    }
    return route.abort();
  });

  await page.goto("/cart");
  const total = page.locator(".total-price-table .total-amount");
  await expect(total.locator("th")).toHaveText("Estimated total");
  await expect(total.locator("td")).toHaveAttribute("data-title", "Estimated total");
  await expect(total.locator("h6")).toHaveText("$65.00");
  await page.getByRole("button", { name: "Calculate shipping" }).click();
  await page.getByRole("combobox", { name: "Country" }).selectOption("US");
  await page.getByRole("textbox", { name: "Town/City" }).fill("Austin");
  await page.getByRole("textbox", { name: "Postal code" }).fill("78701");
  await page.getByRole("button", { name: "Estimate shipping" }).click();
  await expect(page.getByText("Tracked delivery — $12.00")).toBeVisible();
  await expect(total.locator("th")).toHaveText("Estimated total");
  await expect(total.locator("h6")).toHaveText("$65.00");
  expect(cartWrites).toEqual(["/api/cart/shipping/estimate"]);
});

test("the cart shows the latest price and continues directly to checkout", async ({ page }) => {
  const currentCart = cart({
    address: shippingAddress,
    quantity: 2,
    selectedShippingMethodId: shippingMethodId,
    unitAmount: 7_200,
  });
  await installLiveCommerce(page, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/cart" || path === "/api/cart/shipping") {
      return route.fulfill({ json: { data: currentCart } });
    }
    if (path === "/api/platform/config") {
      return route.fulfill({ json: { data: { turnstile: { required: false, siteKey: null } } } });
    }
    return route.abort();
  });
  await page.goto("/cart");
  const shirt = page.getByRole("row").filter({ hasText: "Relaxed corduroy shirt" });
  await expect(shirt.locator(".product-price")).toHaveText("$72.00");
  await expect(shirt.locator(".product-subtotal")).toHaveText("$144.00");
  await expect(page.getByRole("row").filter({ hasText: "Subtotal" })).toContainText("$144.00");
  const total = page.locator(".total-price-table .total-amount");
  await expect(total.locator("th")).toHaveText("Total");
  await expect(total.locator("td")).toHaveAttribute("data-title", "Total");
  await expect(total.locator("h6")).toHaveText("$156.00");
  await expect(page.getByRole("button", { name: "Accept new price" })).toHaveCount(0);
  await page.getByRole("link", { name: "Proceed to checkout" }).click();
  await expect(page).toHaveURL(/\/checkout\/?$/);
  const order = page.locator(".your-order-box");
  await expect(order).toContainText("$144.00");
  await expect(order).toContainText("$156.00");
});

test("an unavailable item still blocks checkout when the delivery address also needs attention", async ({ page }) => {
  const currentCart = cart({ quantity: 2, unitAmount: 7_200 });
  currentCart.lines[0]!.availableQuantity = 1;
  await installLiveCommerce(page, async (route) => {
    if (new URL(route.request().url()).pathname !== "/api/cart") return route.abort();
    return route.fulfill({ json: { data: {
      ...currentCart,
      canCheckout: false,
      adjustments: [
        { code: "availability_changed", key: "availability_changed", message: "Only 1 unit is currently available.", variantId, requiresAcknowledgement: false },
        { code: "destination_changed", key: "destination_changed", message: "Change your delivery address.", requiresAcknowledgement: false },
      ],
    } } });
  });
  await page.goto("/cart");
  await expect(page.getByText("Only 1 unit is currently available.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Proceed to checkout" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Change delivery address" })).toHaveCount(0);
});

test("a cart with a retired delivery destination can change its address before paying", async ({ page }) => {
  const blocked = { code: "destination_changed", key: "destination_changed", message: "Change your delivery address.", requiresAcknowledgement: false };
  let saved = shippingAddress;
  let recovered = false;
  let holdAddress = false;
  let resumeAddress!: () => void;
  const addressGate = new Promise<void>((resolve) => { resumeAddress = resolve; });
  await installLiveCommerce(page, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/cart") {
      if (holdAddress) await addressGate;
      const current = cart({ address: saved, selectedShippingMethodId: recovered ? shippingMethodId : null });
      return route.fulfill({ json: { data: {
        ...current, canCheckout: recovered, adjustments: recovered ? [] : [blocked],
      } } });
    }
    if (path === "/api/platform/config") {
      return route.fulfill({ json: { data: { turnstile: { required: false, siteKey: null } } } });
    }
    if (path === "/api/cart/shipping") {
      const { shippingAddress: address } = route.request().postDataJSON();
      if (address.countryCode !== "CA" || address.region !== "Ontario") {
        return route.fulfill({ status: 422, json: { error: { message: "Select a supported delivery address." } } });
      }
      saved = address;
      recovered = true;
      return route.fulfill({ json: { data: cart({ address, selectedShippingMethodId: shippingMethodId }) } });
    }
    return route.abort();
  });
  await page.goto("/cart");
  const change = page.getByRole("link", { name: "Change delivery address" });
  await expect(page.getByRole("link", { name: "Proceed to checkout" })).toHaveCount(0);
  await expect(change).toBeVisible();
  holdAddress = true;
  await change.click();
  await expect(page).toHaveURL(/\/checkout\/?$/);
  const country = page.locator("#fashion-country");
  await expect(country).toBeDisabled();
  resumeAddress();
  await country.selectOption("CA");
  await page.locator("#fashion-city").fill("Toronto");
  await page.locator("#fashion-postal").fill("M5V 2T6");
  await page.getByLabel("Province *").fill("Ontario");
  await expect(page.getByRole("radio", { name: "Tracked delivery" })).toBeChecked();
  await page.goto("/cart");
  await expect(page.getByRole("link", { name: "Proceed to checkout" })).toBeVisible();
});

test("estimating another destination preserves the saved checkout address and method", async ({ page }) => {
  const currentCart = cart({ address: shippingAddress, selectedShippingMethodId: shippingMethodId });
  const quotes: unknown[] = [];
  await installLiveCommerce(page, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/cart") return route.fulfill({ json: { data: currentCart } });
    if (path === "/api/platform/config") {
      return route.fulfill({ json: { data: { turnstile: { required: false, siteKey: null } } } });
    }
    if (path === "/api/cart/shipping/estimate") {
      return route.fulfill({ json: { data: { shippingMethods: currentCart.shippingMethods } } });
    }
    if (path === "/api/cart/shipping") {
      quotes.push(route.request().postDataJSON());
      return route.fulfill({ json: { data: currentCart } });
    }
    return route.abort();
  });
  await page.goto("/cart");
  await page.getByRole("button", { name: "Calculate shipping" }).click();
  await page.getByRole("combobox", { name: "Country" }).selectOption("CA");
  await page.getByRole("textbox", { name: "Town/City" }).fill("Toronto");
  await page.getByRole("textbox", { name: "Postal code" }).fill("M5V 2T6");
  await page.getByRole("button", { name: "Estimate shipping" }).click();
  await expect(page.getByText("Estimated shipping", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Proceed to checkout" }).click();
  await expect(page.locator("#fashion-first-name")).toHaveValue("Ada");
  await expect(page.locator("#fashion-address")).toHaveValue(shippingAddress.line1);
  await expect(page.locator("#fashion-city")).toHaveValue("Austin");
  await expect(page.getByRole("radio", { name: "Tracked delivery" })).toBeChecked();
  expect(quotes).toEqual([expect.objectContaining({ shippingMethodId })]);
  await page.locator('label:has(#fashion-alternate-shipping)').click();
  const alternate = page.locator("fieldset.address-fields");
  await alternate.getByLabel("Country").selectOption("CA");
  await alternate.getByLabel("Province").fill("Ontario");
  await expect(alternate.getByLabel("Country").locator("option")).toHaveText(["Select a country", "United States", "Canada"]);
});

test("live MiniCart stays mounted and reflects cart-page mutations in both directions", async ({
  page,
}) => {
  let currentCart = cart();
  const updates: unknown[] = [];
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    if (path === "/cart" && request.method() === "GET") {
      await route.fulfill({ contentType: "application/json", json: { data: currentCart } });
      return;
    }
    if (path === `/cart/lines/${variantId}` && request.method() === "PATCH") {
      const input = request.postDataJSON() as { quantity: number };
      updates.push(input);
      currentCart = cart({ quantity: input.quantity });
      await route.fulfill({ contentType: "application/json", json: { data: currentCart } });
      return;
    }
    if (path === `/cart/lines/${variantId}` && request.method() === "DELETE") {
      currentCart = cart({ quantity: 0 });
      await route.fulfill({ contentType: "application/json", json: { data: currentCart } });
      return;
    }
    await route.abort();
  });

  await page.goto("/cart", { waitUntil: "networkidle" });
  await page.locator("[data-fashion-store-cart][data-runtime-status='ready']").waitFor();
  const headerCart = page.locator(".header-cart");
  await expect(headerCart).toHaveCount(1);
  await expect(headerCart).toHaveAttribute("data-fashion-store-commerce-mode", "live");
  await page.getByRole("button", { name: "Increase Relaxed corduroy shirt quantity" }).click();
  await expect(
    page.getByRole("spinbutton", { name: "Relaxed corduroy shirt quantity" }),
  ).toHaveValue("2");
  expect(updates).toEqual([{ quantity: 2 }]);

  await headerCart.hover();
  await expect(headerCart.locator(".cart-count")).toHaveText("2");
  await expect(headerCart.locator(".cart-item-list")).toContainText("Relaxed corduroy shirt");
  await expect(headerCart.locator(".cart-item-list")).toContainText("2 × $65.00");
  await expect(headerCart.locator(".cart-total")).toContainText("$130.00");
  await expect(
    headerCart.getByRole("button", { name: /(?:Increase|Decrease) .* quantity/ }),
  ).toHaveCount(0);
  expect(updates).toEqual([{ quantity: 2 }]);

  const removeLine = headerCart.getByRole("button", {
    name: "Remove Relaxed corduroy shirt from cart",
  });
  await expect(removeLine).toHaveCount(1);
  await expect(removeLine).toHaveClass(/\bclose\b/);
  await removeLine.press("Enter");
  await expect(page.locator(".cart-products tbody tr")).toHaveCount(0);
  const cartPage = page.locator("[data-fashion-store-cart]");
  await expect(cartPage.getByText("Your shopping cart is empty.")).toBeVisible();
  await expect(cartPage.getByRole("link", { name: "Continue shopping" })).toHaveAttribute("href", "/shop");
  await expect(cartPage.getByText("Cart totals")).toBeVisible();
  await expect(cartPage.getByRole("columnheader", { name: "Product" })).toBeVisible();
  await expect(cartPage.getByRole("row").filter({ hasText: "Subtotal" })).toContainText("$0.00");
  await expect(cartPage.getByRole("row").filter({ hasText: "Total" }).last()).toContainText("$0.00");
  await expect(headerCart.locator(".cart-count")).toHaveCount(0);
  await expect(headerCart.getByRole("button", { name: "Open cart" })).toBeFocused();
  await expect(headerCart.getByText("Your cart is empty.", { exact: true })).toBeVisible();
});

test("live quantity commits once, restores the authoritative value after failure, and retries", async ({
  page,
}) => {
  let currentCart = cart();
  const updates: number[] = [];
  let releaseFailure!: () => void;
  const pendingFailure = new Promise<void>((resolve) => {
    releaseFailure = resolve;
  });
  await installLiveCommerce(page, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    if (path === "/cart" && request.method() === "GET") {
      await route.fulfill({ json: { data: currentCart } });
      return;
    }
    if (path === `/cart/lines/${variantId}` && request.method() === "PATCH") {
      const { quantity } = request.postDataJSON() as { quantity: number };
      updates.push(quantity);
      if (updates.length === 1) {
        await pendingFailure;
        await route.abort("failed");
      } else {
        currentCart = cart({ quantity });
        await route.fulfill({ json: { data: currentCart } });
      }
      return;
    }
    await route.abort();
  });
  await page.goto("/cart", { waitUntil: "networkidle" });
  const input = page.getByRole("spinbutton", { name: "Relaxed corduroy shirt quantity" });
  await input.fill("2");
  await input.press("Tab");
  await expect(input).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Increase Relaxed corduroy shirt quantity" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Decrease Relaxed corduroy shirt quantity" }),
  ).toBeDisabled();
  expect(updates).toEqual([2]);
  releaseFailure();
  await expect(input).toBeEnabled();
  await expect(input).toHaveValue("1");
  await expect(page.locator(".cart-count")).toHaveText("1");
  await input.fill("3.8");
  await input.press("Tab");
  await expect(input).toHaveValue("3");
  expect(updates).toEqual([2, 3]);
  await expect(page.locator(".cart-count")).toHaveText("3");
  await page.locator(".header-cart").hover();
  await expect(page.locator(".header-cart .cart-total")).toContainText("$195.00");
});
