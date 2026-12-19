# Deploy the app to Cloudflare Pages

## Goal
GrooVueBox is publicly available over HTTPS on a `*.pages.dev` URL, deployed automatically on every push to `main`. It can be installed as a PWA, works offline after the first visit, and an installed app picks up a new deploy when it resumes.

## Decisions
- **Public deployment.** No Cloudflare Access. The user accepts the sample-licence question.
- **Node 26.** Pinned in a `.node-version` file containing `26`.
- **pnpm pinned.** Add `"packageManager": "pnpm@12.3.4"` to `package.json` (the user's local version).
- **`public/_headers`** (Vite copies it unchanged to `dist/`):
  - `/assets/*` and `/samples/*`: `Cache-Control: public, max-age=31536000, immutable`
  - `/`, `/index.html`, `/sw.js`, `/manifest.webmanifest`: `Cache-Control: no-cache`
  - No catch-all rule (`/*`). Cloudflare merges the headers of every matching rule, so a catch-all could make `sw.js` cacheable.
- **Sample filenames are immutable.** A changed sample must get a new filename; never overwrite a WAV in place. This is documented in the README.
- **Cloudflare Pages project settings:** build command `pnpm build`, output directory `dist`, production branch `main`, preview deployments for other branches.

## Precedents to reuse
- `src/__tests__/presets.spec.ts`: a Vitest spec that reads files from `public/` with `node:fs`. `headers.spec.ts` follows the same style.
- The README's existing "Run on a phone or tablet" section: same tone and format for the new "Deploy" section.
- `pnpm check` (also run by the Lefthook pre-commit hook) as the gate for every in-repo step.

## Out of scope
- Cloudflare Access or any other restriction on who can open the site.
- A custom domain.
- Changes to the Workbox or manifest config in `vite.config.ts`.
- GitHub Actions or Wrangler-based deploys. Cloudflare's Git integration builds the site.
- Resolving sample licensing.

## Steps

- [ ] **1.** Add `.node-version` (`26`) and `"packageManager": "pnpm@12.3.4"` to `package.json`. (check: `pnpm install --frozen-lockfile && pnpm check` passes)
- [ ] **2.** Write `src/__tests__/headers.spec.ts` (following `presets.spec.ts`). It parses `public/_headers` and asserts the immutable rule for `/assets/*` and `/samples/*`, `no-cache` for `/`, `/index.html`, `/sw.js` and `/manifest.webmanifest`, and that no `/*` rule exists. Then add `public/_headers` to make it pass. (check: `pnpm test:unit --run headers` fails before `_headers` exists and passes after; `pnpm build && test -f dist/_headers`)
- [ ] **3.** Add a "Deploy" section to the README: the Cloudflare Pages settings (build command, output directory, production branch, `.node-version`), that pushing to `main` deploys, and the rule that changed samples get a new filename because `/samples/*` is cached as immutable. (check: `pnpm check` passes; the section names all four settings and the sample-filename rule)
- [ ] **4.** Manual, by the user: create the Cloudflare Pages project from `jpweijers/groovuebox` with the settings above and let `main` deploy. If the build log shows a pnpm version other than 12.3.4, set `PNPM_VERSION=12.3.4` in the Pages project's environment variables. (check: the build log shows Node 26 and pnpm 12.3.4; `curl -sI https://<project>.pages.dev/sw.js` shows `cache-control: no-cache`; `curl -sI https://<project>.pages.dev/samples/<folder>/<file>.wav` shows `immutable`; on a phone the app installs, works in airplane mode after the first load, and after another push to `main` the installed app updates on resume)
