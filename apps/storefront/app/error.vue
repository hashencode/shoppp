<script setup lang="ts">
import { notFoundStoreName, notFoundTitle } from "./utils/storefront-not-found";

defineProps<{ error: { statusCode?: number; statusMessage?: string } }>();
useSeoMeta({
  title: notFoundTitle,
  description: "The requested page does not exist or has moved.",
  robots: "noindex, nofollow",
});
</script>

<template>
  <div class="site-shell">
    <header class="site-header">
      <NuxtLink class="wordmark" to="/">{{ notFoundStoreName }}</NuxtLink>
    </header>
    <main class="not-found">
      <strong aria-hidden="true">{{ error.statusCode ?? 404 }}</strong>
      <h1>Page not found</h1>
      <p>
        {{
          error.statusCode === 404
            ? "The requested page does not exist or has moved."
            : (error.statusMessage ?? "The requested page does not exist.")
        }}
      </p>
      <NuxtLink class="cta" to="/">Return home</NuxtLink>
    </main>
  </div>
</template>

<style scoped>
.wordmark {
  overflow-wrap: anywhere;
}
</style>
