import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import basicSsl from '@vitejs/plugin-basic-ssl'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Mode `device`: serve over HTTPS on the LAN so a phone gets a secure context.
  const device = mode === 'device'
  return {
    plugins: [vue(), vueDevTools(), ...(device ? [basicSsl()] : [])],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    ...(device ? { server: { host: true }, preview: { host: true } } : {}),
  }
})
