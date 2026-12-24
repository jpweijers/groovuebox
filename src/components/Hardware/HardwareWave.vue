<script setup lang="ts">
defineProps<{
  /** The heights of the bars, in percent. */
  bars: number[]
  /** How many bars, from the left, are at full brightness. The rest are dim. */
  lit: number
}>()
</script>

<template>
  <div class="bars" aria-hidden="true">
    <i
      v-for="(bar, index) in bars"
      :key="index"
      :style="`height: ${bar}%`"
      :class="{ dim: index >= lit }"
    ></i>
  </div>
</template>

<style scoped>
.bars {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 1px;
}

.bars i {
  flex: 1;
  min-width: 0;
  background: currentColor;
  opacity: 0.82;
}

.bars i.dim {
  opacity: 0.25;
}
</style>
