import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// The maskable and Apple icons get a background behind the padding: the scene's dark edge
// (`--scene-edge`), not the preset's white.
const background = '#080908'

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background } },
  },
  images: ['public/icon.svg'],
})
