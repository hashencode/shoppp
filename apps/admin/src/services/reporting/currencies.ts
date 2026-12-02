export const reportCurrencyOptions = [
  ...new Set([
    'CNY',
    'USD',
    'EUR',
    'GBP',
    'JPY',
    'HKD',
    'SGD',
    'AUD',
    'CAD',
    ...Intl.supportedValuesOf('currency'),
  ]),
].map((value) => ({ label: value, value }))
