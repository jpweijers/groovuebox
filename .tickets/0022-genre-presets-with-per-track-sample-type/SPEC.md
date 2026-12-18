# Genre presets with per-track sample types

## Goal
At a party, anyone can switch the groovebox between four genres (Boom Bap, House, Techno, Trap) by holding a button in the Tracks section. Each genre brings its own groove, tempo, sounds and samples. Every genre uses the same 8 track types in the same order, so T01 is always the kick and T02 always the snare. The display shows the sample's file name, pack-style, like `KCK_909_Punchy_03.wav`.

## Decisions
- **Track types**, fixed order, the same in every genre:
  | Track | Type | Label | Choke group |
  |---|---|---|---|
  | T01 | `kick` | Kick | – |
  | T02 | `snare` | Snare | – |
  | T03 | `closedHat` | Closed Hat | 1 |
  | T04 | `openHat` | Open Hat | 1 |
  | T05 | `perc` | Perc | – |
  | T06 | `bass` | Bass | – |
  | T07 | `chord` | Chord | – |
  | T08 | `fx` | FX | – |
  A track gets `type` in place of `name`. Presets match tracks by type instead of by name.
- **Samples**: one folder per genre, `public/samples/<folder>/`. A preset lists a file name per type, e.g. `kick: { steps: '…', sample: 'KCK_909_Punchy_03.wav' }`. The user names and adds the files. A type without a sample, or a listed file that doesn't exist (yet), is a silent track, with no error, and the rest keeps playing.
- **Existing samples** move to `public/samples/boom-bap/` with pack-style names: `BB_KCK_Dusty_01.wav`, `BB_SNR_Crack_04.wav`, `BB_HAT_Closed_02.wav`, `BB_HAT_Open_01.wav`, `BB_BASS_80_Gm.wav`, `BB_FX_JazzLoop_90.wav`. Perc and Chord stay empty in Boom Bap.
- **Presets**, in this order: Boom Bap (90 BPM, unchanged groove, stays first and is still the starting groove), House (124), Techno (130), Trap (140, half-time feel). Claude writes the patterns and placeholder file names for House, Techno and Trap. The user tweaks them by ear and adds the files.
- **The current preset** is stored in the persisted state by name. Reset goes back to the current preset's groove, not always to Boom Bap. Clear All keeps its samples and preset, and only empties the groove as it does today.
- **Picker**: a new row in the Tracks section under Mute/Solo: `◀` button, an LCD with the preset name, `▶` button. Both buttons use the existing `hold` (1 second) and wrap around at the ends. Loading a preset works like Reset: playback keeps running or stays stopped, solo is cleared, track ids and the selected track stay.
- **Switching samples while playing**: the new sample loads in the background, and the track plays it from the first hit after it has loaded. Until then the track plays its old sample.
- **Display**: where the track name is now, it shows the file name with `.wav`, e.g. `BB_KCK_Dusty_01.wav`. A track without a sample shows its type label ("Perc").
- **Old saves** (tracks without a `type`, pointing at the old sample paths) are replaced by a fresh starting groove once, on load.

## Precedents to reuse
- `src/domain/presets.ts`: `Preset`, `parseSteps`, `applyPreset`, `PRESETS`. Extend them, don't write a second preset mechanism.
- `src/domain/create.ts` and `toTrackParameters()` / `toCompression()` for building state. `ChokeGroup` from `choke-groups.enum.ts`.
- `resetToStartingGroove()` in `useGroovebox.ts`, for how loading a preset replaces state and leaves playback alone. Changes reach the engine through the existing `watch`.
- The migration loop at the top of `useGroovebox.ts` ("Saved grooveboxes can predate…") for handling old saves.
- `AudioEngine.loadSample` / `loadOnce` for loading. `SequenceScheduler` already skips tracks without `sampleUrl`.
- `HardwareButton` `hold` / `@hold`, `HardwareLCD`, as in `Global.vue`.
- Tests: `presets.spec.ts`, `useGroovebox.spec.ts`, `AudioEngine.spec.ts` with `fakeWebAudio.ts`, `Parameters.spec.ts`, `Global.spec.ts` as the model for a new `Tracks.spec.ts`. `GLOSSARY.md` for "Track type".

