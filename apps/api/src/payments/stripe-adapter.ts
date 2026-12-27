import * as z from "zod";

import {
  PaymentProviderError,
  type CreateHostedSessionInput,
  type CreateRefundInput,
  type PaymentProvider,
  type ProviderRefund,
  type ProviderSession,
  type VerifiedProviderEvent,
} from "./port";

const stripeSessionSchema = z
  .object({
    amount_total: z.number().int().nonnegative().nullable(),
    client_reference_id: z.string().nullable(),
    created: z.number().int().nonnegative(),
    currency: z.string().nullable(),
    expires_at: z.number().int().positive(),
    id: z.string().min(1),
    metadata: z.record(z.string(), z.string()).optional(),
    payment_intent: z.string().nullable().optional(),
    payment_status: z.enum(["paid", "unpaid", "no_payment_required"]),
    status: z.enum(["open", "complete", "expired"]).nullable(),
    url: z.string().url().nullable().optional(),
  })
  .passthrough();
const stripeEventSchema = z
  .object({
    created: z.number().int().nonnegative(),
    data: z.object({ object: z.unknown() }).passthrough(),
    id: z.string().min(1),
    type: z.string().min(1),
  })
  .passthrough();
const stripeRefundSchema = z
  .object({
    amount: z.number().int().positive(),
    created: z.number().int().nonnegative(),
    currency: z.string().min(3),
    id: z.string().min(1),
    payment_intent: z.string().min(1),
    status: z.enum(["pending", "succeeded", "failed", "canceled"]),
  })
  .passthrough();
const stripeTestPaymentIntentSchema = z
  .object({
    amount: z.number().int().positive(),
    currency: z.string().min(3),
    id: z.string().min(1),
    livemode: z.literal(false),
    metadata: z.record(z.string(), z.string()),
    status: z.literal("succeeded"),
  })
  .passthrough();
const stripeErrorSchema = z
  .object({
    error: z.object({ code: z.string().regex(/^[a-z0-9_]{1,80}$/) }).passthrough(),
  })
  .passthrough();

export interface StripeTestSettlementInput {
  readonly amountTotal: number;
  readonly attemptId: string;
  readonly currency: string;
  readonly sessionId: string;
}

export interface StripeTestSettlementProvider {
  closeTestSession(sessionId: string): Promise<void>;
  settleTestSession(input: StripeTestSettlementInput): Promise<ProviderSession>;
}

interface StripeAdapterOptions {
  readonly fetcher?: typeof fetch;
  readonly now?: () => number;
  readonly secretKey: string;
  readonly webhookSecret: string;
}

function isoFromSeconds(value: number): string {
  return new Date(value * 1_000).toISOString();
}

function paymentState(
  session: z.infer<typeof stripeSessionSchema>,
): ProviderSession["paymentState"] {
  if (session.status === "expired") return "expired";
  if (session.payment_status === "paid") return "approved";
  return "pending";
}

function normalizeSession(session: z.infer<typeof stripeSessionSchema>): ProviderSession {
  const attemptId = session.client_reference_id ?? session.metadata?.checkout_attempt_id;
  if (!attemptId || session.amount_total === null || !session.currency) {
    throw new PaymentProviderError(
      "stripe_session_incomplete",
      "Stripe returned an incomplete Checkout Session.",
      false,
    );
  }
  return {
    amountTotal: session.amount_total,
    attemptId,
    createdAt: isoFromSeconds(session.created),
    currency: session.currency.toUpperCase(),
    expiresAt: isoFromSeconds(session.expires_at),
    id: session.id,
    ...(session.payment_intent ? { paymentId: session.payment_intent } : {}),
    paymentState: paymentState(session),
    ...(session.url ? { url: session.url } : {}),
  };
}

function appendLineItem(
  body: URLSearchParams,
  index: number,
  name: string,
  currency: string,
  unitAmount: number,
  quantity = 1,
): void {
  body.set(`line_items[${index}][price_data][currency]`, currency.toLowerCase());
  body.set(`line_items[${index}][price_data][unit_amount]`, String(unitAmount));
  body.set(`line_items[${index}][price_data][product_data][name]`, name);
  body.set(`line_items[${index}][quantity]`, String(quantity));
}

