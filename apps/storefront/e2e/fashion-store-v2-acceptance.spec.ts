import { expect, test } from "@playwright/test";

import { orderAccessToken, paidOrderAccess, shippingAddress } from "./support/guest-order";

const cartToken = "opaque_v2_acceptance_token_123456789012345";

function makeCart(overrides: Record<string, unknown> = {}) {
  return {
    adjustments: [],
    canCheckout: true,
    currency: "USD",
    expiresAt: "2026-12-31T00:00:00.000Z",
    id: "cart_01J0000000000000000000000",
    lines: [
      {
        availableQuantity: 5,
        lineTotal: { amount: 6_500, currency: "USD" },
        productName: "Relaxed corduroy shirt",
        quantity: 1,
        unitPrice: { amount: 6_500, currency: "USD" },
        variantId: "var_01J00000000000000000000000",
        variantName: "Green / XL",
      },
    ],
    selectedShippingMethodId: "ship_01J000000000000000000000",
    shippingAddress,
    shippingMethods: [
      {
        amount: 700,
        currency: "USD",
        id: "ship_01J000000000000000000000",
        name: "Tracked standard",
      },
    ],
    totals: {
      discountTotal: 0,
      grandTotal: 7_200,
      shippingTotal: 700,
      subtotal: 6_500,
      taxTotal: 0,
    },
    ...overrides,
  };
}

