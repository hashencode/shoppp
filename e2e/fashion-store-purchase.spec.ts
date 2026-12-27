import {
  expect,
  test,
  type APIRequestContext,
  type APIResponse,
  type Page,
} from "@playwright/test";
import { requiredEnvironment } from "./support";

const phase = process.env.FASHION_U12_PHASE;

async function requireSuccessfulSettlement(response: APIResponse): Promise<void> {
  if (response.ok()) return;
  const payload = (await response.json().catch(() => null)) as {
    error?: { code?: unknown };
  } | null;
  const providerCode = payload?.error?.code;
  const code =
    typeof providerCode === "string" && /^[a-z0-9_]{1,120}$/.test(providerCode)
      ? providerCode
      : `http_${response.status()}`;
  throw new Error(`Fashion staging settlement failed: ${code}`);
}

async function authorizePrivatePreview(page: Page): Promise<void> {
  const authorityOrigin = requiredEnvironment("FASHION_U12_API_ORIGIN");
  const previewOrigin = requiredEnvironment("STOREFRONT_E2E_BASE_URL");
  const handoffOrigin = requiredEnvironment("FASHION_U12_HANDOFF_ORIGIN");
  const snapshotId = requiredEnvironment("FASHION_U12_SNAPSHOT_ID");
  const catalogReleaseId = requiredEnvironment("FASHION_U12_CATALOG_RELEASE_ID");
  const serviceToken = requiredEnvironment("FASHION_U13_SERVICE_TOKEN");
  const grant = await page.request.post(
    `${authorityOrigin}/admin/storefront-experiences/snapshots/${snapshotId}/grants`,
    {
      data: {
        catalogReleaseId,
        origin: previewOrigin,
        reason: `Fashion staging U12 ${requiredEnvironment("FASHION_U12_RUN_ID")}`,
      },
      headers: { Authorization: `Bearer ${serviceToken}` },
    },
  );
  expect(grant.ok()).toBe(true);
  const value = (await grant.json()) as { data?: { grant?: string; redeemUrl?: string } };
  expect(value.data?.redeemUrl).toBe(`${previewOrigin}/__preview/session`);
  expect(value.data?.grant).toMatch(/^[A-Za-z0-9_-]{32,256}$/);
  const redemption = await page.request.post(value.data!.redeemUrl!, {
    data: { grant: value.data!.grant },
    headers: { Origin: handoffOrigin },
    maxRedirects: 0,
  });
  expect(redemption.status()).toBe(303);
  expect(redemption.headers().location).toBe("/");
}

async function registerResource(
  request: APIRequestContext,
  resourceType: "cart" | "checkout_attempt",
  resourceId: string,
): Promise<void> {
  const response = await request.post(
    `${requiredEnvironment("FASHION_U12_API_ORIGIN")}/internal/testing/fashion-staging/runs/${requiredEnvironment("FASHION_U12_RUN_ID")}/resources`,
    {
      data: {
        owner: requiredEnvironment("FASHION_U12_OWNER"),
        resourceId,
        resourceType,
      },
      headers: {
        Authorization: `Bearer ${requiredEnvironment("FASHION_U12_ACCEPTANCE_TOKEN")}`,
      },
    },
  );
  expect(response.status()).toBe(204);
}

async function productById(page: Page, id: string): Promise<Record<string, unknown>> {
  const response = await page.request.get(
    `${requiredEnvironment("STOREFRONT_E2E_BASE_URL")}/api/catalog/products/by-id/${id}/live?currency=${requiredEnvironment("FASHION_U12_CURRENCY")}`,
  );
  expect(response.ok()).toBe(true);
  const payload = (await response.json()) as { data?: Record<string, unknown> };
  expect(payload.data?.id).toBe(id);
  return payload.data!;
}

function productString(product: Record<string, unknown>, field: "name" | "slug"): string {
  const value = product[field];
  if (typeof value !== "string" || !value) throw new Error(`Product ${field} is required`);
  return value;
}

