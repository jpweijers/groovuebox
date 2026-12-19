# Deploy the app to Cloudflare Workers (static assets)

## Goal
GrooVueBox is publicly available over HTTPS on a `*.workers.dev` URL, deployed automatically on every push to `main`. It can be installed as a PWA, works offline after the first visit, and an installed app picks up a new deploy when it resumes.

## Decisions
- **Public deployment.** No Cloudflare Access. The user accepts the sample-licence question.
- **Node 26.** Pinned in a `.node-version` file containing `26`.
- **pnpm pinned.** Add `"packageManager": "pnpm@12.3.4"` to `package.json` (the user's local version).
- **`public/_headers`** (Vite copies it unchanged to `dist/`):
  - `/assets/*` and `/samples/*`: `Cache-Control: public, max-age=31536000, immutable`
  - `/`, `/index.html`, `/sw.js`, `/manifest.webmanifest`: `Cache-Control: no-cache`
  - No catch-all rule (`/*`). Cloudflare merges the headers of every matching rule, so a catch-all could make `sw.js` cacheable.
- **Sample filenames are immutable.** A changed sample must get a new filename; never overwrite a WAV in place. This is documented in the README.
- **Workers static assets, not Pages.** The Cloudflare dashboard no longer offers new Pages projects. The site is a Worker with static assets only (no Worker script), built and deployed by Workers Builds (Cloudflare's Git integration). Workers static assets reads `_headers` from the assets directory with the same rules as Pages, so the `public/_headers` decision above stands.
- **`wrangler.jsonc`** in the repo root: `"name": "groovuebox"`, `"compatibility_date": "2026-12-19"`, `"assets": { "directory": "./dist" }`. No `main` and no `not_found_handling`.
- **Wrangler pinned as a devDependency** (`pnpm add -D wrangler`), so the deploy uses the locked version instead of whatever `npx` fetches.
- **Workers Builds settings:** build command `pnpm build`, deploy command `pnpm exec wrangler deploy`, non-production branch deploy command `pnpm exec wrangler versions upload`, production branch `main`.

## Precedents to reuse
- `src/__tests__/presets.spec.ts`: a Vitest spec that reads files from `public/` with `node:fs`. `headers.spec.ts` follows the same style.
- The README's existing "Run on a phone or tablet" section: same tone and format for the new "Deploy" section.
- `pnpm check` (also run by the Lefthook pre-commit hook) as the gate for every in-repo step.

## Out of scope
- Cloudflare Access or any other restriction on who can open the site.
- A custom domain.
- Changes to the Workbox or manifest config in `vite.config.ts`.
- GitHub Actions or deploying from a local machine. Workers Builds builds and deploys the site.
- A Worker script; the site is static assets only.
- Resolving sample licensing.

## Steps

- [x] **1.** Add `.node-version` (`26`) and `"packageManager": "pnpm@12.3.4"` to `package.json`. (check: `pnpm install --frozen-lockfile && pnpm check` passes)
- [x] **2.** Write `src/__tests__/headers.spec.ts` (following `presets.spec.ts`). It parses `public/_headers` and asserts the immutable rule for `/assets/*` and `/samples/*`, `no-cache` for `/`, `/index.html`, `/sw.js` and `/manifest.webmanifest`, and that no `/*` rule exists. Then add `public/_headers` to make it pass. (check: `pnpm test:unit --run headers` fails before `_headers` exists and passes after; `pnpm build && test -f dist/_headers`)
- [x] **3.** Add a "Deploy" section to the README: the Cloudflare Pages settings (build command, output directory, production branch, `.node-version`), that pushing to `main` deploys, and the rule that changed samples get a new filename because `/samples/*` is cached as immutable. (check: `pnpm check` passes; the section names all four settings and the sample-filename rule)
- [x] **4.** Add `wrangler` as a devDependency and add `wrangler.jsonc` as decided above. (check: `pnpm build && pnpm exec wrangler deploy --dry-run` succeeds and lists the assets from `dist`; `pnpm check` passes)
- [x] **5.** Rewrite the README's "Deploy" section for Workers static assets: the Workers Builds settings (build command, deploy command, non-production branch deploy command, production branch, `.node-version`), `wrangler.jsonc`, that pushing to `main` deploys to `*.workers.dev`, and keep the sample-filename rule. (check: `pnpm check` passes; the section names all five settings and the sample-filename rule, and no longer mentions Pages)
- [x] **6.** Manual, by the user: create the Worker from `jpweijers/groovuebox` (Workers & Pages → Create → import a Git repository) with the settings above and let `main` deploy. If the build log shows a pnpm version other than 12.3.4, set `PNPM_VERSION=12.3.4` in the Worker's build variables. (check: the build log shows Node 26 and pnpm 12.3.4; `curl -sI https://<project>.<account>.workers.dev/sw.js` shows `cache-control: no-cache`; `curl -sI https://<project>.<account>.workers.dev/samples/<folder>/<file>.wav` shows `immutable`; on a phone the app installs, works in airplane mode after the first load, and after another push to `main` the installed app updates on resume)
