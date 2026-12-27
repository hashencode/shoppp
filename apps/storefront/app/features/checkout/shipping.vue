<script setup lang="ts">
import type { ShippingMethodQuote } from "@shoppp/contracts";
import { formatCommerceMoney } from "~/theme-engine/runtime-commerce";

withDefaults(
  defineProps<{ currency: string; methods: ShippingMethodQuote[]; showLegend?: boolean }>(),
  { showLegend: true },
);
const model = defineModel<string | undefined>();
const money = (amount: number, currency: string) => formatCommerceMoney(amount, currency, "en");
</script>

<template>
  <fieldset v-if="methods.length" class="shipping-methods">
    <legend v-if="showLegend">Shipping method</legend>
    <label v-for="method in methods" :key="method.id">
      <input v-model="model" type="radio" name="shipping-method" :value="method.id" />
      <span>{{ method.name }}</span>
      <strong>{{ money(method.amount, currency) }}</strong>
    </label>
  </fieldset>
</template>
