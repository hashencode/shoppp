import type { OrderAccess } from "@shoppp/contracts";
import type { InjectionKey } from "vue";

const ORDER_ACCESS_KEY = "shoppp.current-order-access";
const ORDER_ACCESS_MAP_KEY = "shoppp.order-access-by-session";
const ORDER_RETURN_VISIT_PREFIX = "shoppp.order-return-visit.";
const MAX_STORED_SESSIONS = 10;

export const PAYMENT_RETURN_POLL_DELAYS_MS = [0, 700, 1_500, 3_000, 5_000] as const;

export type PaymentReturnKind =
  "canceled" | "confirmed" | "duplicate" | "expired" | "failed" | "invalid" | "pending" | "retry";

export interface PaymentReturnState {
  readonly announcement?: string;
  readonly cartDisposition: "preserve" | "refresh";
  readonly focusTarget: "heading";
  readonly kind: PaymentReturnKind;
}

export interface ResolvePaymentReturnStateInput {
  readonly access?: OrderAccess;
  readonly duplicateReturn?: boolean;
  readonly requestFailed?: boolean;
  readonly returnIntent?: "canceled" | "success";
}

export interface StoredOrderAccess {
  readonly attemptId: string;
  readonly checkoutUrl?: string;
  readonly providerSessionId?: string;
  readonly token: string;
}

function extractProviderSessionId(value: StoredOrderAccess): string | undefined {
  if (value.providerSessionId && /^cs_[A-Za-z0-9_]+$/.test(value.providerSessionId)) {
    return value.providerSessionId;
  }
  if (!value.checkoutUrl) return undefined;
  const match = value.checkoutUrl.match(/\b(cs_[A-Za-z0-9_]+)\b/);
  return match?.[1];
}

function isValidStoredEntry(parsed: Partial<StoredOrderAccess> | null): parsed is StoredOrderAccess {
  return Boolean(
    parsed &&
      typeof parsed.attemptId === "string" &&
      typeof parsed.token === "string" &&
      /^[A-Za-z0-9_-]{40,160}$/.test(parsed.token),
  );
}

