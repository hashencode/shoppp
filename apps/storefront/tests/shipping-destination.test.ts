import { expect, test } from "bun:test";

import { checkoutAddressFields } from "../app/features/checkout/destination";
import { transactionViewModel } from "../app/theme-engine/composer";
import { editorRelease } from "./fixtures/editor-context";

test("cart and checkout offer only countries with published delivery in the shop currency", () => {
  const release = structuredClone(editorRelease);
  const method = {
    amount: 500,
    countryCodes: ["CA"],
    currency: "USD",
    id: "ship_01J00000000000000000000000",
    name: "Standard",
  };
  release.commerce!.shippingMethods = [
    method,
    { ...method, countryCodes: ["US"], currency: "EUR" },
  ];
  for (const page of ["checkout", "cart"] as const) {
    expect(transactionViewModel(undefined, page, {}, release)).toMatchObject({
      shippingCountries: [{ code: "CA", label: "Canada" }],
    });
    expect(transactionViewModel(undefined, page, {}, editorRelease)).toMatchObject({
      shippingCountries: [],
    });
  }
});

test("legacy estimate placeholders do not replace a real recipient or street", () => {
  const old = {
    city: "Austin",
    countryCode: "US",
    line1: "Austin",
    name: "Guest",
    postalCode: "78701",
  };
  expect(checkoutAddressFields(old)).toEqual({ ...old, name: "", line1: "" });
  const actual = { ...old, line1: "100 Market Street" };
  expect(checkoutAddressFields(actual)).toEqual(actual);
});
