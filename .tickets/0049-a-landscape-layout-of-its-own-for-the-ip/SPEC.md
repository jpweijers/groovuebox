# A landscape layout of its own for the iPhone

## Goal
On a phone in landscape the groovebox gets its own layout, with controls big enough to play with several fingers and the wood and metal of the original. On an iPhone 13 from the home screen: steps about 40 × 48, track buttons 48 × 53, knobs 60 × 66, page buttons 72 × 44. Tablet, desktop and portrait look and work as they do now. This replaces ticket 18's decision to use one layout everywhere.

## Decisions

### Which layout
- `App.vue` shows `PhoneGroovebox.vue` when `(orientation: landscape) and (max-height: 500px)` matches (`useMediaQuery`), and `Groovebox.vue` otherwise. Any phone gets it, not only an iPhone. Without `matchMedia` it is the original.
- Turning the phone swaps the layouts. The groove and playback carry on. The open page and view start at their defaults again, and a held performance button is released.

### What it looks like
The prototype is the reference: branch `prototype/iphone-layout`, `src/components/Groovebox/PhonePrototype.vue`. Take its sizes and CSS, not its structure.
- **Wood** on both sides, in the strips iOS keeps free: `max(12px, env(safe-area-inset-left/right))`. The metal face fills the rest. No header, screws, section frames or fullscreen button, and no `useFitScale`.
- **Top bar:** Stop, Play, preset, tempo, Sound, Perform, menu. Stop comes before Play, as on the original (the prototype has them the other way around).
- **Always visible:** the 8 tracks in two columns on the left, and the 16 steps in one row. The selected track has an outline, because muted and soloed tracks light up too.
- **Steps** in groups of 4: 14px between the groups and 4px within them. Under each group is a bracket numbered 01 to 04, as small and grey as on the original, partly in the strip at the bottom that iOS keeps free. No step numbers.
- **Sound:** display, 4 knobs, 8 page buttons in one row. While a knob is held, its value shows at double size; with several knobs, all of theirs.
- **Perform:** a strip with the number, sample name and live waveform of the selected track; FILL, REPEAT, THROW and TAPE as large pads; Mute, Solo and the DJ filter.
- **Menu** (•••): Clear All and Reset, still with a hold of half a second. It closes after either one, on a tap outside it, and on a second tap on •••.
- Below 360px of height, as in Safari with its bars, everything is a little lower, as in the prototype.

