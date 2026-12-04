<script setup lang="ts">
import StorefrontError from "../error.vue";

definePageMeta({ layout: false });
setResponseStatus(404);
</script>

<template>
  <StorefrontError :error="{ statusCode: 404 }" />
</template>
