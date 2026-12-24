<script lang="ts" setup>
import { useEventListener } from '@vueuse/core'
import { throttlePerFrame } from '@/composables/throttlePerFrame.ts'
import { computed, onBeforeUnmount, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue: number
    min?: number
    max?: number
    step?: number
    defaultValue: number
    mode?: 'log' | 'linear'
    /** Drag to the right for more, instead of up. */
    horizontal?: boolean
    /** How far to drag for the full range, in pixels. */
    dragDistance?: number
  }>(),
  {
    min: 0,
    max: 100,
    step: 1,
    mode: 'linear',
    horizontal: false,
    dragDistance: 125,
  },
)

defineSlots<{
  /** Drawn instead of the knob, and turned in the same way. */
  default?: () => unknown
}>()

const emit = defineEmits<{
  /** A gesture starts: every value until the next `grab` belongs to it. */
  grab: []
  /** The gesture has ended: lifted, cancelled or the page was hidden. */
  release: []
  'update:modelValue': [value: number]
}>()

const DRAG_THRESHOLD_PX = 4
const VALUE_PRECISION = 6
const DOUBLE_TAP_MAX_MS = 300
const DOUBLE_TAP_MAX_DISTANCE_PX = 10

const dragging = ref(false)
const previewValue = ref(props.modelValue)

// Also after a drag: the knob may have been given another value meanwhile
watch([() => props.modelValue, dragging], () => {
  if (!dragging.value) previewValue.value = props.modelValue
})

const knobStyle = computed(() => ({
  '--knob-angle': `${visualRotation.value}deg`,
}))

// Every change on its way out goes through here. While turning, at most once per frame: the
// knob still follows every move, but the groovebox gets the latest value at once and then once
// per frame.
const emitValue = throttlePerFrame((value: number) => emit('update:modelValue', value))

onBeforeUnmount(emitValue.cancel)

function updateValue(value: number): void {
  previewValue.value = snapValue(value)
  emitValue(previewValue.value)
}

function resetValue(): void {
  emitValue.cancel()
  previewValue.value = snapValue(props.defaultValue)
  emit('update:modelValue', previewValue.value)
}

function valueToRatio(value: number): number {
  const clamped = Math.min(props.max, Math.max(props.min, value))

  if (props.mode === 'log') {
    return Math.log(clamped / props.min) / Math.log(props.max / props.min)
  }

  return (clamped - props.min) / (props.max - props.min)
}

function ratioToValue(ratio: number): number {
  const clamped = Math.min(1, Math.max(0, ratio))

  if (props.mode === 'log') {
    return props.min * Math.pow(props.max / props.min, clamped)
  }

  return props.min + clamped * (props.max - props.min)
}

function snapValue(value: number): number {
  const clamped = Math.min(props.max, Math.max(props.min, value))
  const steps = Math.round((clamped - props.min) / props.step)
  const stepped = props.min + steps * props.step

  return Number(stepped.toFixed(VALUE_PRECISION))
}

let pointerId: number | null = null
const visualRotation = ref(0)
let startPosition = 0
let lastPosition = 0
let startX = 0
let startY = 0
let startRatio = 0
let moved = false
let lastTap: { time: number; x: number; y: number } | null = null

/** Along the direction of the drag, higher for more. */
function dragPosition({ clientX, clientY }: PointerEvent): number {
  return props.horizontal ? clientX : -clientY
}

function startDrag(event: PointerEvent): void {
  event.preventDefault()

  // One finger at a time: a second one on the same knob changes nothing
  if (pointerId !== null || event.button !== 0) return

  const knob = event.currentTarget as HTMLElement

  pointerId = event.pointerId
  startX = event.clientX
  startY = event.clientY
  startPosition = lastPosition = dragPosition(event)
  startRatio = valueToRatio(previewValue.value)
  moved = false
  dragging.value = true

  knob.setPointerCapture(pointerId)
  emit('grab')
}

function moveDrag(event: PointerEvent): void {
  event.preventDefault()

  if (event.pointerId !== pointerId) return

  const position = dragPosition(event)
  const distance = position - startPosition

  if (!moved && Math.abs(distance) < DRAG_THRESHOLD_PX) return

  moved = true

  const ratioChange = distance / props.dragDistance
  const nextValue = ratioToValue(startRatio + ratioChange)

  updateValue(nextValue)

  visualRotation.value += (position - lastPosition) * 2.5
  lastPosition = position
}

