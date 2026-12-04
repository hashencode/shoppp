import type { OrderAccess } from "@shoppp/contracts";
import type { InjectionKey } from "vue";

const ORDER_ACCESS_KEY = "shoppp.current-order-access";
const ORDER_RETURN_VISIT_PREFIX = "shoppp.order-return-visit.";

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
  readonly token: string;
}

export function storeOrderAccess(value: StoredOrderAccess): void {
  sessionStorage.setItem(ORDER_ACCESS_KEY, JSON.stringify(value));
}

export function readOrderAccess(): StoredOrderAccess | null {
  const value = sessionStorage.getItem(ORDER_ACCESS_KEY);
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Partial<StoredOrderAccess>;
    if (
      typeof parsed.attemptId !== "string" ||
      typeof parsed.token !== "string" ||
      !/^[A-Za-z0-9_-]{40,160}$/.test(parsed.token)
    ) {
      return null;
    }
    return { attemptId: parsed.attemptId, token: parsed.token };
  } catch {
    return null;
  }
}

export function markPaymentReturnVisit(attemptId: string): boolean {
  const key = `${ORDER_RETURN_VISIT_PREFIX}${attemptId}`;
  const duplicate = sessionStorage.getItem(key) === "1";
  if (!duplicate) sessionStorage.setItem(key, "1");
  return duplicate;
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
  if (access.status === "paid") return "Payment confirmed";
  if (access.status === "failed") return "Payment was not completed";
  if (access.status === "expired") return "Payment session expired";
  return "Payment confirmation is pending";
}

export const checkoutReturnCartRefreshKey = Symbol("checkout-return-cart-refresh") as InjectionKey<
  () => Promise<void>
>;
