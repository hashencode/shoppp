import { expect, type Page } from "@playwright/test";
import type { FormalPublicationContext } from "./formal-publication-context";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function beginFormalPublicationPurchase(
  page: Page,
  input: Pick<FormalPublicationContext, "product" | "variant"> & {
    canonicalOrigin: string;
    buyerEmail: string;
    baseUrl?: string;
  },
): Promise<void> {
  const { product, variant } = input;
  await page.goto(`${input.baseUrl ?? ""}/products/${product.slug}`, {
    waitUntil: "networkidle",
  });
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `${input.canonicalOrigin}/products/${product.slug}`,
  );
  const liveProduct = page.locator("[data-sf-product-v2][data-runtime-status='ready']");
  await liveProduct.waitFor();
  const title = liveProduct.getByRole("heading", { level: 1, name: product.name, exact: true });
  await expect(title).toBeVisible();
  const cookies = page.getByRole("button", { name: "Allow cookies" });
  if (await cookies.isVisible()) await cookies.click();
  let focusStart = liveProduct
    .getByRole("group", { name: "Quantity", exact: true })
    .getByRole("button", { name: "Increase quantity", exact: true });
  for (const [option, value] of Object.entries(variant.optionValues)) {
    const optionPattern = new RegExp(
      `^${escapeRegExp(option)}:\\s*${escapeRegExp(value)}$`,
      "i",
    );
    focusStart = liveProduct.getByRole("button", { name: optionPattern });
    await focusStart.click();
    await expect(focusStart).toHaveAttribute("aria-pressed", "true");
  }
  const add = liveProduct.locator("[data-sf-add-to-bag]");
  await expect(add).toBeEnabled();
  await focusStart.focus();
  for (
    let step = 0;
    step < 12 && !(await add.evaluate((element) => element === document.activeElement));
    step++
  )
    await page.keyboard.press("Tab");
  await expect(add).toBeFocused();
  await page.keyboard.press("Enter");
  const bagDrawer = page.locator("[data-sf-bag-drawer]");
  await expect(bagDrawer).toBeVisible();
  await expect(bagDrawer).toContainText(product.name);
  await expect(page).toHaveURL(new RegExp(`/products/${product.slug}$`));
  await bagDrawer.getByRole("link", { name: "View bag", exact: true }).click();
  const cartPage = page.locator("[data-sf-cart-v2][data-runtime-status='ready']");
  await cartPage.waitFor();
  await cartPage.getByRole("link", { name: "Checkout", exact: true }).click();
  const checkout = page.locator("[data-sf-checkout-v2][data-runtime-status='ready']");
  await checkout.waitFor();
  await checkout.getByLabel("Email address", { exact: true }).fill(input.buyerEmail);
  await checkout.getByLabel("Name", { exact: true }).fill("Release Buyer");
  await checkout.getByLabel("Address", { exact: true }).fill("100 Market Street");
  await checkout.getByLabel("City", { exact: true }).fill("San Francisco");
  await checkout.getByLabel("Country", { exact: true }).selectOption("US");
  await checkout.getByLabel("State", { exact: true }).fill("CA");
  await checkout.getByLabel("Postal code", { exact: true }).fill("94105");
  await expect(checkout.locator('input[name="shipping-method"]').first()).toBeChecked({
    timeout: 60_000,
  });
  const terms = checkout.getByRole("checkbox", { name: /I agree to the terms of service/i });
  await terms.check();
  await expect(terms).toBeChecked();
  const placeOrder = checkout.getByRole("button", {
    name: "Continue to payment",
    exact: true,
  });
  await expect(placeOrder).toBeEnabled({ timeout: 60_000 });
  await placeOrder.click();
}
