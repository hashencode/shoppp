import type { AdminOrderDetail } from '@shoppp/contracts'

export const baseDetail = (reference: string): AdminOrderDetail => ({
  allowedActions: {
    cancel: true,
    fulfill: ['picking'],
    refundMaximum: 12_900,
  },
  facts: {
    createdAt: '2026-07-30T00:00:00.000Z',
    currency: 'USD',
    email: 'shopper@example.test',
    fulfillmentStatus: 'unfulfilled',
    lines: [
      {
        currency: 'USD',
        discountAmount: 0,
        lineTotalAmount: 12_900,
        productName: 'Atlas Carry-on',
        quantity: 1,
        sku: 'ATLAS-BLK',
        taxAmount: 0,
        unitPriceAmount: 12_900,
        variantName: 'Black',
      },
    ],
    orderStatus: 'confirmed',
    paymentStatus: 'paid',
    publicReference: reference,
    shippingAddress: {
      city: 'Portland',
      countryCode: 'US',
      line1: '100 Market Street',
      name: 'Example Shopper',
      postalCode: '97205',
      region: 'OR',
    },
    totals: {
      discountTotal: 0,
      grandTotal: 12_900,
      shippingTotal: 0,
      subtotal: 12_900,
      taxTotal: 0,
    },
  },
  timeline: [
    {
      createdAt: '2026-07-30T00:00:00.000Z',
      id: 'notification-receipt',
      kind: 'notification',
      label: 'order_receipt',
      status: 'sent',
    },
  ],
})
