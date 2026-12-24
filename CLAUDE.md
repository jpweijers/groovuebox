# CLAUDE.md

GrooVueBox is a groovebox in the browser: 8 tracks, 16 steps, Vue 3 and the Web Audio API. It runs as an offline PWA, mainly on tablets and phones, so main-thread and audio-thread work matter.

## Commands

Use pnpm, not npm (`npm run check` breaks under npm 12).

```sh
pnpm dev                 # dev server
pnpm dev:device          # over HTTPS on the LAN, for a phone or tablet
pnpm check               # lint, format check, type-check, tests at 100% coverage and fallow audit; also the pre-commit hook
pnpm format              # fix formatting
pnpm build               # type-check and build; does not run lint or tests

pnpm vitest run                                          # all tests once
pnpm vitest run src/__tests__/waveform.spec.ts           # one file
pnpm vitest run src/__tests__/waveform.spec.ts -t "name" # one test
pnpm test:coverage                                       # all tests, with a coverage report in coverage/

pnpm bench:knobs main .  # main-thread work of two git refs (. is the working tree); needs Chrome
pnpm bench:waveform      # time of one waveform computation
```

Linting is type-aware, so a promise that isn't awaited or handled is an error in `.ts` files. Vue files don't get those rules: check promises there yourself. Use `void` only when a rejection really can't happen or doesn't matter.

There is no `test` script: `pnpm test` proves nothing. Run `pnpm check` before calling work done.

## Fallow: unused code, duplication, complexity and layers

`pnpm check` includes `fallow audit`, which compares uncommitted work with the last commit and fails on problems the change introduces, including imports that cross layers (see Architecture). Before merging a branch, also run `pnpm exec fallow audit --base main`.

- Remove unused code instead of keeping it for later. Before deleting something you didn't add, run `pnpm exec fallow dead-code --trace <file>:<export>`.
- Don't add `fallow-ignore` comments, change `.fallowrc.json` or run `fallow fix` without asking.
- Duplication is only a warning, so it doesn't fail the check: read the audit's output and look at every block your change copies.
- For duplication and complexity, only refactor when it makes the code clearer, and stay within the ticket.
- When reviewing: check that findings were really fixed, not hidden with an ignore comment, a config change or a pointless import.

## Releases and samples

- **Every push to `main` deploys to production** (Cloudflare Workers Builds). Other branches get a preview version.
- **Never change a file in `public/samples/` in place.** `public/_headers` caches samples as immutable for a year, so a changed sample needs a new filename.
- Samples are 16-bit FLAC, about a quarter of the size of a 24-bit WAV. Convert a new WAV with `ffmpeg -i in.wav -map 0:a -map_metadata -1 -af aresample=osf=s16:dither_method=triangular -sample_fmt s16 -compression_level 12 out.flac` and don't commit the WAV.
- Name samples `PACK_TYPE_Word_Key.flac`, like `BB_LP_Drift_Bm.flac`: at most 22 characters, or the display cuts them off. A saved groove gets the current samples of its preset (`parseGroovebox`), so renaming one is safe.
- `pnpm release <patch|minor|major>` bumps the version, commits and tags. Only run it when asked.

## Architecture

`GLOSSARY.md` defines the domain terms (sound parameter, channel, performance button, playback, preset, sample library, track type). Use them in code, tests and tickets.

**State flows one way: UI → `useGroovebox` → `audioEngine`.**

- `src/composables/useGroovebox.ts` is a module-level singleton that owns all state. Importing it reads `localStorage`, sets up the watchers and creates the scheduler. Components change state only through the functions it returns. `state` is a computed copy that merges saved and runtime state: assigning to its top-level fields is lost.
- A deep watch there sends every audible change to `audioEngine.update()`, at most once per frame. Functions that change state don't call the engine for it. Saving is debounced, and flushed when the page is hidden.
- `src/audio/AudioEngine.ts` compares the state with what it last applied and only touches what changed. The `AudioContext` is created on Play, because browsers require a tap, so `update()` must also work before `start()`.
- `src/audio/TrackChannel.ts` is one track's effects chain. Effects at neutral are routed around to save audio-thread work. All channels share one reverb and go into one compressor.
- The master effects sit between the channels and the compressor: `src/audio/Pump.ts` dips the reverb and all tracks but the kick, which goes around it, then `src/audio/TapeWobble.ts` bends tracks and reverb, then the crackle joins, then `src/audio/TapeStop.ts` can slow it all down, then `src/audio/DjFilter.ts` filters it. Wobble and filter are wired out at neutral; the pump's one gain always stays in. `playSample` triggers the pump for every hit of the kick, muted or not. `src/audio/CracklePlayer.ts` loops the generated crackle (`crackle.ts`), only during playback. The settings of the master effects are in `master`, next to `compression`.
- `src/audio/SequenceScheduler.ts` schedules hits ahead on the audio clock, driven by a Worker timer (`tickers.ts`) so UI work can't delay it. It reads swing, offset, pitch and decay per hit; these have a `null` setter in `TrackChannel`. It also times the callbacks that update the visible step and hits, `audioEngine.outputLatency` later than the audio clock, so that they match what you hear on a Bluetooth speaker.
- The performance buttons are runtime state: `heldButtons`, and for THROW `thrownTrackId`. The scheduler reads FILL (`src/domain/fill.ts`) and REPEAT for every step it schedules, so they start and stop about 0.1 s ahead. THROW and TAPE reach the engine through `update()`: `src/audio/ThrowEcho.ts` is one shared echo that plays into the pump, and `TapeStop` slows the mix down with a growing delay. The scheduler offers the engine every beat (`bringBackTape`) for the sound to come back on. Both are wired out when not in use.
- `src/audio/SampleLibrary.ts` loads samples for both the engine and the display, without an `AudioContext`. A sample that fails only silences its own track.

