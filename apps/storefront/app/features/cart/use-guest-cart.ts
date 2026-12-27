import type {
  AddCartLineRequest,
  Cart,
  CheckoutRequest,
  ShippingQuoteRequest,
  UpdateCartLineRequest,
} from "@shoppp/contracts";

const TOKEN_KEY = "shoppp.guest-cart-token";
const clientEnsureFlights = new Map<string, Promise<Cart>>();
const clientCartOperationFlights = new Map<string, Promise<void>>();

export class GuestCartCurrencyMismatchError extends Error {
  constructor(currentCurrency: string, requestedCurrency: string) {
    super(
      `Your cart uses ${currentCurrency}, but this storefront is using ${requestedCurrency}. Complete or clear the current cart before changing currency.`,
    );
    this.name = "GuestCartCurrencyMismatchError";
  }
}

export function assertGuestCartCurrency(cart: Cart, requestedCurrency: string): void {
  if (cart.currency !== requestedCurrency) {
    throw new GuestCartCurrencyMismatchError(cart.currency, requestedCurrency);
  }
}

export function guestCartErrorMessage(error: unknown): string {
  if (error instanceof GuestCartCurrencyMismatchError) return error.message;
  if (typeof error === "object" && error && "name" in error && error.name === "TimeoutError") {
    return "Commerce is taking too long to respond. Your cart is unchanged; try again.";
  }
  if (typeof error === "object" && error && "data" in error) {
    const data = (error as { data?: { error?: { message?: string } } }).data;
    if (data?.error?.message) return data.error.message;
  }
  return "The cart could not be updated. Please try again.";
}

function isTerminalCartError(error: unknown): boolean {
  if (typeof error !== "object" || !error) return false;
  const response = error as {
    data?: { error?: { code?: string } };
    status?: number;
    statusCode?: number;
  };
  return (
    response.status === 401 ||
    response.statusCode === 401 ||
    response.data?.error?.code === "cart_expired" ||
    response.data?.error?.code === "cart_release_conflict" ||
    response.data?.error?.code === "cart_token_invalid"
  );
}

