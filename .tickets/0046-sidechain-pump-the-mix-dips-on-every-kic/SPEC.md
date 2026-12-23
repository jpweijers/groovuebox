# Sidechain pump: the mix dips on every kick

## Goal
A master effect with one knob, PUMP. On every kick, all other tracks and the reverb dip and come back in time with the tempo. It is saved with the groove and presets can set it. At 0, existing grooves sound as they do now.

## Decisions
- **State:** `pump` in `MASTER_PARAMETERS`: label `PUMP`, 0 to 1, step 0.01, default 0. Saves without it get the default through `toMaster`. The shape of `PersistedState` doesn't change.
- **Routing:** a new gain, the duck, in front of `music`. The kick's channel goes straight into `music`; all other channels and the reverb go into the duck. So the reverb of the kick dips too. The crackle joins later and doesn't dip.
- **No bypass:** the duck always stays in the path. One gain at 1 costs next to nothing, and rewiring could click.
- **What triggers it:** every hit of a track of type `kick` that the engine plays, at the hit's own time, so swing and offset are included. Not a compressor with a sidechain: Web Audio has none.
- **Mute and solo:** a muted kick, or one silenced by another track's solo, still pumps. A kick without a loaded sample doesn't.
- **Depth:** the duck goes down to `1 - pump * velocity`, with the velocity kept between 0 and 1. At full, a hit at full velocity silences the rest for a moment.
- **Curve:** down with a time constant of a few milliseconds, then back up from shortly after the hit, with a time constant of about a fifth of a quarter note, so it is back after about one quarter note at the tempo of that moment. Both with `setTargetAtTime`, which continues from the current level, so a kick during the recovery doesn't jump. The exact times are tuned by ear.
- **Turning the knob** applies from the next kick. At 0, kicks schedule nothing, and a dip that is under way recovers.
- **Stop** cancels the scheduled dips and glides back to 1, so echoes and reverb ring out at full level.
- **Code:** its own class in `src/audio/`, like `TapeWobble` and `DjFilter`. `AudioEngine` finds the track's type and calls it from `playSample` and `stop`.
- **Pages:** MASTER becomes DJ FILTER, CRACKLE, WOBBLE, PUMP. COMP becomes THRESHOLD, RATIO, RELEASE, MAKEUP. The compressor's attack stays in the state, saves and presets, without a knob.
- **Presets:** House, Techno and, more lightly, Afro House. Starting values 0.4, 0.5 and 0.25, tuned by ear. House already pumps a little through its compressor, so check the two together. All others stay at 0.
- **Glossary and architecture notes:** add the pump. The glossary now places master effects between the channels and the compressor and says they take no audio work at neutral; make that true for the pump, which leaves one gain in the path.

## Precedents to reuse
- `djFilter`, `crackle` and `wobble` through state, saves, presets and `setMasterParameter`.
- `glide` for going back to 1 on Stop.
- Tests: `fakeWebAudio.ts` and the specs of the master effects.

## Out of scope
- Saturation on the mix.
- Knobs for the pump's speed or shape, and another trigger than the kick.
- A pump amount per track.
- Showing the pump separately on the display. The mix wave on COMP and MASTER shows it by itself.
- Bringing back the compressor's ATTACK knob elsewhere.

## Steps

- [x] **1.** Add `pump` to the master parameters and build the pump in the engine. (check: tests that a save without `pump` keeps its groove and gets 0; the kick's channel goes into `music` and the other channels and the reverb into the duck; a kick dips at its own time to the depth for its knob and velocity, and other tracks don't trigger it; the recovery follows the tempo; a muted kick and one silenced by a solo still pump; at 0 a kick schedules nothing; Stop cancels the dips and goes back to 1. Then `pnpm check`)
- [x] **2.** Put PUMP on MASTER and RELEASE on COMP, without ATTACK, and update `GLOSSARY.md` and the architecture notes in `CLAUDE.md`. (check: tests of the knobs and their order on both pages; turning PUMP changes the state; a groove's compressor attack stays as saved. Then `pnpm check`)
- [x] **3.** Set `pump` in the House, Techno and Afro House presets. (check: tests that loading each turns it on, and that loading a preset without it turns it off. Then `pnpm check`)
- [x] **4.** Check by hand, on headphones and on an Android device with 8 tracks playing: the pump breathes with the kick at slow and fast tempos; no clicks, also at full, with fast kicks and on Stop; muting the kick keeps the movement; the three presets sound right; no dropouts. Tune the curve and preset values by ear. (check: manual, record the result in the commit message)
