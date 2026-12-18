---
id: 16
title: Open the dev server on a phone over HTTPS
status: spec'd
created: 2026-12-18
updated: 2026-12-18
---
To work on the tablet version we need to try every change on a real device, starting with an iPhone 13. Right now that doesn't work. `pnpm dev` only listens on localhost. And on http://<LAN IP> the page isn't a secure context, so `context.audioWorklet` doesn't exist and the bitcrusher (`src/audio/AudioEngine.ts`, `src/audio/TrackChannel.ts`) can't load. The groovebox makes no sound at all. The Wake Lock API (a later ticket) needs a secure context too.

Idea: listen on the LAN (`server.host`) and serve HTTPS with a self-signed certificate, for example with `@vitejs/plugin-basic-ssl`. Do the same for `pnpm preview`, so a production build can be tested on a device as well.

To decide in the spec:
- Self-signed certificate (one-time "proceed anyway" on each device) or a locally trusted one via mkcert (no warning, but a CA to install on the phone).
- Always HTTPS, or only through a separate script such as `pnpm dev:device`.
- A short note in the README on how to open it on a phone.

Out of scope: hosting it somewhere public.

Source: the tablet/party request. Every following tablet ticket depends on this one.
