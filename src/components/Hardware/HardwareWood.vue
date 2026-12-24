<!-- A wooden side panel. The parent gives it its size and rounds its corners. -->
<template>
  <div class="wood" />
</template>

<style scoped>
.wood {
  position: relative;
  z-index: 3;
  background-size:
    100% 100%,
    cover;
  background:
    linear-gradient(
      135deg,
      rgb(var(--device-face-highlight-rgb) / 0.14) 0%,
      rgb(var(--device-face-highlight-rgb) / 0.05) 26%,
      transparent 55%,
      rgb(0 0 0 / 0.2) 100%
    ),
    url('/wood.png');
  background-blend-mode: soft-light, normal;
  box-shadow:
    inset 0 1px rgb(255 255 255 / 0.09),
    inset -1px 0 rgb(0 0 0 / 0.22),
    inset 0 0 12px rgb(0 0 0 / 0.1);
}

.wood::after {
  content: '';
  position: absolute;
  inset: 1px;
  pointer-events: none;
  border-radius: inherit;
  box-shadow:
    inset 0 1px rgb(255 255 255 / 0.06),
    inset 0 -1px rgb(0 0 0 / 0.22);
}
</style>
