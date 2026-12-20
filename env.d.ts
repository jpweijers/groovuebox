/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** Set by vite.config.ts at build time: package version and git commit, such as `0.0.1+b88b2b9`. */
declare const __APP_VERSION__: string

/** Safari 17+: which iOS audio category Web Audio uses. Not in TypeScript's DOM types yet. */
interface AudioSession {
  type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record'
}

interface Navigator {
  readonly audioSession?: AudioSession
}
