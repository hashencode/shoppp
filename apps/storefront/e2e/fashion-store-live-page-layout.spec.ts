import { expect, test } from "@playwright/test";

for (const width of [375, 992]) {
  test(`page headings clear the Fashion Store navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    for (const [path, selector] of [
      ["/pages/released-story", "[data-fashion-store-released-content] h1"],
      ["/magazine/released-notes", ".released-content__eyebrow"],
      ["/policies/privacy", "#storefront-policy-main > .eyebrow"],
      ["/checkout/complete", "#storefront-checkout-status-main > .eyebrow"],
      ["/orders/access", "#storefront-order-main > .eyebrow"],
    ] as const) {
      await page.goto(path);
      const nav = page.locator("[data-fashion-store-header] > nav");
      const text = page.locator(selector);
      await expect(text).toBeVisible();
      const headerBottom = await nav.evaluate((el) => el.getBoundingClientRect().bottom);
      const textTop = await text.evaluate((el) => el.getBoundingClientRect().top);
      expect(textTop, path).toBeGreaterThan(headerBottom);
    }
  });
}