async function openProduct(page: Page, product: Record<string, unknown>): Promise<void> {
  const slug = productString(product, "slug");
  await page.goto(`/products/${slug}`, { waitUntil: "networkidle" });
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    new RegExp(`/products/${slug}$`),
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function selectConfiguredOptions(page: Page): Promise<void> {
  const values = JSON.parse(requiredEnvironment("FASHION_U12_OPTION_VALUES")) as unknown;
  if (
    !Array.isArray(values) ||
    values.length < 1 ||
    values.some((value) => typeof value !== "string")
  ) {
    throw new Error("FASHION_U12_OPTION_VALUES must be a non-empty JSON string array");
  }
  const product = page.locator("[data-sf-product-v2][data-runtime-status='ready']");
  await product.waitFor();
  for (const value of values) {
    const option = product.getByRole("button", {
      name: new RegExp(`:\\s*${escapeRegExp(value)}$`),
    });
    await option.click();
    await expect(option).toHaveAttribute("aria-pressed", "true");
  }
}

test("Fashion staging completes the no-interception archetype and sandbox purchase journey", async ({
  page,
}) => {
  test.skip(phase !== "journey", "Runs only inside the locked destructive journey phase.");
  await authorizePrivatePreview(page);
  const single = await productById(
    page,
    requiredEnvironment("FASHION_U12_SINGLE_VARIANT_PRODUCT_ID"),
  );
  const multiple = await productById(
    page,
    requiredEnvironment("FASHION_U12_MULTI_VARIANT_PRODUCT_ID"),
  );
  const unavailable = await productById(
    page,
    requiredEnvironment("FASHION_U12_UNAVAILABLE_PRODUCT_ID"),
  );
  const variants = (product: Record<string, unknown>) =>
    product.variants as { available?: boolean }[];
  expect(variants(single)).toHaveLength(1);
  expect(variants(multiple).length).toBeGreaterThan(1);
  expect(variants(unavailable).every((variant) => variant.available === false)).toBe(true);

  const resourceRegistrations: Promise<void>[] = [];
  const commerceRequests: string[] = [];
  page.on("response", (response) => {
    const request = response.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/") || path === "/api/cart") {
      commerceRequests.push(`${request.method()} ${path}`);
    }
    if (!response.ok()) return;
    if (path === "/api/cart" && request.method() === "POST") {
      resourceRegistrations.push(
        response.json().then((payload: { data?: { cart?: { id?: string } } }) => {
          const id = payload.data?.cart?.id;
          if (!id) throw new Error("Cart creation returned no stable ID");
          return registerResource(page.request, "cart", id);
        }),
      );
    }
  });

  type CheckoutCapture = {
    payload: { data?: { attemptId?: string; checkoutUrl?: string } };
    status: number;
  };
  let resolveCheckoutPayload!: (capture: CheckoutCapture) => void;
  const checkoutPayloadPromise = new Promise<CheckoutCapture>((resolve) => {
    resolveCheckoutPayload = resolve;
  });
  await page.route("**/api/checkout/sessions", async (route) => {
    const response = await route.fetch();
    const body = await response.body();
    resolveCheckoutPayload({
      payload: JSON.parse(body.toString()) as CheckoutCapture["payload"],
      status: response.status(),
    });
    await route.fulfill({ body, response });
  });

  const slug = requiredEnvironment("FASHION_U12_PRODUCT_SLUG");
  const name = requiredEnvironment("FASHION_U12_PRODUCT_NAME");
  expect(productString(single, "slug")).toBe(slug);
  expect(productString(single, "name")).toBe(name);

  await openProduct(page, multiple);
  const cookies = page.getByRole("button", { name: "Allow cookies" });
  if (await cookies.isVisible()) await cookies.click();
  await selectConfiguredOptions(page);
  await expect(
    page.locator("[data-sf-product-v2][data-runtime-status='ready'] [data-sf-add-to-bag]"),
  ).toBeEnabled();

  await openProduct(page, unavailable);
  const unavailableProduct = page.locator("[data-sf-product-v2][data-runtime-status='ready']");
  await unavailableProduct.waitFor();
  const unavailableAdd = unavailableProduct.locator("[data-sf-add-to-bag]");
  await expect(unavailableAdd).toBeDisabled();
  await expect(unavailableAdd).toHaveText("Out of stock");

  await openProduct(page, single);
  const product = page.locator("[data-sf-product-v2][data-runtime-status='ready']");
  await product.waitFor();
  await product.locator("[data-sf-add-to-bag]").click();
  const bagDrawer = page.locator("[data-sf-bag-drawer]");
  await expect(bagDrawer).toBeVisible();
  await expect(bagDrawer).toContainText(name);
  await bagDrawer.getByRole("button", { name: `Remove ${name}`, exact: true }).click();
  await expect(bagDrawer).toContainText("Your bag is empty.");
  await bagDrawer.getByRole("button", { name: "Close bag", exact: true }).click();
  await expect(bagDrawer).toBeHidden();
  await expect(product.locator("[data-sf-add-to-bag]")).toBeEnabled();
  await product.locator("[data-sf-add-to-bag]").click();
  await expect(bagDrawer).toBeVisible();
  await bagDrawer.getByRole("link", { name: "View bag", exact: true }).click();

  const cartPage = page.locator("[data-sf-cart-v2][data-runtime-status='ready']");
  await cartPage.waitFor();
  await cartPage.getByRole("button", { name: `Increase ${name} quantity`, exact: true }).click();
  await expect(
    cartPage.getByRole("group", { name: `Quantity for ${name}`, exact: true }),
  ).toContainText("2");
  await cartPage.getByRole("button", { name: `Remove ${name}`, exact: true }).first().click();
  await expect(
    cartPage.getByRole("group", { name: `Quantity for ${name}`, exact: true }),
  ).toHaveCount(0);
  await page.goto(`/products/${slug}`, { waitUntil: "networkidle" });
  const reloadedProduct = page.locator("[data-sf-product-v2][data-runtime-status='ready']");
  await reloadedProduct.waitFor();
  await reloadedProduct.locator("[data-sf-add-to-bag]").click();
  await expect(bagDrawer).toBeVisible();
  await bagDrawer.getByRole("link", { name: "View bag", exact: true }).click();
  await cartPage.waitFor();
  await cartPage.getByRole("link", { name: "Checkout", exact: true }).click();

  const checkoutPage = page.locator("[data-sf-checkout-v2][data-runtime-status='ready']");
  await checkoutPage.waitFor();
  await checkoutPage.getByLabel("Email address", { exact: true }).fill("fashion-u12@example.test");
  await checkoutPage.getByLabel("Name", { exact: true }).fill("Ada Buyer");
  await checkoutPage.getByLabel("Address", { exact: true }).fill("100 Market Street");
  await checkoutPage.getByLabel("City", { exact: true }).fill("San Francisco");
  await checkoutPage.getByLabel("Country", { exact: true }).selectOption("US");
  await checkoutPage.getByLabel("State", { exact: true }).fill("CA");
  await checkoutPage.getByLabel("Postal code", { exact: true }).fill("94105");
  await expect(checkoutPage.locator('input[name="shipping-method"]').first()).toBeChecked({
    timeout: 60_000,
  });
  await checkoutPage.getByRole("checkbox", { name: /I agree to the terms of service/i }).check();
  const placeOrder = checkoutPage.getByRole("button", {
    name: "Continue to payment",
    exact: true,
  });
  await expect(placeOrder).toBeEnabled({ timeout: 60_000 });
  await placeOrder.click();

  const { payload: checkout, status: checkoutStatus } = await checkoutPayloadPromise;
  expect(checkoutStatus).toBe(201);
  expect(checkout.data?.attemptId).toMatch(/^chk_[A-Za-z0-9_]+$/);
  expect(checkout.data?.checkoutUrl).toMatch(/^https:\/\/checkout\.stripe\.com\//);
  resourceRegistrations.push(
    registerResource(page.request, "checkout_attempt", checkout.data!.attemptId!),
  );
  await Promise.all(resourceRegistrations);
  await page.waitForURL(/checkout\.stripe\.com/, { timeout: 60_000 });
  await expect(page.locator("body")).toContainText(name);
  await expect(page.locator("body")).toContainText("$129.00");
  const settlement = await page.request.post(
    `${requiredEnvironment("FASHION_U12_API_ORIGIN")}/internal/testing/fashion-staging/runs/${requiredEnvironment("FASHION_U12_RUN_ID")}/settle`,
    {
      data: {
        checkoutAttemptId: checkout.data!.attemptId!,
        owner: requiredEnvironment("FASHION_U12_OWNER"),
      },
      headers: {
        Authorization: `Bearer ${requiredEnvironment("FASHION_U12_ACCEPTANCE_TOKEN")}`,
      },
    },
  );
  await requireSuccessfulSettlement(settlement);
  const settlementPayload = (await settlement.json()) as { data?: { orderReference?: string } };
  expect(settlementPayload.data?.orderReference).toMatch(/^[A-Z]+-[A-Z0-9]+$/);
  await page.goto(
    new URL("/checkout/complete", requiredEnvironment("STOREFRONT_E2E_BASE_URL")).href,
    {
      waitUntil: "networkidle",
    },
  );
  await expect(page.getByRole("heading", { name: "Payment confirmed" })).toBeVisible({
    timeout: 120_000,
  });
  await expect(
    page.getByText(`Order reference: ${settlementPayload.data!.orderReference}.`),
  ).toBeVisible();
  expect(commerceRequests).toEqual(
    expect.arrayContaining([
      expect.stringMatching(/^POST \/api\/cart$/),
      expect.stringMatching(/^POST \/api\/cart\/lines$/),
      expect.stringMatching(/^POST \/api\/checkout\/sessions$/),
      expect.stringMatching(/^GET \/api\/orders\//),
    ]),
  );
});

test("Fashion staging cleanup leaves a fresh-session sellable postcondition", async ({ page }) => {
  test.skip(phase !== "postcondition", "Runs only after lifecycle cleanup completes.");
  await authorizePrivatePreview(page);
  const registrations: Promise<void>[] = [];
  page.on("response", (response) => {
    if (
      new URL(response.url()).pathname !== "/api/cart" ||
      response.request().method() !== "POST" ||
      !response.ok()
    ) {
      return;
    }
    registrations.push(
      response.json().then((payload: { data?: { cart?: { id?: string } } }) => {
        const id = payload.data?.cart?.id;
        if (!id) throw new Error("Postcondition cart creation returned no stable ID");
        return registerResource(page.request, "cart", id);
      }),
    );
  });
  const slug = requiredEnvironment("FASHION_U12_PRODUCT_SLUG");
  const name = requiredEnvironment("FASHION_U12_PRODUCT_NAME");
  await page.goto(`/products/${slug}`, { waitUntil: "networkidle" });
  const cookies = page.getByRole("button", { name: "Allow cookies" });
  if (await cookies.isVisible()) await cookies.click();
  const product = page.locator("[data-sf-product-v2][data-runtime-status='ready']");
  await product.waitFor();
  await expect(product.locator("[data-sf-add-to-bag]")).toBeEnabled();
  await product.locator("[data-sf-add-to-bag]").click();
  const bagDrawer = page.locator("[data-sf-bag-drawer]");
  await expect(bagDrawer).toBeVisible();
  await expect(bagDrawer).toContainText(name);
  await Promise.all(registrations);
});
