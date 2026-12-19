import { createApp } from 'vue'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import { updateOnResume } from './pwa/updateOnResume.ts'
import './assets/main.css'

registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (registration) updateOnResume(registration)
  },
})

createApp(App).mount('#app')