function sessionBody(input: CreateHostedSessionInput, nowMs: number): URLSearchParams {
  const body = new URLSearchParams();
  body.set("mode", "payment");
  body.set("success_url", input.successUrl);
  body.set("cancel_url", input.cancelUrl);
  const requestedExpiresAt = Math.ceil(Date.parse(input.expiresAt) / 1_000);
  const minStripeExpiresAt = Math.floor(nowMs / 1_000) + 1_800;
  body.set("expires_at", String(Math.max(requestedExpiresAt, minStripeExpiresAt)));
  body.set("client_reference_id", input.attemptId);
  body.set("customer_email", input.snapshot.email);
  body.set("metadata[checkout_attempt_id]", input.attemptId);
  body.set("payment_method_types[0]", "card");
  let index = 0;
  if (input.snapshot.totals.discountTotal > 0) {
    appendLineItem(
      body,
      index,
      "Shoppp order",
      input.snapshot.currency,
      input.snapshot.totals.grandTotal,
    );
    return body;
  }
  for (const line of input.snapshot.lines) {
    appendLineItem(
      body,
      index,
      `${line.productName} · ${line.variantName}`,
      line.currency,
      line.unitPriceAmount,
      line.quantity,
    );
    index += 1;
  }
  if (input.snapshot.totals.shippingTotal > 0) {
    appendLineItem(
      body,
      index,
      input.snapshot.shippingMethod.name,
      input.snapshot.currency,
      input.snapshot.totals.shippingTotal,
    );
    index += 1;
  }
  if (input.snapshot.totals.taxTotal > 0) {
    appendLineItem(body, index, "Tax", input.snapshot.currency, input.snapshot.totals.taxTotal);
  }
  return body;
}

