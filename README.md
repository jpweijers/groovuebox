# GrooVueBox

![GrooVueBox on a tablet: tracks, a display with four knobs, and a 16-step sequencer](docs/screenshot.png)

A groovebox in the browser, with 8 tracks, 16 steps and live effects.

**[Play it at groovuebox.weijers.tech](https://groovuebox.weijers.tech/)**

It's made for a tablet at a party: anybody can walk up and change the groove. It installs as an app and works offline, so bad party Wi-Fi is not a problem. Built with Vue 3 and the Web Audio API.

## Table of Contents

- [Features](#features)
- [Install](#install)
- [Usage](#usage)
  - [Controls](#controls)
  - [On a phone](#on-a-phone)
  - [Party mode](#party-mode)
- [Development](#development)
  - [Commands](#commands)
  - [Run on a phone or tablet](#run-on-a-phone-or-tablet)
  - [Benchmarks](#benchmarks)
  - [Architecture](#architecture)
- [Deployment](#deployment)
- [Releases](#releases)
- [Maintainers](#maintainers)
- [Contributing](#contributing)
- [License](#license)

## Features

- **8 tracks, 16 steps**, with a velocity per step. The tracks are always Kick, Snare, Closed Hat, Open Hat, Perc, Bass, Chord and FX.
- **15 presets**, each with its own samples, tempo and swing: Boom Bap, House, Techno, Drill, Jazz, Blues, Neo Soul, Afro House, Drum & Bass, UK Garage, Dubstep, Moombahton, Soul, Trip Hop and Christmas.
- **Effects per track:** volume, pan, reverb, pitch, filter, drive, synced delay, an attack, hold and decay envelope, and a bitcrusher.
- **Timing per track:** swing on 8ths or 16ths, an offset ahead of or behind the beat, and Bars, which plays a long loop once every 1, 2, 4, 8 or 16 bars.
- **Effects on the mix:** DJ filter, vinyl crackle, tape wobble, a pump that dips the other tracks on every kick, and a compressor.
- **Performance buttons:** hold one to play a fill, repeat the last two steps, throw a track into an echo or stop the tape.
- **Tempo from 40 to 240 BPM.** Perc, bass, chord and FX speed up and slow down with it, and change pitch, like on a turntable.
- **In sync with Bluetooth speakers:** the displays wait for the sound, if the browser reports the speaker's delay.
- **Saves as you play:** reload and the groove is still there.

## Install

You need [Node](https://nodejs.org/) (see [`.node-version`](.node-version)) and [pnpm](https://pnpm.io/). Don't use npm: `npm run check` breaks under npm 12.

```sh
git clone https://github.com/jpweijers/groovuebox.git
cd groovuebox
pnpm install
```

## Usage

Open [groovuebox.weijers.tech](https://groovuebox.weijers.tech/) and press Play. To run it from your clone, start the development server and open the URL it prints:

```sh
pnpm dev
```

### Controls

Drag a knob up or down to turn it. Double-tap it to reset it.

| Part                    | What it does                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **Tracks** (top left)   | The arrows switch presets. T01–T08 select a track. Mute and Solo act on the selected track.                                            |
| **Parameters** (middle) | A display and four knobs. The buttons below switch pages. COMP and MASTER act on the whole mix, the other pages on the selected track. |
| **Global** (top right)  | Tempo, Play and Stop. Hold **Clear All** to empty every track. Hold **Reset** to get the preset back.                                  |
| **Sequencer** (bottom)  | Tap a step to toggle it. Drag it up or down to set its velocity.                                                                       |

The four performance buttons, under the tracks, work while you hold them and the groove plays:

- **Fill** adds a snare build-up and extra hats, on a snare and closed hat that have steps.
- **Repeat** repeats the last two steps. Tracks with Bars above 1 play on.
- **Throw** sends the selected track into an echo, which rings out after you let go.
- **Tape** slows everything down until it's silent. Let go, and the groove comes back on the next beat.

### On a phone

A phone in landscape gets its own layout with two views. **Sound** has the display and knobs. **Perform** has large performance buttons, Mute, Solo and the DJ filter. Drag the tempo sideways. Clear All and Reset are under **•••**.

### Party mode

At a party the tablet sits on a table and anybody can grab it. To keep the browser out of the way:

1. **Add it to the home screen.** On iOS: Share → Add to Home Screen. On Android: the browser menu → Install app. Opened from the home screen, it runs without browser bars. In a browser that supports it, the ⛶ button in the top-right corner also goes fullscreen.
2. **Open it once with Wi-Fi.** The first visit caches everything, samples included. The screen stays on while GrooVueBox is open.
3. **Lock the tablet to the app.**
   - **iOS:** turn on Guided Access in Settings → Accessibility → Guided Access, then triple-click the side button.
   - **Android:** turn on Settings → Security → App pinning, then pin the app from the recent apps screen. The system back gesture can't be blocked, but pinning keeps the app in front.
   - **iPad:** also turn off the four- and five-finger gestures in Settings → Multitasking & Gestures. They switch apps when several people play at once.

## Development

### Commands

| Command              | What it does                                                                   |
| -------------------- | ------------------------------------------------------------------------------ |
| `pnpm dev`           | Starts the development server                                                  |
| `pnpm check`         | Runs all checks: lint, format, types, tests and [fallow](https://fallow.tools) |
| `pnpm format`        | Fixes the formatting                                                           |
| `pnpm test:unit`     | Runs the tests with [Vitest](https://vitest.dev/), again on every change       |
| `pnpm test:coverage` | Runs the tests once, with a coverage report in `coverage/`                     |
| `pnpm build`         | Checks the types and builds into `dist/`                                       |

[Lefthook](https://lefthook.dev/) runs `pnpm check` before every commit. `pnpm install` sets up the hook. The tests must cover 100% of the code.

### Run on a phone or tablet

Put the device on the same Wi-Fi and run:

```sh
pnpm dev:device
```

Open the `https://<LAN IP>:5173` address it prints and accept the certificate warning. To test a production build, run `pnpm build && pnpm preview:device` and open `https://<LAN IP>:4173` instead.

### Benchmarks

`pnpm bench:knobs` compares the main-thread work of two versions while playing, untouched and while a knob turns. It builds both and drives headless Chrome with the CPU slowed down.

```sh
pnpm bench:knobs                 # main against the working tree
pnpm bench:knobs v0.2.1 main     # any two git refs; . is the working tree
pnpm bench:knobs --runs 5 --cpu 6 --seconds 10 --json results.json
```

It needs Google Chrome or Chromium. Set `CHROME` to its path if it isn't found. A desktop doesn't reproduce a phone's stalls one to one: use the numbers to compare versions, and check on the device for the final word.

`pnpm bench:waveform` times one waveform computation, for a short hit and for a long pad.

### Architecture

State flows one way: components → `useGroovebox` → `audioEngine`. The layers in `src/` may only import in one direction, which `pnpm check` enforces.

- [`docs/audio-engine.html`](docs/audio-engine.html) has diagrams of the signal path, the timing and the layers. GitHub shows its source, so open it from your clone.
- [`CLAUDE.md`](CLAUDE.md) describes the architecture, the conventions and how to add samples and sound parameters.
- [`GLOSSARY.md`](GLOSSARY.md) defines the terms used in the code.

## Deployment

GrooVueBox runs on Cloudflare as a Worker with static assets only. **Every push to `main` deploys to production**, at [groovuebox.weijers.tech](https://groovuebox.weijers.tech/). Other branches get a preview version. Workers Builds, Cloudflare's Git integration, does this with these settings:

| Setting                              | Value                                                  |
| ------------------------------------ | ------------------------------------------------------ |
| Build command                        | `pnpm build`                                           |
| Deploy command                       | `pnpm exec wrangler deploy`                            |
| Non-production branch deploy command | `pnpm exec wrangler versions upload`                   |
| Production branch                    | `main`                                                 |
| Node version                         | From `.node-version`; pnpm's comes from `package.json` |

[`wrangler.jsonc`](wrangler.jsonc) names the Worker and serves `dist/`. [`public/_headers`](public/_headers) sets the caching: the HTML, `/sw.js` and `/manifest.webmanifest` are never cached, so an installed app picks up a new deploy when it resumes.

**Never change a sample in place.** `/assets/*` and `/samples/*` are cached as immutable for a year, so browsers would keep playing the old file. Give a changed sample a new filename.

## Releases

Versions follow [semver](https://semver.org/). A release is a commit tagged `v<version>`; there is no changelog. On a clean `main`:

```sh
pnpm release minor   # or patch, major
git push --follow-tags
```

`pnpm release` updates `package.json`, commits and tags. The app shows its version in the header:

| Version           | Meaning                                           |
| ----------------- | ------------------------------------------------- |
| `0.2.0`           | A clean build of the tag `v0.2.0`                 |
| `0.2.0+3.b88b2b9` | Three commits after `v0.2.0`, at commit `b88b2b9` |
| `0.2.0+b88b2b9`   | The tag is not in the clone the build ran in      |
| `…-dirty`         | Built with uncommitted changes                    |

## Maintainers

[@jpweijers](https://github.com/jpweijers)

## Contributing

Ask questions and report bugs in the [issues](https://github.com/jpweijers/groovuebox/issues). Pull requests are welcome. For a larger change, open an issue first. Run `pnpm check` before you open a pull request.

## License

[MIT](LICENSE) © Jean-Paul Weijers, for the code only.

The samples in `public/samples/` are not covered by it. They belong to their creators. Don't reuse them.
