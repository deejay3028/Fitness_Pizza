<!-- Renders the shared page title and description with a slot for page actions. -->
<script setup lang="ts">
defineProps<{ title: string; description?: string }>()
</script>

<template>
  <div class="page-heading">
    <div><h1>{{ title }}</h1><p v-if="description">{{ description }}</p></div>
    <slot />
  </div>
</template>
