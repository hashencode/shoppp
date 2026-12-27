import { expect, test } from "@playwright/test";
import { accessHeaders, adminApiUrl, adminContext, requiredEnvironment } from "./support";

test("AE5: authorized operator fulfills and partially refunds the staged order", async ({
  browser,
  request,
}) => {
  const query = new URLSearchParams({
    fulfillmentStatus: "unfulfilled",
    pageSize: "1",
    paymentStatus: "paid",
    query: requiredEnvironment("E2E_BUYER_EMAIL"),
  });
  const orders = await request.get(adminApiUrl(`/admin/orders?${query}`), {
    headers: accessHeaders(),
  });
  expect(orders.ok()).toBeTruthy();
  const payload = (await orders.json()) as {
    data: Array<{ publicReference: string }>;
  };
  const reference = payload.data[0]?.publicReference;
  expect(reference).toBeTruthy();
  const context = await adminContext(browser);
  const page = await context.newPage();
  await page.goto(
    `${requiredEnvironment("ADMIN_E2E_BASE_URL")}/orders/${encodeURIComponent(reference!)}`,
  );

  await expect(page.getByRole("heading", { level: 1, name: reference! })).toBeVisible();
  await page.getByRole("button", { name: "Start picking" }).click();
  await page.getByRole("textbox", { name: "Reason" }).fill("Staging release fulfillment proof");
  await page.getByRole("button", { name: "Confirm operation" }).click();
  await expect(page.getByText("Picking", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Issue refund" }).click();
  await page.getByRole("spinbutton", { name: /Refund amount/ }).fill("0.01");
  await page.getByRole("textbox", { name: "Reason" }).fill("Staging release partial refund proof");
  await page.getByRole("button", { name: "Confirm operation" }).click();
  await expect(page.getByText("Partially refunded", { exact: true })).toBeVisible();
  await context.close();
});

test("AE6: prohibited operator is denied by the API boundary", async ({ request }) => {
  const reference = requiredEnvironment("E2E_ORDER_REFERENCE");
  const response = await request.post(adminApiUrl(`/admin/orders/${reference}/refunds`), {
    headers: {
      ...accessHeaders("prohibited"),
      "Content-Type": "application/json",
      "Idempotency-Key": `prohibited-refund-${reference}`,
    },
    data: { amount: 1, confirm: true, reason: "This operation must be denied" },
  });
  expect(response.status()).toBe(403);
});
