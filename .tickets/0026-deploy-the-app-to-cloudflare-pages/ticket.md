---
id: 26
title: Deploy the app to Cloudflare Pages
status: building
created: 2026-12-19
updated: 2026-12-19
---
Host GrooVueBox on Cloudflare Pages so it can be installed as a PWA from a public HTTPS URL.

## Why Cloudflare Pages
- `dist/` is ~67 MB (mostly WAV samples) and Workbox pre-caches everything, so every first visit downloads ~60 MB. Cloudflare Pages has unlimited bandwidth on the free tier.
- Serves at the domain root, so `base`, `start_url: '/'` and the manifest scope need no changes (unlike GitHub Pages project sites).
- HTTPS by default (required for the service worker and wake lock).
- Per-file limit is 25 MiB; largest sample is ~6 MB, so fine.

## Scope
- Connect the GitHub repo (`jpweijers/groovuebox`) to a Cloudflare Pages project.
  - Build command: `pnpm build` (runs type-check + vite build)
  - Output directory: `dist`
  - Node version: pin to one matching `engines` (`^22.18.0 || >=24.12.0`), e.g. via `NODE_VERSION` env var or a `.node-version` file.
  - Production branch: `main`; preview deployments for other branches.
- Add a `public/_headers` file:
  - `/sw.js` and `/manifest.webmanifest`: `Cache-Control: no-cache` so app updates are picked up (the app checks for updates on resume).
  - `/samples/*` and hashed `/assets/*`: long-lived immutable caching.
- Optional: custom domain.

## Before going public
The samples appear to come from commercial sample packs (prefixes `KMRBI_`, `OS_`, `BB_`, `SO_`). Check whether their licences allow redistributing the raw files. If not, keep the deployment private (e.g. Cloudflare Access) until resolved.

## Done when
- Pushing to `main` deploys automatically to a `*.pages.dev` URL.
- The app loads over HTTPS, installs as a PWA on iOS/Android, and works offline after the first visit.
- A new deploy is picked up by an installed app on resume.