function readOrderAccessMap(): Record<string, StoredOrderAccess> {
  try {
    const raw = sessionStorage.getItem(ORDER_ACCESS_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<StoredOrderAccess>>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const valid: Record<string, StoredOrderAccess> = {};
    for (const [key, entry] of Object.entries(parsed)) {
      if (isValidStoredEntry(entry)) {
        valid[key] = {
          attemptId: entry.attemptId,
          ...(entry.providerSessionId ? { providerSessionId: entry.providerSessionId } : {}),
          token: entry.token,
        };
      }
    }
    return valid;
  } catch {
    return {};
  }
}

export function storeOrderAccess(value: StoredOrderAccess): void {
  const providerSessionId = extractProviderSessionId(value);
  const record: StoredOrderAccess = {
    attemptId: value.attemptId,
    ...(providerSessionId ? { providerSessionId } : {}),
    token: value.token,
  };
  try {
    sessionStorage.setItem(ORDER_ACCESS_KEY, JSON.stringify(record));
    if (providerSessionId) {
      const existing = readOrderAccessMap();
      delete existing[providerSessionId];
      existing[providerSessionId] = record;
      const entries = Object.entries(existing).slice(-MAX_STORED_SESSIONS);
      sessionStorage.setItem(ORDER_ACCESS_MAP_KEY, JSON.stringify(Object.fromEntries(entries)));
    }
  } catch {
    // Web Storage may be unavailable in strict privacy contexts.
  }
}

export function readOrderAccess(sessionId?: string): StoredOrderAccess | null {
  try {
    const normalizedSessionId = sessionId?.trim() || undefined;
    if (normalizedSessionId) {
      const map = readOrderAccessMap();
      const matched = map[normalizedSessionId];
      if (matched) return matched;
      const currentRaw = sessionStorage.getItem(ORDER_ACCESS_KEY);
      if (!currentRaw) return null;
      const current = JSON.parse(currentRaw) as Partial<StoredOrderAccess>;
      if (!isValidStoredEntry(current)) return null;
      if (
        (current.providerSessionId && current.providerSessionId !== normalizedSessionId) ||
        Object.keys(map).length > 0
      ) {
        return null;
      }
      return { attemptId: current.attemptId, token: current.token };
    }
    const value = sessionStorage.getItem(ORDER_ACCESS_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<StoredOrderAccess>;
    if (!isValidStoredEntry(parsed)) return null;
    return {
      attemptId: parsed.attemptId,
      ...(parsed.providerSessionId ? { providerSessionId: parsed.providerSessionId } : {}),
      token: parsed.token,
    };
  } catch {
    return null;
  }
}

export function markPaymentReturnVisit(attemptId: string): boolean {
  try {
    const key = `${ORDER_RETURN_VISIT_PREFIX}${attemptId}`;
    const duplicate = sessionStorage.getItem(key) === "1";
    if (!duplicate) sessionStorage.setItem(key, "1");
    return duplicate;
  } catch {
    return false;
  }
}

export function resolvePaymentReturnState(
  input: ResolvePaymentReturnStateInput,
): PaymentReturnState {
  if (input.requestFailed) {
    return {
      announcement: "Check your connection and try again.",
      cartDisposition: "preserve",
      focusTarget: "heading",
      kind: "retry",
    };
  }
  if (!input.access) {
    return {
      announcement: "Open this page in the browser you used at checkout.",
      cartDisposition: "preserve",
      focusTarget: "heading",
      kind: "invalid",
    };
  }
  if (input.duplicateReturn) {
    return {
      announcement: input.access.status === "paid" ? undefined : orderAccessMessage(input.access),
      cartDisposition: input.access.status === "paid" ? "refresh" : "preserve",
      focusTarget: "heading",
      kind: "duplicate",
    };
  }
  if (input.access.status === "paid") {
    return {
      cartDisposition: "refresh",
      focusTarget: "heading",
      kind: "confirmed",
    };
  }
  if (input.access.status === "expired") {
    return {
      announcement: "Your items are still in your bag.",
      cartDisposition: "preserve",
      focusTarget: "heading",
      kind: "expired",
    };
  }
  if (input.access.status === "failed") {
    return {
      announcement: "Your items are still in your bag.",
      cartDisposition: "preserve",
      focusTarget: "heading",
      kind: "failed",
    };
  }
  if (input.returnIntent === "canceled") {
    return {
      announcement: "Your items are still in your bag.",
      cartDisposition: "preserve",
      focusTarget: "heading",
      kind: "canceled",
    };
  }
  return {
    announcement: "Check again in a moment.",
    cartDisposition: "preserve",
    focusTarget: "heading",
    kind: "pending",
  };
}

export function orderAccessMessage(access: OrderAccess): string {
  if (access.status === "paid") {
    const { fulfillmentStatus, orderStatus, paymentStatus } = access.order;
    if (orderStatus === "canceled" || paymentStatus === "canceled") return "Order canceled";
    if (paymentStatus === "refunded") return "Order refunded";
    if (paymentStatus === "partially_refunded") return "Order partially refunded";
    if (fulfillmentStatus === "delivered") return "Order delivered";
    if (fulfillmentStatus === "shipped") return "Order shipped";
    if (fulfillmentStatus === "packed") return "Order packed";
    if (fulfillmentStatus === "picking") return "Order being prepared";
    return "Payment confirmed";
  }
  if (access.status === "failed") return "Payment was not completed";
  if (access.status === "expired") return "Payment session expired";
  return "Payment confirmation is pending";
}

export function orderStatusFacts(order: Extract<OrderAccess, { status: "paid" }>["order"]): {
  fulfillment: string;
  payment: string;
} {
  const paymentLabels: Record<typeof order.paymentStatus, string> = {
    authorized: "Authorized",
    canceled: "Canceled",
    failed: "Failed",
    paid: "Paid",
    partially_refunded: "Partially refunded",
    pending: "Pending",
    refunded: "Refunded",
  };
  const fulfillmentLabels: Record<typeof order.fulfillmentStatus, string> = {
    canceled: "Canceled",
    delivered: "Delivered",
    packed: "Packed",
    picking: "Preparing",
    shipped: "Shipped",
    unfulfilled: "Unfulfilled",
  };
  return {
    fulfillment: fulfillmentLabels[order.fulfillmentStatus],
    payment: paymentLabels[order.paymentStatus],
  };
}

export function shouldRotateCheckoutIdempotencyKey(cause: unknown): boolean {
  if (typeof cause !== "object" || cause === null) return false;
  const response = cause as {
    data?: { error?: { code?: string } };
    status?: number;
    statusCode?: number;
  };
  const status = response.status ?? response.statusCode;
  if (typeof status !== "number" || status < 400) return false;
  if (status === 409 && response.data?.error?.code === "idempotency_in_progress") {
    return false;
  }
  return true;
}

export const checkoutReturnCartRefreshKey = Symbol("checkout-return-cart-refresh") as InjectionKey<
  () => Promise<void>
>;
