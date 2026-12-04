import { expect, test } from "@playwright/test";
import { orderAccessToken, paidOrderAccess } from "./support/guest-order";
import { readPublicValidationInput } from "./public-validation-input";

const validation = readPublicValidationInput();
if (!validation) throw new Error("Public browser proof requires an approved public build input.");
const { input, product, productPath, canonicalUrl } = validation;

test("generated public artifact retains the approved identity and Catalog bytes", async ({
  request,
}) => {
  const marker = await request.get("/__shoppp-release.json");
  expect(marker.status()).toBe(200);
  expect(await marker.json()).toEqual({
    schemaVersion: 1,
    sourceEnvironment: input.sourceEnvironment,
    identity: input.inputIdentity,
  });
  const catalog = await request.get("/__shoppp-catalog.json");
  expect(catalog.status()).toBe(200);
  expect(await catalog.text()).toBe(input.catalogManifestJson);
});

test(`${product.name} at ${productPath} has approved static content and canonical origin`, async ({
  page,
}) => {
  const response = await page.goto(productPath);
  expect(response?.status()).toBe(200);
  const title = page.getByRole("heading", { level: 1 });
  await expect(title).toHaveText(product.name);
  await expect(title).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", canonicalUrl);
  const structuredData = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(structuredData.map((value) => JSON.parse(value))).toContainEqual(
    expect.objectContaining({
      "@type": "Product",
      name: product.name,
      offers: expect.objectContaining({ url: canonicalUrl }),
    }),
  );
});

test("shop navigation hydrates the approved product route", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "no-js-desktop");
  const response = await page.goto("/shop");
  expect(response?.status()).toBe(200);
  const link = page.locator('[data-fashion-store-product-card] a[href^="/products/"]').first();
  const href = await link.getAttribute("href");
  const approved = input.catalogRelease.products.find(
    (item) => item.status === "published" && `/products/${item.slug}` === href,
  );
  if (!approved) throw new Error(`Shop card links outside the published catalog: ${href}`);
  await link.click();
  await expect(page).toHaveURL((url) => url.pathname.replace(/\/$/, "") === href);
  await expect(page.getByRole("heading", { level: 1, name: approved.name, exact: true })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    new URL(`/products/${approved.slug}`, input.catalogRelease.site.origin).href,
  );
});

test("unknown public routes return a branded, non-indexable 404 with home recovery", async ({
  page,
}) => {
  const storeName = input.catalogRelease.site.name;
  const response = await page.goto("/not-a-real-page");
  expect(response?.status()).toBe(404);
  await expect(page).toHaveTitle(`Page not found | ${storeName}`);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /^noindex,\s*nofollow$/,
  );
  await expect(
    page.getByRole("banner").getByRole("link", { name: storeName, exact: true }),
  ).toHaveAttribute("href", "/");
  await page.getByRole("link", { name: "Return home", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("banner").getByRole("link", { name: `${storeName} home` }),
  ).toBeVisible();
});

test("public transaction pages preserve no-JavaScript recovery without a hydration notice", async ({
  page,
}, testInfo) => {
  for (const [path, marker, heading, recoveryName, recoveryHref] of [
    ["/cart", "data-fashion-store-cart", "Shopping cart", "Browse the published catalog", "/shop"],
    ["/checkout", "data-fashion-store-checkout", "Checkout", "Return to bag", "/cart"],
  ]) {
    await page.goto(path!);
    const main = page.locator(`[${marker}]`);
    await expect(main.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    const notice = page.getByRole("region", { name: "JavaScript limitations" });
    if (testInfo.project.name === "no-js-desktop") {
      await expect(notice).toContainText("Shopping actions require JavaScript.");
      const recovery = main.getByRole("link", { name: recoveryName, exact: true });
      await expect(recovery).toBeVisible();
      await expect(recovery).toHaveAttribute("href", recoveryHref!);
      if (path === "/cart") {
        const buttons = main.getByRole("button");
        expect(await buttons.count()).toBeGreaterThan(0);
        for (const button of await buttons.all()) await expect(button).toBeDisabled();
      } else {
        await expect(main.getByRole("button", { name: "Continue to secure payment", exact: true })).toBeDisabled();
      }
    } else {
      await expect(notice).toHaveCount(0);
    }
  }
});

test("rechecks the pending guest order in place with one read-only request", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "no-js-desktop");
  const orderPath = `/orders/${orderAccessToken}`;
  const orderReads: string[] = [];
  let checkoutSessions = 0;
  let confirmPayment!: () => void;
  const paymentConfirmed = new Promise<void>((resolve) => {
    confirmPayment = resolve;
  });
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === `/api${orderPath}`) {
      orderReads.push(request.method());
      if (orderReads.length === 1) return route.fulfill({ json: { data: { status: "pending" } } });
      await paymentConfirmed;
      return route.fulfill({ json: { data: paidOrderAccess() } });
    }
    if (path === "/api/checkout/sessions") checkoutSessions += 1;
    return route.abort();
  });

  const response = await page.goto(orderPath);
  expect(response?.status()).toBe(200);
  const main = page.locator("#storefront-order-main");
  await expect(main.getByRole("heading", { name: "Payment confirmation is pending" })).toBeVisible();
  const checkAgain = main.getByRole("button", { name: "Check again" });
  try {
    await checkAgain.focus();
    await page.keyboard.press("Enter");
    const checking = main.getByRole("button", { name: "Checking…" });
    await expect(checking).toBeDisabled();
    await checking.evaluate((button: HTMLButtonElement) => button.click());
    await expect.poll(() => orderReads.length).toBe(2);
  } finally {
    confirmPayment();
  }
  const confirmed = main.getByRole("heading", { name: "Payment confirmed" });
  await expect(confirmed).toBeFocused();
  await expect(main.getByText("SHOPPP-ABC123")).toBeVisible();
  await expect(checkAgain).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe(orderPath);
  expect(orderReads).toEqual(["GET", "GET"]);
  expect(checkoutSessions).toBe(0);
});