function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function expectedSignature(
  secret: string,
  timestamp: string,
  payload: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { hash: "SHA-256", name: "HMAC" },
    false,
    ["sign"],
  );
  return hex(
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${payload}`)),
  );
}

export class StripePaymentProvider implements PaymentProvider {
  readonly name = "stripe" as const;
  readonly #fetch: typeof fetch;
  readonly #now: () => number;
  readonly #secretKey: string;
  readonly #webhookSecret: string;

  constructor(options: StripeAdapterOptions) {
    if (!options.secretKey.startsWith("sk_") || !options.webhookSecret.startsWith("whsec_")) {
      throw new PaymentProviderError(
        "stripe_not_configured",
        "Stripe credentials are not configured.",
        false,
      );
    }
    const fetcher = options.fetcher ?? fetch;
    this.#fetch = (input, init) => fetcher(input, init);
    this.#now = options.now ?? Date.now;
    this.#secretKey = options.secretKey;
    this.#webhookSecret = options.webhookSecret;
  }

  async #request(path: string, init: RequestInit): Promise<unknown> {
    let response: Response;
    try {
      response = await this.#fetch(`https://api.stripe.com/v1${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${this.#secretKey}`,
          ...init.headers,
        },
      });
    } catch {
      throw new PaymentProviderError(
        "stripe_unreachable",
        "The payment provider could not be reached.",
        true,
      );
    }
    if (!response.ok) {
      let code = "stripe_api_error";
      try {
        const parsed = stripeErrorSchema.safeParse(await response.json());
        if (parsed.success) code = `stripe_api_${parsed.data.error.code}`;
      } catch {
        // Provider response details are intentionally discarded.
      }
      throw new PaymentProviderError(
        code,
        "The payment provider rejected the request.",
        response.status === 429 || response.status >= 500,
      );
    }
    return response.json();
  }

  async createHostedSession(input: CreateHostedSessionInput): Promise<ProviderSession> {
    const parsed = stripeSessionSchema.safeParse(
      await this.#request("/checkout/sessions", {
        body: sessionBody(input, this.#now()),
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Idempotency-Key": input.idempotencyKey,
        },
        method: "POST",
      }),
    );
    if (!parsed.success) {
      throw new PaymentProviderError(
        "stripe_response_invalid",
        "Stripe returned an invalid Checkout Session.",
        true,
      );
    }
    return normalizeSession(parsed.data);
  }

  async createRefund(input: CreateRefundInput): Promise<ProviderRefund> {
    const body = new URLSearchParams();
    body.set("payment_intent", input.paymentId);
    body.set("amount", String(input.amount));
    body.set("metadata[order_id]", input.orderId);
    body.set("metadata[refund_id]", input.refundId);
    const parsed = stripeRefundSchema.safeParse(
      await this.#request("/refunds", {
        body,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Idempotency-Key": input.idempotencyKey,
        },
        method: "POST",
      }),
    );
    if (!parsed.success) {
      throw new PaymentProviderError(
        "stripe_refund_response_invalid",
        "Stripe returned an invalid refund.",
        true,
      );
    }
    return {
      amount: parsed.data.amount,
      createdAt: isoFromSeconds(parsed.data.created),
      currency: parsed.data.currency.toUpperCase(),
      id: parsed.data.id,
      paymentId: parsed.data.payment_intent,
      status: parsed.data.status,
    };
  }

  async retrieveRefund(id: string): Promise<ProviderRefund> {
    if (!/^re_[A-Za-z0-9_]+$/.test(id)) {
      throw new PaymentProviderError("stripe_refund_invalid", "Stripe refund is invalid.", false);
    }
    const parsed = stripeRefundSchema.safeParse(
      await this.#request(`/refunds/${encodeURIComponent(id)}`, { method: "GET" }),
    );
    if (!parsed.success) {
      throw new PaymentProviderError(
        "stripe_refund_response_invalid",
        "Stripe returned an invalid refund.",
        true,
      );
    }
    return {
      amount: parsed.data.amount,
      createdAt: isoFromSeconds(parsed.data.created),
      currency: parsed.data.currency.toUpperCase(),
      id: parsed.data.id,
      paymentId: parsed.data.payment_intent,
      status: parsed.data.status,
    };
  }

  async retrieveSession(id: string): Promise<ProviderSession> {
    if (!/^cs_[A-Za-z0-9_]+$/.test(id)) {
      throw new PaymentProviderError("stripe_session_invalid", "Stripe session is invalid.", false);
    }
    const parsed = stripeSessionSchema.safeParse(
      await this.#request(`/checkout/sessions/${encodeURIComponent(id)}`, { method: "GET" }),
    );
    if (!parsed.success) {
      throw new PaymentProviderError(
        "stripe_response_invalid",
        "Stripe returned an invalid Checkout Session.",
        true,
      );
    }
    return normalizeSession(parsed.data);
  }

  async settleTestSession(input: StripeTestSettlementInput): Promise<ProviderSession> {
    if (!this.#secretKey.startsWith("sk_test_")) {
      throw new PaymentProviderError(
        "stripe_test_settlement_unavailable",
        "Stripe test settlement is unavailable.",
        false,
      );
    }
    const session = await this.retrieveSession(input.sessionId);
    if (
      session.attemptId !== input.attemptId ||
      session.amountTotal !== input.amountTotal ||
      session.currency !== input.currency ||
      session.paymentState === "approved"
    ) {
      throw new PaymentProviderError(
        "stripe_test_settlement_mismatch",
        "Stripe test settlement identity does not match.",
        false,
      );
    }
    const body = new URLSearchParams();
    body.set("amount", String(input.amountTotal));
    body.set("currency", input.currency.toLowerCase());
    body.set("payment_method", "pm_card_visa");
    body.set("payment_method_types[0]", "card");
    body.set("confirm", "true");
    body.set("metadata[checkout_attempt_id]", input.attemptId);
    body.set("metadata[checkout_session_id]", input.sessionId);
    const payment = stripeTestPaymentIntentSchema.safeParse(
      await this.#request("/payment_intents", {
        body,
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Idempotency-Key": `fashion-u12-${input.attemptId}`,
        },
        method: "POST",
      }),
    );
    if (
      !payment.success ||
      payment.data.amount !== input.amountTotal ||
      payment.data.currency.toUpperCase() !== input.currency ||
      payment.data.metadata.checkout_attempt_id !== input.attemptId ||
      payment.data.metadata.checkout_session_id !== input.sessionId
    ) {
      throw new PaymentProviderError(
        "stripe_test_settlement_failed",
        "Stripe test payment did not succeed with the exact checkout identity.",
        false,
      );
    }
    return { ...session, paymentId: payment.data.id, paymentState: "approved" };
  }

  async closeTestSession(sessionId: string): Promise<void> {
    if (!this.#secretKey.startsWith("sk_test_")) {
      throw new PaymentProviderError(
        "stripe_test_settlement_unavailable",
        "Stripe test settlement is unavailable.",
        false,
      );
    }
    const session = await this.retrieveSession(sessionId);
    if (session.paymentState === "expired") return;
    const expired = stripeSessionSchema.safeParse(
      await this.#request(`/checkout/sessions/${encodeURIComponent(sessionId)}/expire`, {
        method: "POST",
      }),
    );
    if (!expired.success || expired.data.status !== "expired") {
      throw new PaymentProviderError(
        "stripe_test_session_expiry_failed",
        "Stripe hosted Checkout could not be closed after test settlement.",
        true,
      );
    }
  }

  async verifyWebhook(rawPayload: string, signatureHeader: string): Promise<VerifiedProviderEvent> {
    const fields = signatureHeader.split(",").map((field) => field.trim().split("=", 2));
    const timestamp = fields.find(([key]) => key === "t")?.[1];
    const signatures = fields
      .filter(([key, value]) => key === "v1" && value)
      .map(([, value]) => value!);
    if (!timestamp || signatures.length === 0 || !/^\d+$/.test(timestamp)) {
      throw new PaymentProviderError(
        "stripe_signature_invalid",
        "Stripe webhook signature is invalid.",
        false,
      );
    }
    if (Math.abs(Math.floor(this.#now() / 1_000) - Number(timestamp)) > 300) {
      throw new PaymentProviderError(
        "stripe_signature_expired",
        "Stripe webhook signature is outside the accepted time window.",
        false,
      );
    }
    const expected = await expectedSignature(this.#webhookSecret, timestamp, rawPayload);
    if (!signatures.some((signature) => constantTimeEqual(signature, expected))) {
      throw new PaymentProviderError(
        "stripe_signature_invalid",
        "Stripe webhook signature is invalid.",
        false,
      );
    }
    const parsedJson = (() => {
      try {
        return JSON.parse(rawPayload) as unknown;
      } catch {
        throw new PaymentProviderError(
          "stripe_payload_invalid",
          "Stripe webhook payload is invalid.",
          false,
        );
      }
    })();
    const parsed = stripeEventSchema.safeParse(parsedJson);
    if (!parsed.success) {
      throw new PaymentProviderError(
        "stripe_payload_invalid",
        "Stripe webhook payload is invalid.",
        false,
      );
    }
    const typeMap: Record<string, VerifiedProviderEvent["type"]> = {
      "checkout.session.async_payment_failed": "checkout.payment_failed",
      "checkout.session.async_payment_succeeded": "checkout.payment_succeeded",
      "checkout.session.completed": "checkout.completed",
      "checkout.session.expired": "checkout.expired",
      "refund.updated": "refund.updated",
    };
    const type = typeMap[parsed.data.type] ?? "ignored";
    if (type === "ignored") {
      return {
        createdAt: isoFromSeconds(parsed.data.created),
        id: parsed.data.id,
        type,
      };
    }
    if (type === "refund.updated") {
      const refund = stripeRefundSchema.safeParse(parsed.data.data.object);
      if (!refund.success) {
        throw new PaymentProviderError(
          "stripe_payload_invalid",
          "Stripe webhook payload is invalid.",
          false,
        );
      }
      return {
        createdAt: isoFromSeconds(parsed.data.created),
        id: parsed.data.id,
        refund: {
          amount: refund.data.amount,
          createdAt: isoFromSeconds(refund.data.created),
          currency: refund.data.currency.toUpperCase(),
          id: refund.data.id,
          paymentId: refund.data.payment_intent,
          status: refund.data.status,
        },
        type,
      };
    }
    const session = stripeSessionSchema.safeParse(parsed.data.data.object);
    if (!session.success) {
      throw new PaymentProviderError(
        "stripe_payload_invalid",
        "Stripe webhook payload is invalid.",
        false,
      );
    }
    return {
      createdAt: isoFromSeconds(parsed.data.created),
      id: parsed.data.id,
      session: normalizeSession(session.data),
      type,
    };
  }
}

export function createStripePaymentProvider(
  bindings: { STRIPE_SECRET_KEY?: string; STRIPE_WEBHOOK_SECRET?: string },
  options: Pick<StripeAdapterOptions, "fetcher" | "now"> = {},
): StripePaymentProvider {
  return new StripePaymentProvider({
    ...options,
    secretKey: bindings.STRIPE_SECRET_KEY ?? "",
    webhookSecret: bindings.STRIPE_WEBHOOK_SECRET ?? "",
  });
}
