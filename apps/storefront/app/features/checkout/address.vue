<script setup lang="ts">
import type { StorefrontShippingAddress } from "../../theme-engine/cart-state";

import { regionLabel } from "./destination";

type Address = StorefrontShippingAddress;

withDefaults(defineProps<{ countries?: readonly { code: string; label: string }[]; disabled?: boolean; showLegend?: boolean }>(), {
  countries: () => [{ code: "US", label: "United States" }],
  disabled: false,
  showLegend: true,
});
const model = defineModel<Address>({ required: true });
</script>

<template>
  <fieldset class="address-fields" :disabled="disabled">
    <legend v-if="showLegend">Shipping address</legend>
    <label>Name <input v-model="model.name" required autocomplete="name" /></label>
    <label
      >Address <input v-model="model.line1" required autocomplete="shipping address-line1"
    /></label>
    <label
      >City <input v-model="model.city" required autocomplete="shipping address-level2"
    /></label>
    <label>{{ regionLabel(model.countryCode) }} <input v-model="model.region" :required="['CA', 'US'].includes(model.countryCode)" autocomplete="shipping address-level1" /></label>
    <label>
      Postal code
      <input v-model="model.postalCode" required autocomplete="shipping postal-code" />
    </label>
    <label>
      Country
      <select v-model="model.countryCode" required autocomplete="shipping country" @change="model.region = ''">
        <option value="">Select a country</option>
        <option v-for="country in countries" :key="country.code" :value="country.code">{{ country.label }}</option>
      </select>
    </label>
  </fieldset>
</template>
