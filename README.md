# GrooVue

This template should help get you started developing with Vue 3 in Vite.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Recommended Browser Setup

- Chromium-based browsers (Chrome, Edge, Brave, etc.):
  - [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd)
  - [Turn on Custom Object Formatter in Chrome DevTools](http://bit.ly/object-formatters)
- Firefox:
  - [Vue.js devtools](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/)
  - [Turn on Custom Object Formatter in Firefox DevTools](https://fxdx.dev/firefox-devtools-custom-object-formatters/)

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).

## Project Setup

```sh
pnpm install
```

### Compile and Hot-Reload for Development

```sh
pnpm dev
```

### Run on a phone or tablet

Put the device on the same Wi-Fi, run the line below, open the printed `https://<LAN IP>:5173` Network address, and accept the certificate warning. To test a production build, run `pnpm build && pnpm preview:device` instead and open its Network address, `https://<LAN IP>:4173`. The certificate warning may appear again there.

```sh
pnpm dev:device
```

### Type-Check, Compile and Minify for Production

```sh
pnpm build
```

### Run Unit Tests with [Vitest](https://vitest.dev/)

```sh
pnpm test:unit
```

### Run All Checks

Runs linting, formatting, type-checking and unit tests. [Lefthook](https://lefthook.dev/) also runs this before every commit; the hook is set up by `pnpm install`.

```sh
pnpm check
```

Fix formatting with `pnpm format`.

## Deploy

GrooVueBox is hosted on Cloudflare as a Worker with static assets only (no Worker script). Workers Builds, Cloudflare's Git integration, builds and deploys it from this GitHub repository. Every push to `main` deploys to the production `*.workers.dev` URL; other branches get a preview version. `wrangler.jsonc` names the Worker and serves the files in `dist`. The Worker's build settings are:

- **Build command:** `pnpm build`
- **Deploy command:** `pnpm exec wrangler deploy`
- **Non-production branch deploy command:** `pnpm exec wrangler versions upload`
- **Production branch:** `main`
- **Node version:** taken from `.node-version` (pnpm's version comes from `packageManager` in `package.json`)

`public/_headers` sets the caching: `/sw.js`, `/manifest.webmanifest` and the HTML are never cached, so an installed app picks up a new deploy when it resumes. `/assets/*` and `/samples/*` are cached as immutable for a year.

**Never change a sample in place.** Because `/samples/*` is immutable, browsers keep serving the old file. A changed sample gets a new filename.

## Versions

The version follows semver and lives in `package.json`. A release is a commit tagged `v<version>`; there is no changelog. To release when a set of tickets is done, on a clean `main`:

```sh
pnpm release minor   # or patch, major
git push --follow-tags
```

`pnpm release` bumps `package.json`, commits `Release 0.2.0` and tags it `v0.2.0`. The pre-commit hook runs the checks.

The device header shows the version the app was built as (`build/app-version.ts`):

- `0.2.0`: a clean build of the tag `v0.2.0`.
- `0.2.0+3.b88b2b9`: three commits after `v0.2.0`, at commit `b88b2b9`.
- `0.2.0+b88b2b9`: the tag is not in the clone the build ran in.
- `-dirty` at the end: built with uncommitted changes.

## Party mode

At a party the tablet sits on a table and anybody can grab it. To keep the browser out of the way:

1. **Add it to the home screen.** On iOS: Share → Add to Home Screen. On Android: the browser menu → Install app. Opened from the home screen, GrooVueBox runs fullscreen, without browser bars. In a browser that supports it, the ⛶ button in the top-right corner also goes fullscreen.
2. **Open it once with Wi-Fi.** The first visit caches everything, the samples included, so it keeps working when the party Wi-Fi is bad. The screen stays on while GrooVueBox is open.
3. **Lock the tablet to the app.** On iOS, use Guided Access (Settings → Accessibility → Guided Access, then triple-click the side button). On Android, use screen pinning (Settings → Security → App pinning, then pin the app from the recent apps screen). A web page can't block Android's system back gesture, but screen pinning keeps the app in front.