export function useGuestCart() {
  const cart = useState<Cart | null>("guest-cart", () => null);
  const busy = useState("guest-cart-busy", () => false);
  const error = useState<string | null>("guest-cart-error", () => null);
  const notice = useState<string | null>("guest-cart-notice", () => null);
  const publicationVersion = useState("guest-cart-publication-version", () => 0);
  const api = useCommerceApi();

  const token = () => {
    try {
      return typeof localStorage === "undefined" ? null : localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  };
  const clearToken = () => {
    try {
      if (typeof localStorage !== "undefined") localStorage.removeItem(TOKEN_KEY);
    } catch {
      // Storage unavailable
    }
  };
  const persistToken = (value: string) => {
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(TOKEN_KEY, value);
    } catch {
      // Storage unavailable
    }
  };
  const withCart = async (
    operation: (cartToken: string) => Promise<{ data: Cart }>,
    canPublish: () => boolean = () => true,
  ) => {
    if (canPublish()) {
      busy.value = true;
      error.value = null;
    }
    try {
      const cartToken = token();
      if (!cartToken) throw new Error("Cart token unavailable");
      const response = await operation(cartToken);
      if (canPublish()) cart.value = response.data;
      return response.data;
    } catch (cause) {
      if (canPublish()) {
        if (isTerminalCartError(cause)) {
          clearToken();
          cart.value = null;
        }
        error.value = guestCartErrorMessage(cause);
      }
      throw cause;
    } finally {
      if (canPublish()) busy.value = false;
    }
  };
  const queueCartOperation = async (operation: (cartToken: string) => Promise<{ data: Cart }>) => {
    const requestVersion = publicationVersion.value + 1;
    publicationVersion.value = requestVersion;
    const operationKey = token() ?? "cart-token-unavailable";
    const previous = clientCartOperationFlights.get(operationKey) ?? Promise.resolve();
    const request = previous.then(() =>
      withCart(operation, () => publicationVersion.value === requestVersion),
    );
    const settled = request.then(
      () => undefined,
      () => undefined,
    );
    clientCartOperationFlights.set(operationKey, settled);
    try {
      return await request;
    } finally {
      if (clientCartOperationFlights.get(operationKey) === settled) {
        clientCartOperationFlights.delete(operationKey);
      }
    }
  };
  const runEnsure = async (currency: string) => {
    const existingToken = token();
    let recoveredTerminalCart = false;
    if (existingToken) {
      try {
        const currentCart = await queueCartOperation((value) => api.getCart(value));
        assertGuestCartCurrency(currentCart, currency);
        return currentCart;
      } catch (cause) {
        if (!isTerminalCartError(cause)) {
          error.value = guestCartErrorMessage(cause);
          throw cause;
        }
        clearToken();
        recoveredTerminalCart = true;
      }
    }
    busy.value = true;
    error.value = null;
    try {
      const response = await api.createCart({ currency });
      persistToken(response.data.token);
      cart.value = response.data.cart;
      notice.value = recoveredTerminalCart
        ? "Your previous cart is no longer available. A new cart has been started."
        : null;
      return response.data.cart;
    } catch (cause) {
      error.value = guestCartErrorMessage(cause);
      throw cause;
    } finally {
      busy.value = false;
    }
  };
  const ensure = (currency = "USD"): Promise<Cart> => {
    if (!import.meta.client && typeof localStorage === "undefined") return runEnsure(currency);
    const inFlight = clientEnsureFlights.get(currency);
    if (inFlight) return inFlight;
    const promise = runEnsure(currency).finally(() => {
      if (clientEnsureFlights.get(currency) === promise) clientEnsureFlights.delete(currency);
    });
    clientEnsureFlights.set(currency, promise);
    return promise;
  };
  const add = async (input: AddCartLineRequest, currency: string) => {
    await ensure(currency);
    return queueCartOperation((value) => api.addCartLine(value, input));
  };
  const update = (variantId: string, input: UpdateCartLineRequest) =>
    queueCartOperation((value) => api.updateCartLine(value, variantId, input));
  const remove = (variantId: string) =>
    queueCartOperation((value) => api.removeCartLine(value, variantId));
  const estimate = async (input: Parameters<typeof api.estimateShipping>[1]) => {
    const cartToken = token();
    if (!cartToken) throw new Error("Cart token unavailable");
    return (await api.estimateShipping(cartToken, input)).data.shippingMethods;
  };
  const shipping = (input: ShippingQuoteRequest) =>
    queueCartOperation((value) => api.quoteShipping(value, input));
  const beginCheckout = async (input: CheckoutRequest, turnstileToken?: string) => {
    const operationKey = token() ?? "cart-token-unavailable";
    const previous = clientCartOperationFlights.get(operationKey) ?? Promise.resolve();
    const request = previous.then(async () => {
      busy.value = true;
      error.value = null;
      try {
        const cartToken = token();
        if (!cartToken) throw new Error("Cart token unavailable");
        return (await api.createCheckoutSession(cartToken, input, turnstileToken)).data;
      } catch (cause) {
        if (isTerminalCartError(cause)) {
          clearToken();
          cart.value = null;
        }
        error.value = guestCartErrorMessage(cause);
        throw cause;
      } finally {
        busy.value = false;
      }
    });
    const settled = request.then(
      () => undefined,
      () => undefined,
    );
    clientCartOperationFlights.set(operationKey, settled);
    try {
      return await request;
    } finally {
      if (clientCartOperationFlights.get(operationKey) === settled) {
        clientCartOperationFlights.delete(operationKey);
      }
    }
  };

  return {
    add,
    beginCheckout,
    busy,
    cart,
    ensure,
    estimate,
    error,
    notice,
    remove,
    shipping,
    update,
  };
}