## Out of scope
- The actual House, Techno and Trap sample files: the user adds them.
- User-made or saved presets, and editing presets in the app.
- Choosing a sample per track by hand, or mixing samples from different genres.
- More than 8 tracks, or a different set of types per genre.
- Any change to Global, or to the layout beyond the new row in Tracks.

## Steps

- [ ] **1.** Add track types: `TRACK_TYPES` in `src/domain/track-types.ts` (type, label, choke group, in the order above). `Track` gets `type` in place of `name`, and `createGroovebox()` builds the 8 tracks from `TRACK_TYPES`. Update the code and tests that use `name`. Add "Track type" to `GLOSSARY.md`. (check: `pnpm test:unit --run`: a new groovebox has the 8 types in order with choke group 1 on both hats; all tests green)
- [ ] **2.** Presets match by type and carry samples: `Preset` gets `folder`, `tracks` keyed by type, and an optional `sample` file name per track. `applyPreset` also sets every track's `sampleUrl` (`/samples/<folder>/<file>`, or `''` with no sample) and the current preset's name in the state. Move and rename the Boom Bap samples (`git mv`), and `createGroovebox()` takes its samples from `PRESETS[0]`. (check: `pnpm test:unit --run presets`: a wrecked state becomes exactly Boom Bap, including the sample URLs and the preset name; a type the preset doesn't name gets `sampleUrl ''`; every Boom Bap sample file exists in `public/`)
- [ ] **3.** Old saves: on load, a saved state whose tracks have no `type` is replaced by `createGroovebox()`. (check: `pnpm test:unit --run useGroovebox`: an old-style save under `groovebox` becomes a fresh Boom Bap groove; a current save is kept as it is)
- [ ] **4.** `AudioEngine` follows sample changes: when a track's `sampleUrl` changes it loads the new sample, and the track plays it from the first hit after it has loaded, keeping its channel's effects. A sample that fails to load makes only that track silent: `start` still succeeds and no hit throws. (check: `pnpm test:unit --run AudioEngine`: after a URL change the next hit plays the new buffer once it has loaded and the old one before; a failing fetch leaves the track silent while the others play)
- [ ] **5.** Add House (124), Techno (130) and Trap (140) to `PRESETS`, after Boom Bap, with patterns for all 8 types, swing where it suits, and pack-style file names in folders `house`, `techno` and `trap`. (check: `pnpm test:unit --run presets`: four presets in this order with these tempos, every step text valid, every type in every preset has a sample file name, names unique)
- [ ] **6.** In `useGroovebox`, add `nextPreset()` and `previousPreset()`, which wrap around and load the preset like Reset does, and make `resetToStartingGroove()` apply the *current* preset. (check: `pnpm test:unit --run useGroovebox`: next from Trap gives Boom Bap and previous gives Trap; playing stays playing, stopped stays stopped; solo cleared; ids and selected track kept; Reset after switching to House gives House)
- [ ] **7.** The display shows the selected track's file name with `.wav` where the track name is now, or the type label when the track has no sample. (check: `pnpm test:unit --run Parameters`: the Kick track shows `BB_KCK_Dusty_01.wav`, the Perc track in Boom Bap shows `Perc`)
- [ ] **8.** In `Tracks.vue`, add the row `◀` · LCD with the preset name · `▶` under Mute/Solo, with both buttons `hold`. (check: `pnpm test:unit --run Tracks`: a tap does nothing, a 1-second hold on ▶ / ◀ calls `nextPreset` / `previousPreset`, the LCD shows the current preset's name; then `pnpm check` is green; by hand on phone and tablet: the row fits without the layout changing elsewhere, switching while playing comes in without a gap)
