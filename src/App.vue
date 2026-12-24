<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core'
import Groovebox from '@/components/Groovebox/Groovebox.vue'
import PhoneGroovebox from '@/components/Groovebox/PhoneGroovebox.vue'
import { useKiosk } from '@/composables/useKiosk.ts'

useKiosk()

/** A phone in landscape: wide enough for all controls, but too low for the original layout. */
const isPhone = useMediaQuery('(orientation: landscape) and (max-height: 500px)')
</script>

<template>
  <div>
    <PhoneGroovebox v-if="isPhone" />
    <Groovebox v-else />
  </div>
</template>
