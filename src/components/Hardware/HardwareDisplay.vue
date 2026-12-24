<script setup lang="ts">
import HardwareLCD from '@/components/Hardware/HardwareLCD.vue'
import HardwareWave from '@/components/Hardware/HardwareWave.vue'

const { held = [] } = defineProps<{
  track: string
  trackName: string
  wave: number[]
  /** How many bars, from the left, are at full brightness. The rest are dim. */
  lit: number
  /** Points from 0 to 1 on both axes, from the bottom left. Drawn as a square instead of the bars. */
  curve?: { x: number; y: number }[]
  /**
   * SVG points (100 by 100, y runs down) of the waves before and after the compressor and of the
   * reduction line that hangs from the top. Drawn instead of the bars.
   */
  mix?: { before: string; after: string; reduction: string }
  bpm: number
  params: { name: string; value: number | string }[]
  /** For a small screen: fills the height it gets, and shows the values of held knobs large. */
  compact?: boolean
  /** The places in `params`, from 0, of the knobs with a finger on them. */
  held?: number[]
}>()

/** The points for an SVG of 100 by 100, where y runs down. */
function toSvgPoints(curve: { x: number; y: number }[]) {
  return curve.map(({ x, y }) => `${x * 100},${(1 - y) * 100}`).join(' ')
}

function formatTrackNumber(track: string) {
  if (Number(track) < 10) return `0${track}`
  return track
}
</script>

<template>
  <HardwareLCD :class="{ compact }">
    <div class="display">
      <div class="display__top">
        <span class="display__track"
          ><b>{{ formatTrackNumber(track) }}</b
          ><span class="display__name">{{ trackName }}</span></span
        >
        <span class="display__bpm">{{ Number(bpm).toFixed(1) }} BPM</span>
      </div>

      <div class="wave">
        <svg
          v-if="curve"
          class="square"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line class="diagonal" x1="0" y1="100" x2="100" y2="0" />
          <polyline class="curve" :points="toSvgPoints(curve)" />
        </svg>
        <svg
          v-if="mix"
          class="mix"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polygon class="before" :points="mix.before" />
          <polygon class="after" :points="mix.after" />
          <polyline
            v-for="line in ['halo', 'reduction']"
            :key="line"
            :class="line"
            :points="mix.reduction"
          />
        </svg>
        <HardwareWave v-if="!curve && !mix" :bars="wave" :lit="lit" />
      </div>

      <div class="display__params">
        <span v-for="slot in 4" :key="slot">
          {{ params[slot - 1]?.name
          }}<b :class="{ large: compact && held.includes(slot - 1) }">{{
            params[slot - 1]?.value
          }}</b>
        </span>
      </div>
    </div>
  </HardwareLCD>
</template>

<style scoped>
.display__top {
  display: flex;
  justify-content: space-between;
  gap: 4px;
  text-transform: uppercase;
  font-size: 13px;
  font-weight: 700;
}

/* One line, always: a wrap makes the device taller, and the whole UI jumps as it scales to fit */
.display__track {
  display: flex;
  align-items: center;
  min-width: 0;
}

.display__name {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.display__bpm {
  flex: none;
  white-space: nowrap;
}

.display__top b {
  flex: none;
  /* Negative margins keep the line as high as the text */
  margin: -3px 10px -3px 0;
  padding: 2px 5px;
  border: 1px solid currentColor;
}

.wave {
  height: 82px;
  display: flex;
  align-items: center;
  gap: 1px;
  margin: 20px 0 14px;
  border-block: 1px solid color-mix(in srgb, var(--lcd-ink) 18%, transparent);
}

.wave .diagonal,
.wave .before {
  opacity: 0.25;
}

.wave svg {
  width: 100%;
  height: 100%;
  overflow: visible;
}

.wave .square {
  flex: none;
  width: 82px;
  height: 82px;
}

.wave .mix {
  flex: 1;
  min-width: 0;
  margin-left: 12px;
}

.wave polygon {
  fill: currentColor;
}

.wave .after {
  opacity: 0.82;
}

.wave line,
.wave polyline {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5px;
  /* The SVG is stretched to the display, the lines are not */
  vector-effect: non-scaling-stroke;
}

/* Keeps the reduction line readable where it crosses the bright wave */
.wave .halo {
  stroke: var(--lcd-face);
  stroke-width: 5px;
}

/* The same columns as the encoder row below the display: 4, with the same gap, and as wide as the
   whole LCD (the margin cancels its 20px padding and 1px border) */
.display__params {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 24px;
  margin-inline: -21px;
  text-align: center;
  text-transform: uppercase;
}

.display__params span {
  white-space: nowrap;
  font-size: 9px;
  line-height: 1.45;
}

.display__params b {
  display: block;
  font-size: 11px;
}

/* Two classes: stronger than the padding of the LCD itself */
.display.compact {
  min-height: 0;
  padding-block: 8px 6px;
}

.compact .display {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.compact .wave {
  flex: 1;
  min-height: 0;
  height: auto;
  margin: 7px 0 4px;
}

.compact .wave .square {
  width: auto;
  height: 100%;
  aspect-ratio: 1;
}

.compact .display__params span {
  font-size: 10px;
  line-height: 1.2;
}

/* Only as wide as its text: two large values next to each other don't cover one another */
.compact .display__params b {
  width: fit-content;
  margin-inline: auto;
  font-size: 14px;
  transform-origin: bottom;
}

/* Above the finger. A transform: the display doesn't lay out again */
.compact .display__params .large {
  position: relative;
  z-index: 1;
  background: var(--lcd-face);
  transform: scale(2);
}
</style>
