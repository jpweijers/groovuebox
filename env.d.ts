/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** Safari 17+: which iOS audio category Web Audio uses. Not in TypeScript's DOM types yet. */
interface AudioSession {
  type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record'
}

interface Navigator {
  readonly audioSession?: AudioSession
}
