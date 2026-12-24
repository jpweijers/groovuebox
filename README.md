# GrooVueBox

A groovebox in the browser. Eight tracks, 16 steps, effects per track and a compressor on the mix. Built with Vue 3 and the Web Audio API.

It's made for a tablet at a party. Anybody can walk up and change the groove. It installs as an app and works offline, so bad party Wi-Fi is not a problem.

## Features

- **8 tracks, 16 steps.** Kick, Snare, Closed Hat, Open Hat, Perc, Bass, Chord and FX. Always in that order. The open hat cuts off the closed hat.
- **15 presets.** Boom Bap, House, Techno, Drill, Jazz, Blues, Neo Soul, Afro House, Drum & Bass, UK Garage, Dubstep, Moombahton, Soul, Trip Hop and Christmas. Each has its own samples, tempo and swing.
- **Velocity per step.** Drag a step up or down.
- **Effects per track.** Volume, pan, reverb, pitch, filter, decay, drive, synced delay and a bitcrusher.
- **Timing per track.** Swing on 8ths or 16ths. Offset pushes a track ahead of or behind the beat. Bars plays a track once every 1, 2, 4, 8 or 16 bars, for long loops.
- **DJ filter**, **vinyl crackle**, **tape wobble** and **compressor** on the mix.
- **Performance buttons.** Hold one to play a fill, repeat the last two steps, throw a track into an echo or stop the tape. Let go and the groove carries on, still on the beat.
- **Mute, solo** and a tempo from 40 to 240 BPM.
- **Saves as you play.** Reload and the groove is still there.

## How to play

- **Tracks** (top left): the arrows switch presets. T01–T08 select a track. Mute and Solo act on the selected track. The four buttons under them work while you hold them and the groove plays:
  - **Fill** adds a snare build-up and extra hats, on a snare and closed hat that have steps.
  - **Repeat** repeats the last two steps. Tracks with Bars above 1 play on.
  - **Throw** sends the selected track into an echo, which rings out after you let go.
  - **Tape** slows everything down until it's silent. Let go, and the groove comes back on the next beat.
- **Parameters** (middle): a display and four knobs. The buttons below switch pages. The COMP and MASTER pages set the DJ filter, the vinyl crackle, the tape wobble and the compressor for the whole mix. The rest act on the selected track.
- **Global** (top right): tempo, Play and Stop. Hold **Clear All** to empty every track. Hold **Reset** to get the preset back.
- **Sequencer** (bottom): tap a step to toggle it. Drag it up or down to set its velocity.

Drag a knob up or down to turn it. Double-tap it to reset it.

## Party mode

At a party the tablet sits on a table and anybody can grab it. To keep the browser out of the way:

1. **Add it to the home screen.** On iOS: Share → Add to Home Screen. On Android: the browser menu → Install app. Opened from the home screen, GrooVueBox runs fullscreen, without browser bars. In a browser that supports it, the ⛶ button in the top-right corner also goes fullscreen.
2. **Open it once with Wi-Fi.** The first visit caches everything, the samples included, so it keeps working when the party Wi-Fi is bad. The screen stays on while GrooVueBox is open.
3. **Lock the tablet to the app.** On iOS, use Guided Access (Settings → Accessibility → Guided Access, then triple-click the side button). On Android, use screen pinning (Settings → Security → App pinning, then pin the app from the recent apps screen). A web page can't block Android's system back gesture, but screen pinning keeps the app in front. It can't block the four- and five-finger gestures of an iPad either, which switch apps when several people play at once: turn them off in Settings → Multitasking & Gestures.

## Development

You need Node (see `.node-version`) and pnpm. Don't use npm. `npm run check` breaks under npm 12.

### Setup

```sh
pnpm install
```

### Run locally

```sh
pnpm dev
```

### Run on a phone or tablet

Put the device on the same Wi-Fi, run the line below, open the printed `https://<LAN IP>:5173` Network address, and accept the certificate warning. To test a production build, run `pnpm build && pnpm preview:device` instead and open its Network address, `https://<LAN IP>:4173`. The certificate warning may appear again there.

```sh
pnpm dev:device
```

### Build

```sh
pnpm build
```

### Unit tests with [Vitest](https://vitest.dev/)

```sh
pnpm test:unit
```

### All checks

Runs linting, formatting, type-checking and unit tests, which must cover 100% of the code (`pnpm test:coverage`). [Lefthook](https://lefthook.dev/) also runs this before every commit; the hook is set up by `pnpm install`.

```sh
pnpm check
```

Fix formatting with `pnpm format`.

### Knob benchmark

Compares how much main-thread work two versions do while playing, untouched and while a knob turns. It builds both, then drives headless Chrome with the CPU slowed down: switch to Techno, select track 8 (a long pad, expensive to draw as a waveform), press Play, play untouched, then turn PITCH on Sound I. Runs alternate between the versions, and it prints a table of means and ranges.

```sh
pnpm bench:knobs                 # main against the working tree
pnpm bench:knobs v0.2.1 main     # any two git refs; . is the working tree
pnpm bench:knobs --runs 5 --cpu 6 --seconds 10 --json results.json
```

It needs Google Chrome or Chromium; set `CHROME` to its path if it isn't found. A desktop doesn't reproduce a phone's stalls one to one: use the numbers to compare versions, and check on the device for the final word.

### Waveform benchmark

Times one waveform run for a short hit and for a long pad, with PITCH changing as while a knob turns:

```sh
pnpm bench:waveform
```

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

## License

The code is [MIT](LICENSE).

The samples in `public/samples/` are not. They belong to their creators. Don't reuse them.