**Sound parameters are defined once,** in `src/domain/sound-parameters.ts`: label, default, limits, step. Types, knobs, validation and the bitcrusher's worklet read from there. A new track parameter also needs an entry in `TrackChannel`'s `setters` and a place on a page in `Parameters.vue`. Saves are read by `parseGroovebox` (`src/domain/saved-groovebox.ts`): it completes missing sound parameters, and starts afresh if a save can't be opened. When the shape of `PersistedState` changes, update its checks, or every existing groove is lost or crashes.

**Presets** have one file each in `src/domain/presets/`; `src/domain/presets.ts` lists them in order and applies them. They match tracks by track type, not id, and keep track ids so the engine keeps its channels.

**Displays:** `useWaveform` and `useMixWave` do the Vue and timing side; the calculations are pure functions in `src/audio/waveform.ts` and `mix-wave.ts`. While a knob turns, long samples use an approximate waveform, and an exact one follows 200 ms after the last change.

**Two layouts:** `App.vue` shows `PhoneGroovebox.vue` on a phone in landscape (at most 500px high) and `Groovebox.vue` everywhere else. Turning the phone swaps them: the groove plays on, but the open page and view start at their defaults.

- Both are compositions of the same components in `src/components/Groovebox/`, so a control is built once. A layout sizes a component through a class on its root, or a custom property such as `--button-min-height`. Never use `:deep()` or copy a component for the phone.
- The `compact` prop of `Parameters`, `Sequencer`, `HardwareDisplay` and `HardwareSequencerStep` is their version for the phone. It only changes how they look, never how they work, and without it nothing may move on the original.
- In the Perform view, `Parameters` is hidden but stays mounted, so that a held knob keeps working and its page is remembered. With `visible` false its display does no work.

`src/components/Hardware/` holds the generic controls (knob, button, display); `src/components/Groovebox/` connects them to `useGroovebox`.

**Imports between these layers are restricted** by `boundaries` in `.fallowrc.json`, and `pnpm check` fails on a new violation:

- `src/domain/` imports nothing from the other layers.
- `src/audio/` imports only from `src/domain/`, never from composables or components.
- Generic controls don't know the groovebox: they may use other composables, but not `useGroovebox`, `src/audio/` or `src/domain/`.
- `src/components/Groovebox/` doesn't import `AudioEngine.ts`: changes go through `useGroovebox`. The pure calculations in `src/audio/` are fine.
- Composables don't import `useGroovebox` or components.

Before adding an import between layers, run `pnpm exec fallow guard <file>`: it shows what that file may import. If a change seems to need a forbidden import, move the code or ask. Specs may import anything.

## Tests

Specs are in `src/__tests__/`. jsdom has no Web Audio or Workers: use `fakeWebAudio.ts` and `fakeWorker.ts` from that folder. Because of the singletons, tests that need fresh state call `vi.resetModules()` and then import the module dynamically.

Coverage must stay at 100% for lines, branches, functions and statements (`vitest.config.ts`), or `pnpm check` and the commit fail. Close a gap with a test of real behaviour, or remove code that can never run. Don't lower the threshold, exclude files or add ignore comments. For array reads that are always in bounds, use `!`, not `?? 0`: the fallback is a branch no test can reach.

These fakes can't show how something sounds, looks or feels to touch. Say so when a change needs checking on a real device.

## Tickets

Work is tracked in `.tickets/<id>-<slug>/`: `ticket.md` has the problem and status, and `SPEC.md`, if present, has the decisions and the steps with their checks. Commits for a ticket start with `Ticket <id>: `. Read a ticket's spec before building it, and stay within its "Out of scope".
