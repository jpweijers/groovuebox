<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { onBeforeUnmount, ref } from 'vue'

export type BacklightColor = 'amber' | 'green' | 'red' | 'blue' | 'white'

const props = withDefaults(
  defineProps<{
    active?: boolean
    color?: BacklightColor
    /** Only acts after being held, and then emits `hold` instead of `tap`. */
    hold?: boolean
    /** How long `hold` takes. A second by default: long enough that a bump does nothing. */
    holdMs?: number
    /** Emits `press` at once and `release` when the finger lifts, also after it slid off. */
    momentary?: boolean
  }>(),
  {
    active: false,
    color: 'green',
    hold: false,
    holdMs: 1000,
    momentary: false,
  },
)

const emit = defineEmits<{ tap: []; hold: []; press: []; release: [] }>()

// iOS Safari often shows no `:active` on a short tap, so the button keeps its own pressed state
// for every finger on it: it stays pressed until the last one lets go
const fingers = ref(new Set<number>())
const holding = ref(false)

let holdTimer: ReturnType<typeof setTimeout> | null = null
let holdPointerId: number | null = null
/** The finger on a momentary button. */
let momentaryPointerId: number | null = null
/** The finger that can tap a normal button: the first one on it. */
let tapPointerId: number | null = null

function press(event: PointerEvent): void {
  if (props.momentary) return pressMomentary(event)

  fingers.value.add(event.pointerId)

  if (event.button !== 0) return

  if (props.hold) startHold(event)
  else tapPointerId ??= event.pointerId
}

function startHold(event: PointerEvent): void {
  // A second finger during a hold neither restarts nor cancels it
  if (holdPointerId !== null) return

  const button = event.currentTarget as HTMLButtonElement

  holdPointerId = event.pointerId
  holding.value = true
  button.setPointerCapture(event.pointerId)

  holdTimer = setTimeout(() => {
    cancelHold()
    emit('hold')
  }, props.holdMs)
}

// With the pointer captured, the browser sends no `pointerleave` while the finger is down,
// so sliding off is noticed here
function move(event: PointerEvent): void {
  if (event.pointerId === holdPointerId && !isInside(event)) cancelHold()
}

function isInside(event: PointerEvent): boolean {
  const { left, right, top, bottom } = (
    event.currentTarget as HTMLButtonElement
  ).getBoundingClientRect()
  return (
    event.clientX >= left &&
    event.clientX <= right &&
    event.clientY >= top &&
    event.clientY <= bottom
  )
}

/**
 * Letting go, sliding off or losing the pointer: the press ends and a hold that wasn't done does
 * nothing. Only letting go on the button is a tap.
 */
function release(event: PointerEvent): void {
  if (props.momentary) return releaseMomentary(event)

  fingers.value.delete(event.pointerId)

  if (event.pointerId === holdPointerId) cancelHold()
  if (event.pointerId === tapPointerId) {
    tapPointerId = null
    // A touch stays captured and sends no `pointerleave`, so sliding off is noticed here
    if (event.type === 'pointerup' && isInside(event)) emit('tap')
  }
}

/**
 * Taps don't wait for a `click`, because a second finger on the screen gets none. One without a
 * pointer (`detail` 0), as from the keyboard, still counts; any other follows a `pointerup`.
 */
function click(event: MouseEvent): void {
  if (event.detail === 0 && !props.hold && !props.momentary) emit('tap')
}

function cancelHold(): void {
  if (holdTimer !== null) clearTimeout(holdTimer)
  holdTimer = null
  holdPointerId = null
  holding.value = false
}

/** One finger at a time: a second one changes nothing. */
function pressMomentary(event: PointerEvent): void {
  if (momentaryPointerId !== null || event.button !== 0) return

  momentaryPointerId = event.pointerId
  fingers.value.add(event.pointerId)
  // Keeps the finger on the button when it slides off
  ;(event.currentTarget as HTMLButtonElement).setPointerCapture(event.pointerId)
  emit('press')
}

