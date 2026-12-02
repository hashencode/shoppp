import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, test } from "vitest";

import { seedLaunchFixture } from "../../../../packages/db/seed/apply";
import { createApp } from "../../src/http/app";
import { ADMIN_ROLE_IDS, seedHumanAdmin, seedServiceAdmin } from "../fixtures/admin-iam";

function appFor(subject: string) {
  return createApp({
    testIdentityVerifier: async () => ({
      email: `${subject}@example.test`,
      principalKind: "human",
      subject,
    }),
  });
}

function request(path: string, init: RequestInit = {}) {
  return new Request(`https://api.example.test${path}`, {
    ...init,
    headers: {
      "X-Test-Admin-Identity": "test-token",
      "Content-Type": "application/json",
      Origin: "https://admin.example.test",
      "Sec-Fetch-Site": "same-origin",
      ...init.headers,
    },
  });
}

describe("admin inventory adjustments", () => {
  beforeEach(async () => {
    await seedLaunchFixture(env.DB);
    await env.DB.prepare(
      `UPDATE inventory_items
          SET on_hand_quantity = 1, reserved_quantity = 0, oversell_limit = 0
        WHERE variant_id = 'var_fixture_0001' AND warehouse_id = 'wh_primary'`,
    ).run();
    await seedHumanAdmin(env.DB, {
      email: "inventory-operator@example.test",
      id: "admin-inventory-operator",
      roleId: ADMIN_ROLE_IDS.operations,
      subject: "inventory-operator",
    });
    await seedHumanAdmin(env.DB, {
      email: "inventory-viewer@example.test",
      id: "admin-inventory-viewer",
      roleId: ADMIN_ROLE_IDS.support,
      subject: "inventory-viewer",
    });
  });

  test("uses published product names for inventory search, totals and ordering while a successor is in draft", async () => {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO product_revisions
           (id, product_id, base_product_version, status, content_json, created_by, created_at, updated_at, published_at)
         VALUES ('rev_inventory_live', 'prd_fixture_0001', 1, 'published', '{"name":"Zipped tote"}',
                   'operator', '2026-11-01', '2026-11-01', '2026-11-01'),
                ('rev_inventory_draft', 'prd_fixture_0001', 1, 'draft', '{"name":"Unreleased tote"}',
                   'operator', '2026-11-02', '2026-11-02', NULL)`,
      ),
      env.DB.prepare(
        `INSERT INTO products (id, slug, name, status, created_at, updated_at)
         VALUES ('prd_mid', 'mid', 'Middle tote', 'draft', '2026-11-01', '2026-11-01')`,
      ),
      env.DB.prepare(
        `INSERT INTO product_variants
           (id, product_id, sku, title, weight_grams, status, created_at, updated_at)
         VALUES ('var_mid', 'prd_mid', 'MID-1', 'Standard', 120, 'active', '2026-11-01', '2026-11-01')`,
      ),
      env.DB.prepare(
        `INSERT INTO inventory_items (variant_id, warehouse_id, updated_at)
         VALUES ('var_mid', 'wh_primary', '2026-11-01')`,
      ),
    ]);
    const app = appFor("inventory-operator");
    const list = async (params: string) => {
      const response = await app.fetch(request(`/admin/inventory?${params}`), env);
      expect(response.status).toBe(200);
      return response.json();
    };
    expect(await list("query=tote&pageSize=1")).toMatchObject({
      data: [{ productName: "Middle tote" }],
      meta: { total: 2 },
    });
    expect(await list("query=tote&pageSize=1&page=2")).toMatchObject({
      data: [{ productName: "Zipped tote", sku: "FIX-0001-1", warehouseId: "wh_primary" }],
      meta: { total: 2 },
    });
    for (const query of ["Unreleased", "Fixture"]) {
      expect(await list(`query=${query}`)).toMatchObject({ data: [], meta: { total: 0 } });
    }
  });

  test("requires adjustment permission and a reason", async () => {
    const denied = await appFor("inventory-viewer").fetch(
      request("/admin/inventory/var_fixture_0001/wh_primary/adjustments", {
        body: JSON.stringify({ quantityDelta: 1, reason: "Cycle count correction" }),
        headers: { "Idempotency-Key": "inventory-denied-0001" },
        method: "POST",
      }),
      env,
    );
    expect(denied.status).toBe(403);

    const invalid = await appFor("inventory-operator").fetch(
      request("/admin/inventory/var_fixture_0001/wh_primary/adjustments", {
        body: JSON.stringify({ quantityDelta: 1, reason: "" }),
        headers: { "Idempotency-Key": "inventory-invalid-0001" },
        method: "POST",
      }),
      env,
    );
    expect(invalid.status).toBe(422);
  });

  test("applies idempotent adjustments and exposes reconcilable append-only history", async () => {
    const app = appFor("inventory-operator");
    const adjustmentRequest = () =>
      request("/admin/inventory/var_fixture_0001/wh_primary/adjustments", {
        body: JSON.stringify({ quantityDelta: 2, reason: "Cycle count correction" }),
        headers: { "Idempotency-Key": "inventory-adjust-0001" },
        method: "POST",
      });
    const first = await app.fetch(adjustmentRequest(), env);
    const replay = await app.fetch(adjustmentRequest(), env);
    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(await replay.text()).toBe(await first.text());

    const list = await app.fetch(request("/admin/inventory?query=FIX-0001-1"), env);
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({
      data: [
        {
          adjusted: 2,
          available: 3,
          onHand: 3,
          reserved: 0,
          sku: "FIX-0001-1",
        },
      ],
      meta: { total: 1 },
    });

    const detail = await app.fetch(request("/admin/inventory/var_fixture_0001/wh_primary"), env);
    const detailBody = (await detail.json()) as {
      data: { history: Record<string, unknown>[]; position: Record<string, unknown> };
    };
    expect(detailBody.data.position).toMatchObject({ available: 3, onHand: 3, reserved: 0 });
    expect(detailBody.data.history).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actor_name: "inventory-operator",
          quantity_delta: 2,
          reason: "Cycle count correction",
          reference_type: "manual_adjustment",
        }),
      ]),
    );
    expect(
      (
        await env.DB.prepare(
          "SELECT COUNT(*) AS count FROM stock_ledger_entries WHERE reference_type = 'manual_adjustment'",
        ).first<{ count: number }>()
      )?.count,
    ).toBe(1);
    await expect(
      env.DB.prepare(
        "UPDATE stock_ledger_entries SET reason = 'rewritten' WHERE reference_type = 'manual_adjustment'",
      ).run(),
    ).rejects.toThrow("append_only_stock_ledger");
  });

  test("rejects a negative adjustment that would violate stock conservation", async () => {
    const response = await appFor("inventory-operator").fetch(
      request("/admin/inventory/var_fixture_0001/wh_primary/adjustments", {
        body: JSON.stringify({ quantityDelta: -2, reason: "Damaged stock removal" }),
        headers: { "Idempotency-Key": "inventory-negative-0001" },
        method: "POST",
      }),
      env,
    );
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: { code: "inventory_adjustment_invalid" },
    });
  });

  test("attributes an authorized service adjustment to a machine actor", async () => {
    await seedServiceAdmin(env.DB, {
      id: "service-inventory-automation",
      roleId: ADMIN_ROLE_IDS.operations,
      subject: "inventory-automation",
    });
    const app = createApp({
      testIdentityVerifier: async () => ({
        principalKind: "service",
        serviceName: "inventory-automation",
        subject: "inventory-automation",
      }),
    });
    const response = await app.fetch(
      request("/admin/inventory/var_fixture_0001/wh_primary/adjustments", {
        body: JSON.stringify({ quantityDelta: 1, reason: "Automated reconciliation" }),
        headers: { "Idempotency-Key": "inventory-service-adjust-0001" },
        method: "POST",
      }),
      env,
    );
    expect(response.status).toBe(201);
    expect(
      await env.DB.prepare(
        "SELECT actor_id, actor_type FROM audit_events WHERE action = 'inventory.adjust' AND reason = ?",
      )
        .bind("Automated reconciliation")
        .first(),
    ).toEqual({ actor_id: "service-inventory-automation", actor_type: "machine" });
  });
});
