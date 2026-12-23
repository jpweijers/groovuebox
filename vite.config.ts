import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import basicSsl from '@vitejs/plugin-basic-ssl'
import vueDevTools from 'vite-plugin-vue-devtools'
import { VitePWA } from 'vite-plugin-pwa'

import { appVersion } from './build/app-version'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Mode `device`: serve over HTTPS on the LAN so a phone gets a secure context.
  const device = mode === 'device'
  return {
    define: {
      __APP_VERSION__: JSON.stringify(appVersion()),
    },
    plugins: [
      vue(),
      vueDevTools(),
      VitePWA({
        registerType: 'autoUpdate',
        manifest: {
          name: 'GrooVueBox',
          short_name: 'GrooVueBox',
          display: 'fullscreen',
          orientation: 'landscape',
          theme_color: '#080908',
          background_color: '#080908',
          start_url: '/',
          icons: [
            { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            {
              src: 'maskable-icon-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // Pre-cache everything, samples included, so the groovebox works offline after one visit.
          globPatterns: ['**/*.{js,css,html,flac,png,ico,svg}'],
          // The largest sample is about 2 MB.
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        },
      }),
      ...(device ? [basicSsl()] : []),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    ...(device ? { server: { host: true }, preview: { host: true } } : {}),
  }
})