function finishDrag(event: PointerEvent): void {
  event.preventDefault()

  if (event.pointerId !== pointerId) return

  emitValue.flush()

  if (moved) {
    lastTap = null
  } else {
    registerTap()
  }

  resetInteraction()

  const knob = event.currentTarget as HTMLElement

  if (knob.hasPointerCapture(event.pointerId)) {
    knob.releasePointerCapture(event.pointerId)
  }
}

function cancelDrag(event: PointerEvent): void {
  if (event.pointerId === pointerId) cancelInteraction()
}

function cancelInteraction(): void {
  emitValue.cancel()
  lastTap = null
  resetInteraction()
  previewValue.value = props.modelValue
}

// Off screen, the browser may never report that the finger lifted, and a held knob ignores others
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'hidden') cancelInteraction()
})

/** A double tap is done in our own code: the browser sends no `dblclick` for touch. */
function registerTap(): void {
  const time = Date.now()
  const isDoubleTap =
    lastTap !== null &&
    time - lastTap.time <= DOUBLE_TAP_MAX_MS &&
    Math.hypot(startX - lastTap.x, startY - lastTap.y) <= DOUBLE_TAP_MAX_DISTANCE_PX

  if (isDoubleTap) {
    lastTap = null
    resetValue()
  } else {
    lastTap = { time, x: startX, y: startY }
  }
}

function resetInteraction(): void {
  const wasHeld = pointerId !== null

  pointerId = null
  moved = false
  dragging.value = false

  if (wasHeld) emit('release')
}
</script>

<template>
  <label class="encoder">
    <span
      class="grip"
      :style="knobStyle"
      :class="{ knob: !$slots.default, dragging, horizontal }"
      @pointerdown="startDrag"
      @pointermove="moveDrag"
      @pointerup="finishDrag"
      @pointercancel="cancelDrag"
      @lostpointercapture="cancelDrag"
      ><slot><i></i></slot></span
  ></label>
</template>

<style scoped>
.encoder {
  display: grid;
  justify-items: center;
  gap: 10px;
}

.grip {
  justify-self: stretch;
  display: block;
  cursor: ns-resize;
  /* A finger on a control never scrolls, zooms, selects text or opens the long-press menu */
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.grip.horizontal {
  cursor: ew-resize;
}

.grip.dragging {
  cursor: none;
}

.knob {
  --knob-angle: 1deg;
  position: relative;
  justify-self: center;
  width: 60px;
  height: 66px;
}

.knob:after {
  content: '';
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: 0;
  height: 10px;
  border-radius: 50%;
  background: rgb(0 0 0/0.42);
  filter: blur(4px);
}

.knob::before {
  content: '';
  position: absolute;
  left: 5px;
  right: 5px;
  top: 7px;
  height: 52px;
  border-radius: 50% / 43%;
  background: repeating-conic-gradient(
    from var(--knob-angle),
    var(--control-bottom) 0 3deg,
    var(--control-top) 3deg 6deg
  );
  box-shadow:
    inset 4px 0 7px rgb(255 255 255 / 0.03),
    inset -5px 0 8px rgb(0 0 0 / 0.4),
    0 5px 0 var(--encoder-depth);
}

.knob i {
  position: absolute;
  z-index: 2;
  left: 5px;
  top: 5px;
  width: 50px;
  height: 50px;
  border-radius: 50%;
  background: radial-gradient(
    circle at 30% 24%,
    var(--encoder-face-highlight),
    var(--encoder-face-mid) 24%,
    var(--encoder-face) 62%,
    var(--encoder-face-shadow)
  );
  border: 1px solid var(--encoder-border);
  box-shadow: inset 0 2px 2px rgb(255 255 255 / 0.07);
}

.knob i::before {
  content: '';

  position: absolute;
  inset: 2px;

  border-radius: 50%;

  background: repeating-conic-gradient(rgb(255 255 255 / 0.025) 0 1deg, transparent 1deg 4deg);

  transform: rotate(var(--knob-angle));
}

.knob i::after {
  content: '';
  position: absolute;
  top: 7px;
  left: 50%;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgb(0 0 0 / 0.2);
  transform: translateX(-50%) rotate(var(--knob-angle));
  transform-origin: 50% 19px;
}
</style>
