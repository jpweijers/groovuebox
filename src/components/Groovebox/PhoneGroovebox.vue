<script setup lang="ts">
import { ref } from 'vue'
import HardwareButton from '@/components/Hardware/HardwareButton.vue'
import HardwareEncoder from '@/components/Hardware/HardwareEncoder.vue'
import HardwareLCD from '@/components/Hardware/HardwareLCD.vue'
import HardwarePhone from '@/components/Hardware/HardwarePhone.vue'
import Parameters from '@/components/Groovebox/Parameters.vue'
import Perform from '@/components/Groovebox/Perform.vue'
import PresetPicker from '@/components/Groovebox/PresetPicker.vue'
import ResetButtons from '@/components/Groovebox/ResetButtons.vue'
import Sequencer from '@/components/Groovebox/Sequencer.vue'
import TrackButtons from '@/components/Groovebox/TrackButtons.vue'
import TransportButtons from '@/components/Groovebox/TransportButtons.vue'
import { useGroovebox } from '@/composables/useGroovebox.ts'
import { TEMPO } from '@/domain/tempo.ts'

/** 2 px per BPM: finer than a knob, and there is room for it sideways. */
const TEMPO_DRAG_PX = (TEMPO.max - TEMPO.min) * 2

const { state, presetTempo, setBpm } = useGroovebox()

const view = ref<'sound' | 'perform'>('sound')
const menuOpen = ref(false)
</script>

<template>
  <HardwarePhone>
    <div class="panel">
      <div class="bar">
        <TransportButtons class="transport" />
        <PresetPicker class="picker" />
        <!-- Sideways: a drag down from the top of the screen opens the phone's own drawer -->
        <HardwareEncoder
          class="tempo"
          :model-value="state.tempo"
          :default-value="presetTempo"
          :min="TEMPO.min"
          :max="TEMPO.max"
          horizontal
          :drag-distance="TEMPO_DRAG_PX"
          @update:model-value="(bpm) => setBpm(bpm)"
        >
          <HardwareLCD class="tempo__value">{{ state.tempo }}</HardwareLCD>
        </HardwareEncoder>
        <HardwareButton :active="view === 'sound'" @tap="view = 'sound'">Sound</HardwareButton>
        <HardwareButton :active="view === 'perform'" color="amber" @tap="view = 'perform'"
          >Perform</HardwareButton
        >
        <HardwareButton
          aria-label="Menu"
          :aria-expanded="menuOpen"
          :active="menuOpen"
          color="white"
          @tap="menuOpen = !menuOpen"
          >•••</HardwareButton
        >
      </div>

      <div class="middle">
        <TrackButtons class="tracks" outline-selected />
        <!-- Stays while Perform is open: a held knob keeps working and its page is remembered -->
        <Parameters v-show="view === 'sound'" compact :visible="view === 'sound'" />
        <Perform v-if="view === 'perform'" />
      </div>

      <Sequencer compact />
    </div>

    <template v-if="menuOpen">
      <!-- Over everything, also •••, so that a tap next to the menu only closes it -->
      <div class="backdrop" @pointerup="menuOpen = false" />
      <div class="menu">
        <ResetButtons class="menu__buttons" @done="menuOpen = false" />
      </div>
    </template>
  </HardwarePhone>
</template>

<style scoped>
.panel {
  display: grid;
  grid-template-rows: var(--bar-height) minmax(0, 1fr) auto;
  gap: calc(var(--compact-gap) + 2px);
}

.bar {
  display: grid;
  /* Exactly as high as the bar, whatever is in it */
  grid-template-rows: minmax(0, 1fr);
  grid-template-columns: 144px minmax(0, 1fr) 64px 76px 76px 44px;
  gap: 8px;
}

.bar .transport {
  gap: 8px;
}

.bar .picker {
  grid-template-rows: minmax(0, 1fr);
  /* The name takes the two in the middle */
  grid-template-columns: 44px repeat(2, minmax(0, 1fr)) 44px;
  align-items: stretch;
  gap: 6px;
}

/* Narrow, like an iPhone SE: the longest name, Drum & Bass, still fits */
@media (max-width: 700px) {
  .bar .picker {
    --preset-name-padding: 0;

    font-size: 12px;
  }
}

.tempo .tempo__value {
  height: 100%;
  display: grid;
  place-content: center;
  padding: 0;
}

.middle {
  min-height: 0;
  display: grid;
  grid-template-columns: 104px minmax(0, 1fr);
  gap: 14px;
}

.middle .tracks {
  grid-template-columns: repeat(2, 1fr);
  grid-template-rows: repeat(4, minmax(0, 1fr));
  gap: var(--compact-gap);
}

.backdrop {
  position: fixed;
  inset: 0;
  z-index: 5;
}

.menu {
  position: absolute;
  z-index: 6;
  top: calc(var(--bar-height) + 16px);
  right: 8px;
  width: 170px;
  padding: 12px 12px 16px;
  border: 1px solid var(--device-border);
  border-radius: 6px;
  background: var(--device-face);
  box-shadow: 0 10px 24px rgb(0 0 0 / 0.6);
}

.menu .menu__buttons {
  grid-template-columns: 1fr;
  grid-auto-rows: 48px;
}
</style>
