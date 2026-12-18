<script setup lang="ts">
import Groovebox from '@/components/Groovebox/Groovebox.vue'
import { useKiosk } from '@/composables/useKiosk.ts'

useKiosk()
</script>

<template>
  <div>
    <Groovebox />
  </div>
</template>
