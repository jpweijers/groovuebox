# Open the dev server on a phone over HTTPS

## Goal
`pnpm dev:device` and `pnpm preview:device` serve the groovebox over HTTPS on the local
network, so it runs on an iPhone 13 (and later a tablet) as a secure context: the
AudioWorklet bitcrusher loads and the groovebox makes sound. `pnpm dev` and `pnpm preview`
stay as they are: localhost over HTTP.

## Decisions
- **Certificate:** self-signed with `@vitejs/plugin-basic-ssl` (dev dependency). Each
  device shows a one-time "not private" warning that you accept. No mkcert.
- **Separate scripts:** `dev:device` = `vite --mode device`,
  `preview:device` = `vite preview --mode device`. Only in mode `device` does
  `vite.config.ts` add `basicSsl()` and set `server.host` and `preview.host` to `true`.
- `vite.config.ts` exports a function of `{ mode }` (`defineConfig(({ mode }) => …)`).
  `vitest.config.ts` calls that function and merges the result, because `mergeConfig`
  doesn't accept a function.
- **README:** a short section "Run on a phone or tablet": same Wi-Fi, `pnpm dev:device`,
  open the printed `https://<LAN IP>:5173` Network address, accept the certificate warning,
  turn the iPhone's silent switch off. Mention `pnpm build && pnpm preview:device` for
  testing a production build.
- **Checks:** no unit test for the config. `pnpm check` plus a manual check on the iPhone.

## Precedents to reuse
- The existing `vite.config.ts` plugins and `@` alias, unchanged in every mode.
- The existing `vitest.config.ts` test settings (`jsdom`, `exclude`, `root`), unchanged.
- The README's existing section style (`### Title`, one sentence, a `sh` block).

## Out of scope
- Hosting it somewhere public.
- A trusted certificate (mkcert).
- Changing the plain `dev` / `preview` scripts.
- A unit test of the Vite config.

## Steps

- [x] **1.** Add `@vitejs/plugin-basic-ssl`, turn `vite.config.ts` into a function that adds `basicSsl()` and `host: true` for `server` and `preview` only in mode `device`, update `vitest.config.ts` to call it, and add the `dev:device` and `preview:device` scripts. (check: `pnpm check` passes)
- [x] **2.** Add the "Run on a phone or tablet" section to the README. (check: `pnpm check` passes)
- [x] **3.** Check on the iPhone 13: `pnpm dev:device`, open the Network address, accept the warning, press play: you hear sound, also with CRUSH turned up. Then `pnpm build && pnpm preview:device`, same result. (check: manual, done by you)