test.describe("Fashion Store V2 browser acceptance", () => {
  test("renders core V2 pages without horizontal overflow across 375/768/1440 and keeps single main landmark", async ({
    page,
  }) => {
    await page.addInitScript(
      ({ token }) => localStorage.setItem("shoppp.guest-cart-token", token),
      { token: cartToken },
    );
    await page.route("**/api/**", async (route) => {
      const path = new URL(route.request().url()).pathname.replace(/^\/api/, "");
      if (path === "/platform/config") {
        await route.fulfill({
          contentType: "application/json",
          json: { data: { turnstile: { required: false, siteKey: null } } },
        });
        return;
      }
      if (path === "/cart") {
        await route.fulfill({ contentType: "application/json", json: { data: makeCart() } });
        return;
      }
      await route.fulfill({ contentType: "application/json", json: { data: {} } });
    });

    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      for (const routePath of [
        "/",
        "/shop",
        "/cart",
        "/checkout",
        "/checkout/complete",
        "/orders/access",
      ]) {
        await page.goto(routePath, { waitUntil: "domcontentloaded" });
        await expect(page.locator("main")).toHaveCount(1);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `${routePath} at ${width}px`).toBeLessThanOrEqual(1);
      }
    }

    await page.goto("/checkout/complete", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#storefront-checkout-status-main")).toHaveAttribute(
      "data-sf-redesign",
      "v2",
    );
    await page.goto("/orders/access", { waitUntil: "domcontentloaded" });
    await expect(page.locator("#storefront-order-main")).toHaveAttribute("data-sf-redesign", "v2");
  });

  test("omits fake free-shipping bar and displays cart adjustments blocking checkout", async ({
    page,
  }) => {
    await page.addInitScript(
      ({ token }) => localStorage.setItem("shoppp.guest-cart-token", token),
      { token: cartToken },
    );
    await page.route("**/api/**", async (route) => {
      const path = new URL(route.request().url()).pathname.replace(/^\/api/, "");
      if (path === "/cart") {
        await route.fulfill({
          contentType: "application/json",
          json: {
            data: makeCart({
              adjustments: [
                {
                  code: "availability_changed",
                  key: "availability_changed:var_01J00000000000000000000000",
                  message: "Only 0 units are currently available.",
                  requiresAcknowledgement: false,
                  variantId: "var_01J00000000000000000000000",
                },
              ],
              canCheckout: false,
            }),
          },
        });
        return;
      }
      await route.fulfill({ contentType: "application/json", json: { data: {} } });
    });

    await page.goto("/cart", { waitUntil: "networkidle" });
    await expect(page.getByText("Only 0 units are currently available.")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Update unavailable items to checkout" }),
    ).toBeDisabled();
    await expect(page.getByText(/Complimentary standard shipping/i)).toHaveCount(0);

    await page.goto("/about", { waitUntil: "networkidle" });
    await expect(page.getByText(/Northline Apparel Studio/i)).toHaveCount(0);
  });

  test("shop filter drawer restores focus on Escape and handles live availability failure", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 844 });
    let failAvailability = true;
    await page.route("**/api/**", async (route) => {
      const path = new URL(route.request().url()).pathname.replace(/^\/api/, "");
      if (path === "/catalog/products/available") {
        if (failAvailability) {
          await route.fulfill({
            status: 500,
            contentType: "application/json",
            json: { error: { code: "internal_error", message: "Unavailable" } },
          });
          return;
        }
        await route.fulfill({
          contentType: "application/json",
          json: { data: { currency: "USD", variants: [] } },
        });
        return;
      }
      await route.fulfill({ contentType: "application/json", json: { data: {} } });
    });

    await page.goto("/shop", { waitUntil: "networkidle" });
    const trigger = page.getByRole("button", { name: /Filters/i });
    if (await trigger.isVisible()) {
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "Filter products" });
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
    }

    await page.getByLabel("Sort products").selectOption("price-asc");
    await expect(page.getByText("Could not load live filter availability right now.")).toBeVisible();
    await expect(page.locator(".sf-result-count")).toHaveCount(0);

    failAvailability = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("Could not load live filter availability right now.")).toHaveCount(0);
  });

  test("checkout collapses mobile summary, clears stale shipping on address edit, and rotates key after 503", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 844 });
    await page.addInitScript(
      ({ token }) => localStorage.setItem("shoppp.guest-cart-token", token),
      { token: cartToken },
    );
    const shippingRequests: Array<Record<string, unknown>> = [];
    const checkoutKeys: string[] = [];
    let currentCart = makeCart();

    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname.replace(/^\/api/, "");
      if (path === "/platform/config") {
        await route.fulfill({
          contentType: "application/json",
          json: { data: { turnstile: { required: false, siteKey: null } } },
        });
        return;
      }
      if (path === "/cart") {
        await route.fulfill({ contentType: "application/json", json: { data: currentCart } });
        return;
      }
      if (path === "/cart/shipping" && request.method() === "PUT") {
        const body = request.postDataJSON() as Record<string, unknown>;
        shippingRequests.push(body);
        currentCart = makeCart({
          shippingAddress: body.shippingAddress,
        });
        await route.fulfill({ contentType: "application/json", json: { data: currentCart } });
        return;
      }
      if (path === "/checkout/sessions" && request.method() === "POST") {
        const key = request.headers()["idempotency-key"] ?? "";
        checkoutKeys.push(key);
        if (checkoutKeys.length === 1) {
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            json: {
              error: {
                code: "stripe_unreachable",
                message: "The payment provider could not be reached.",
              },
            },
          });
          return;
        }
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          json: {
            data: {
              attemptId: "chk_01J00000000000000000000000",
              checkoutUrl: `${new URL(request.url()).origin}/checkout/complete?session_id=cs_v2_retry`,
              expiresAt: "2026-12-31T00:00:00.000Z",
              orderAccessToken,
              status: "payment_pending",
            },
          },
        });
        return;
      }
      if (path === `/orders/${orderAccessToken}`) {
        await route.fulfill({
          contentType: "application/json",
          json: { data: paidOrderAccess() },
        });
        return;
      }
      await route.fulfill({ contentType: "application/json", json: { data: {} } });
    });

    await page.goto("/checkout", { waitUntil: "networkidle" });
    const summaryToggle = page.getByRole("button", { name: /Show details/i });
    await expect(summaryToggle).toBeVisible();
    await expect(summaryToggle).toHaveAttribute("aria-expanded", "false");

    await page.getByLabel("Email address").fill("ada@example.test");
    await page.getByLabel("City").fill("Seattle");
    await expect.poll(() => shippingRequests.length).toBeGreaterThanOrEqual(1);
    expect(shippingRequests.at(-1)?.shippingMethodId).toBeUndefined();

    await page.getByRole("checkbox").check();
    const payButton = page.getByRole("button", { name: /Continue to payment.*\$72\.00/ });
    await expect(payButton).toBeEnabled();

    await payButton.click();
    await expect(page.getByText("The payment provider could not be reached.")).toBeVisible();
    await expect(payButton).toBeEnabled();

    await payButton.click();
    await page.waitForURL(/\/checkout\/complete\?session_id=cs_v2_retry/);
    expect(checkoutKeys).toHaveLength(2);
    expect(checkoutKeys[1]).not.toBe(checkoutKeys[0]);
  });

  test("order page renders real refunded and shipped statuses plus address line2", async ({
    page,
  }) => {
    const base = paidOrderAccess();
    await page.route("**/api/**", async (route) => {
      const path = new URL(route.request().url()).pathname.replace(/^\/api/, "");
      if (path === `/orders/${orderAccessToken}`) {
        await route.fulfill({
          contentType: "application/json",
          json: {
            data: {
              ...base,
              order: {
                ...base.order,
                fulfillmentStatus: "shipped",
                paymentStatus: "partially_refunded",
                shippingAddress: { ...base.order.shippingAddress, line2: "Suite 4B" },
              },
            },
          },
        });
        return;
      }
      await route.fulfill({ contentType: "application/json", json: { data: {} } });
    });

    await page.goto(`/orders/${orderAccessToken}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: "Order partially refunded" })).toBeVisible();
    await expect(page.getByText("Payment: Partially refunded · Fulfillment: Shipped")).toBeVisible();
    await expect(page.getByText("Suite 4B")).toBeVisible();
  });
});
