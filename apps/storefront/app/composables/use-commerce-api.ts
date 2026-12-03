import { CATALOG_AVAILABILITY_BATCH_SIZE } from "@shoppp/contracts";
import type {
  AddCartLineRequest,
  CatalogAvailabilityVariant,
  Cart,
  CheckoutRequest,
  CheckoutSession,
  CreateCartRequest,
  OrderAccess,
  Product,
  PublicRuntimeConfiguration,
  ShippingEstimateRequest,
  ShippingQuoteRequest,
  UpdateCartLineRequest,
  SubmitProductReview,
} from "@shoppp/contracts";

interface ApiData<T> {
  data: T;
}

export const COMMERCE_REQUEST_TIMEOUT_MS = 8_000;

function mutationKey(scope: string): string {
  return `${scope}-${crypto.randomUUID()}`;
}

export const useCommerceApi = () => {
  const config = useRuntimeConfig();
  const api = <T>(path: string, options: Parameters<typeof $fetch<T>>[1] = {}) =>
    $fetch<T>(path, {
      baseURL: config.public.apiBase,
      timeout: COMMERCE_REQUEST_TIMEOUT_MS,
      ...options,
    });
  const cartHeaders = (token: string, scope?: string) => ({
    Authorization: `CartToken ${token}`,
    ...(scope ? { "Idempotency-Key": mutationKey(scope) } : {}),
  });
  const getLiveProduct = (slug: string, currency: string) =>
    api<ApiData<Product>>(`/catalog/products/${encodeURIComponent(slug)}/live`, {
      query: { currency },
    });
  const getLiveProductById = (id: string, currency: string) =>
    api<ApiData<Product>>(`/catalog/products/by-id/${encodeURIComponent(id)}/live`, {
      query: { currency },
    });
  const getCatalogAvailability = async (currency: string, productIds: string[], signal: AbortSignal) => {
    const variants: CatalogAvailabilityVariant[] = [];
    for (let start = 0; start < productIds.length; start += CATALOG_AVAILABILITY_BATCH_SIZE) {
      const chunk = productIds.slice(start, start + CATALOG_AVAILABILITY_BATCH_SIZE);
      const { data } = await api<ApiData<{ variants: CatalogAvailabilityVariant[] }>>(
        "/catalog/products/availability", { body: { currency, productIds: chunk }, method: "POST", signal },
      );
      variants.push(...data.variants);
    }
    return variants;
  };
  const getPublicRuntimeConfiguration = () =>
    api<ApiData<PublicRuntimeConfiguration>>("/platform/config");
  const submitProductReview = (slug: string, input: SubmitProductReview, key: string) =>
    api<ApiData<{ id: string; status: "pending"; submittedAt: string }>>(
      `/catalog/products/${encodeURIComponent(slug)}/reviews`,
      { body: input, headers: { "Idempotency-Key": key }, method: "POST" },
    );
  const createCart = (input: CreateCartRequest) =>
    api<ApiData<{ cart: Cart; token: string }>>("/cart", {
      body: input,
      headers: { "Idempotency-Key": mutationKey("cart-create") },
      method: "POST",
    });
  const getCart = (token: string) => api<ApiData<Cart>>("/cart", { headers: cartHeaders(token) });
  const addCartLine = (token: string, input: AddCartLineRequest) =>
    api<ApiData<Cart>>("/cart/lines", {
      body: input,
      headers: cartHeaders(token, "cart-add"),
      method: "POST",
    });
  const updateCartLine = (token: string, variantId: string, input: UpdateCartLineRequest) =>
    api<ApiData<Cart>>(`/cart/lines/${encodeURIComponent(variantId)}`, {
      body: input,
      headers: cartHeaders(token, "cart-update"),
      method: "PATCH",
    });
  const removeCartLine = (token: string, variantId: string) =>
    api<ApiData<Cart>>(`/cart/lines/${encodeURIComponent(variantId)}`, {
      headers: cartHeaders(token, "cart-remove"),
      method: "DELETE",
    });
  const acknowledgeCartAdjustments = (token: string, codes: string[]) =>
    api<ApiData<Cart>>("/cart/adjustments/acknowledge", {
      body: { codes },
      headers: cartHeaders(token, "cart-acknowledge"),
      method: "POST",
    });
  const estimateShipping = (token: string, input: ShippingEstimateRequest) =>
    api<ApiData<Pick<Cart, "shippingMethods">>>("/cart/shipping/estimate", {
      body: input,
      headers: cartHeaders(token),
      method: "POST",
    });
  const quoteShipping = (token: string, input: ShippingQuoteRequest) =>
    api<ApiData<Cart>>("/cart/shipping", {
      body: input,
      headers: cartHeaders(token, "cart-shipping"),
      method: "PUT",
    });
  const createCheckoutSession = (token: string, input: CheckoutRequest, turnstileToken?: string) =>
    api<ApiData<CheckoutSession>>("/checkout/sessions", {
      body: input,
      headers: {
        Authorization: `CartToken ${token}`,
        "Idempotency-Key": input.idempotencyKey,
        ...(turnstileToken ? { "X-Turnstile-Token": turnstileToken } : {}),
      },
      method: "POST",
    });
  const getOrderAccess = (token: string) =>
    api<ApiData<OrderAccess>>(`/orders/${encodeURIComponent(token)}`, { retry: 0 });
  return {
    acknowledgeCartAdjustments,
    addCartLine,
    createCart,
    createCheckoutSession,
    estimateShipping,
    getCart,
    getCatalogAvailability,
    getLiveProduct,
    getLiveProductById,
    getOrderAccess,
    getPublicRuntimeConfiguration,
    quoteShipping,
    removeCartLine,
    submitProductReview,
    updateCartLine,
  };
};