### How the two layouts share code
No `:deep()` from the phone layout into other components, and no copied logic. The original keeps its class names: `pnpm bench:knobs` uses `.track-grid`, `.preset__name`, `.parameters`, `.encoder-row` and `.play`.
- **Split up:** `Tracks.vue` and `Global.vue` become compositions of small components in `src/components/Groovebox/`, used by both layouts: `PresetPicker`, `TrackButtons`, `MuteSolo`, `PerformanceButtons`, `TransportButtons` and `ResetButtons`. Each has one root element, so that the parent can lay it out with a class. `ResetButtons` emits `done`, which closes the menu.
- **`compact` prop** on `Parameters.vue`, `Sequencer.vue`, `HardwareDisplay.vue` and `HardwareSequencerStep.vue`, off by default. It only changes the styling, plus the hidden step number. Both layouts group the steps by beat in the DOM; on the original the gap between and within the groups stays 9px, so nothing moves.
- **Held knobs:** `HardwareEncoder` gets a `release` event, the counterpart of `grab`, for every way a gesture ends: finger lifted, cancelled, page hidden. `Parameters.vue` uses both to pass the held slots to `HardwareDisplay`, which shows them large only when `compact`.
- **Tempo:** `HardwareEncoder` gets a slot that replaces the drawn knob. The phone puts the tempo number in it, so dragging, double tap and multi-touch are the same code. This replaces the prototype's invisible knob. It drags sideways, right for faster: dragging down from the top of the screen opens the phone's own drawer, and there's no room to drag up. 2px is 1 BPM (400px for the full range), finer than the 125px of the knobs. For this, `HardwareEncoder` gets the props `horizontal` and `dragDistance`, by default off and 125. All other knobs stay vertical.
- **Waveform:** the bars become `HardwareWave.vue` (`bars`, `lit`), used by `HardwareDisplay` and by the Perform strip. The strip shows half the bars, each the higher of two, through a pure function in `src/audio/waveform.ts`; `lit` is halved with them.
- **Only the visible display works:** `Parameters.vue` stays mounted while Perform is open, so that a held knob keeps working and its page is remembered. A `visible` prop, on by default, stops its `useWaveform` and `useMixWave` meanwhile. The strip has its own `useWaveform` and only exists in Perform.
- **Sample name:** the rule in `Parameters.vue` (file name, or else the track type's label) moves to a function in `src/domain/track-types.ts`.
- **Wood:** `HardwareWood.vue`, used by `HardwareDevice.vue` and the new `HardwarePhone.vue`, the shell with the wood and the face. Colours they share go into `main.css`.

## Precedents to reuse
- Multi-touch rules of ticket 21: `@tap` for buttons, and `grab` with the remembered track position in `Parameters.vue` and `Sequencer.vue`. Nothing new is needed for them.
- `useMediaQuery` and its fake `matchMedia` in `src/components/FullscreenButton.vue` and `FullscreenButton.spec.ts`.
- `tap()` in `src/__tests__/tap.ts`, and the multi-finger scenarios in `App.spec.ts`.
- `useWaveform` already gives no bars and does no work for a `null` track, and `useMixWave` does nothing while not `active`.

## Out of scope
- A portrait layout, or a "turn your device" message.
- Changes to how the tablet and desktop layout looks or works.
- Another way to set the tempo, such as tapping it in.
- Remembering the page and view after turning the phone or reloading.
- Changes to the sound engine or the saved state.

## Steps

Every step ends with a green `pnpm check`. Steps 1 to 4 don't change what the original looks like: compare it before and after at 1280 × 800.

- [ ] **1.** Split `Tracks.vue` and `Global.vue` into the shared components. (check: the existing tests in `Tracks.spec.ts`, `Global.spec.ts` and `App.spec.ts` pass unchanged; a new test that `ResetButtons` emits `done` after either hold and not after a short tap; `pnpm bench:knobs main .` still runs)
- [ ] **2.** `HardwareEncoder`: the `release` event, the slot, and the props `horizontal` and `dragDistance`. (check: `HardwareEncoder.spec.ts`: one `release` after a drag, a tap, `pointercancel` and the page being hidden; none from a second finger or without a gesture; with slot content the drawn knob is gone, and dragging and double tap still work; with `horizontal`, right raises and left lowers the value, and up and down do nothing; `dragDistance` sets how far the full range is; the existing tests pass unchanged)
- [ ] **3.** `HardwareWave.vue`, the function that halves the bars, the sample name function, and the `visible` prop on `Parameters.vue`. (check: `waveform.spec.ts`: 254 bars become 127, each the higher of its two; `track-types.spec.ts`: file name with a sample, label without; `Parameters.spec.ts`: not visible → no waveform computed and no mix measured, visible again → the bars are back; the existing waveform tests pass unchanged)
- [ ] **4.** The `compact` prop on `Parameters.vue`, `Sequencer.vue`, `HardwareDisplay.vue` and `HardwareSequencerStep.vue`, with the steps grouped by beat. (check: `Sequencer.spec.ts`: 4 groups of 4 steps, and a tap on step 7 toggles step 7; `Parameters.spec.ts`: with `compact`, the values of two held knobs are large and each goes back when its own finger lifts; without it, none are; the step number is hidden only with `compact`)
- [ ] **5.** `HardwareWood.vue` and `HardwarePhone.vue`, and `PhoneGroovebox.vue` with the top bar, tracks, Sound and steps. Not shown by the app yet. (check: new `PhoneGroovebox.spec.ts`: Stop, Play, preset arrows, track buttons and steps work with taps; dragging the tempo number 40px to the right makes it 20 BPM faster, and a double tap brings back the preset's; the selected track is marked, also when others are muted)
- [ ] **6.** Perform and the menu. (check: `PhoneGroovebox.spec.ts`: Perform shows the number and name of the selected track and follows a new selection; the pads are held and released; Mute, Solo and the DJ filter work; the page chosen in Sound is still open after a visit to Perform; the menu closes after Clear All, after Reset, on a tap outside it and on •••, and a short tap on Clear All does nothing)
- [ ] **7.** `App.vue` chooses the layout. (check: `App.spec.ts` with a fake `matchMedia`: matching → the phone layout, not matching or missing → the original; swapping while playing keeps playing, and releases a held FILL. The multi-finger scenarios also run on the phone layout, plus: a knob held in Sound, Perform opened by a second finger, and the knob let go there → its value isn't large any more and it turns again)
- [ ] **8.** Documentation: the two layouts and the `compact` rule in the architecture notes in `CLAUDE.md`, and **Sound view** and **Perform view** in `GLOSSARY.md`. (check: both are in the files; `pnpm exec fallow audit --base main` is clean, or `--base` the commit before step 1 when working on `main`)
- [ ] **9.** Check by hand with `pnpm build && pnpm preview:device`, and record the result in `ticket.md`. On an iPhone, in Safari and from the home screen: everything fits, the wood looks right around the notch with the phone turned either way, and the brackets are readable next to the home bar; Sound and Perform switch smoothly while playing, the waveform sweeps smoothly, and the tempo can be set precisely, without opening the phone's drawer; FILL held while the DJ filter turns; Mute and Solo by a second finger. Turning the phone to portrait and back while playing keeps the sound going. On a tablet or at 1280 × 800: looks the same as before. (check: every item passes, or has a follow-up ticket)
