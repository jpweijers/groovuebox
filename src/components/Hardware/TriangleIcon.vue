<script setup lang="ts">
// Drawn rather than typed: Android renders ◀ and ▶ as emoji, as blue squares on Samsung
defineProps<{ direction: 'left' | 'right' }>()
</script>
<template>
  <svg class="triangle" viewBox="0 0 10 10" aria-hidden="true">
    <polygon v-if="direction === 'right'" points="1,0 10,5 1,10" />
    <polygon v-else points="9,0 0,5 9,10" />
  </svg>
</template>
<style scoped>
.triangle {
  display: inline-block;
  width: 0.75em;
  height: 0.75em;
  fill: currentColor;
  vertical-align: -0.05em;
}
</style>