/** A `pointerleave` isn't the finger lifting: the captured pointer stays on the button. */
function releaseMomentary(event: PointerEvent): void {
  if (event.pointerId === momentaryPointerId && event.type !== 'pointerleave') endMomentary()
}

function endMomentary(): void {
  if (momentaryPointerId === null) return

  fingers.value.delete(momentaryPointerId)
  momentaryPointerId = null
  emit('release')
}

// Off screen, the browser may never report that the finger lifted
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return

  endMomentary()
  fingers.value.clear()
  tapPointerId = null
})

onBeforeUnmount(() => {
  cancelHold()
  endMomentary()
})
</script>

<template>
  <button
    class="hardware-button"
    :class="{ pressed: fingers.size > 0, holding }"
    :style="{ '--hold-duration': `${holdMs}ms` }"
    @pointerdown="press"
    @pointermove="move"
    @pointerup="release"
    @pointercancel="release"
    @pointerleave="release"
    @lostpointercapture="release"
    @click="click"
  >
    <span :class="[{ active: active }, `backlight-${color}`]" />
    <span v-if="hold" class="hold-fill" :class="`backlight-${color}`" />
    <slot name="backlight" />
    <span class="surface" />
    <slot />
  </button>
</template>

<style scoped>
* {
  --backlight-color: orange;
}

.hardware-button {
  min-height: var(--button-min-height, 42px);
  border: 0;
  border-radius: var(--radius-control);
  background:
    linear-gradient(to bottom, rgb(255 255 255/0.055), transparent 30%),
    linear-gradient(var(--control-top), var(--control-bottom));
  color: var(--device-ink);
  font-size: var(--hardware-label-size);
  font-weight: var(--hardware-label-weight);
  letter-spacing: var(--hardware-label-spacing);
  text-transform: uppercase;
  cursor: pointer;
  /* A finger on a control never scrolls, zooms, selects text or opens the long-press menu */
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;

  transform: translateY(0);

  overflow: hidden;

  box-shadow:
    0 4px 0 var(--device-shadow),
    0 7px 7px rgb(0 0 0 / 0.22),
    inset 0 1px rgb(255 255 255 / 0.07);

  transition:
    transform 50ms ease-out,
    box-shadow 50ms ease-out,
    background 50ms ease-out;
}

.hardware-button:active,
.hardware-button.pressed {
  transform: translateY(1px);

  background: linear-gradient(var(--control-pressed-top), var(--control-pressed-bottom));

  box-shadow:
    0 1px 0 var(--device-shadow),
    0 3px 3px rgb(0 0 0 / 0.18),
    inset 0 1px rgb(255 255 255 / 0.04);
}

.surface {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    rgb(255 255 255/0.1),
    rgb(255 255 255/0.03) 18%,
    transparent 42%,
    rgb(0 0 0/0.2)
  );
  box-shadow: inset 0 0 0 1px rgb(255 255 255/0.03);
}

.active {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 100%;
  inset: 0;

  background: linear-gradient(
    color-mix(in srgb, var(--backlight-color) 22%, transparent),
    color-mix(in srgb, var(--backlight-color) 33%, transparent)
  );

  box-shadow:
    inset 0 1px rgb(255 255 255 / 0.1),
    0 0 12px color-mix(in srgb, var(--backlight-color) 18%, transparent);
}

/* Fills from bottom to top over the hold, and empties at once when the hold stops */
.hold-fill {
  position: absolute;
  inset: 0;
  transform: scaleY(0);
  transform-origin: bottom;

  background: linear-gradient(
    color-mix(in srgb, var(--backlight-color) 22%, transparent),
    color-mix(in srgb, var(--backlight-color) 33%, transparent)
  );
}

.holding .hold-fill {
  transform: scaleY(1);
  transition: transform var(--hold-duration) linear;
}

.backlight-amber {
  --backlight-color: var(--light-amber);
}

.backlight-green {
  --backlight-color: var(--light-green);
}

.backlight-blue {
  --backlight-color: var(--light-blue);
}

.backlight-red {
  --backlight-color: var(--light-red);
}

.backlight-white {
  --backlight-color: var(--light-white);
}
</style>
