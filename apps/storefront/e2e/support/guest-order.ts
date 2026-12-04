export const orderAccessToken = "order_access_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
export const shippingAddress = {
  city: "Austin",
  countryCode: "US",
  line1: "123 Commerce Street",
  name: "Ada Buyer",
  postalCode: "78701",
  region: "TX",
};

export function paidOrderAccess() {
  return {
    order: {
      createdAt: "2026-08-14T00:00:00.000Z",
      currency: "USD",
      email: "ada@example.test",
      fulfillmentStatus: "unfulfilled",
      lines: [
        {
          currency: "USD",
          discountAmount: 0,
          lineTotalAmount: 6_500,
          productName: "Relaxed corduroy shirt",
          quantity: 1,
          sku: "SHIRT-XL",
          taxAmount: 0,
          unitPriceAmount: 6_500,
          variantName: "Green / XL",
        },
      ],
      orderStatus: "confirmed",
      paymentStatus: "paid",
      publicReference: "SHOPPP-ABC123",
      shippingAddress,
      totals: {
        discountTotal: 0,
        grandTotal: 6_500,
        shippingTotal: 0,
        subtotal: 6_500,
        taxTotal: 0,
      },
    },
    status: "paid",
  };
}
