# Varispeed: T05–T08 follow the tempo, like a turntable

## Goal
Perc, bass, chord and FX speed up and slow down with the tempo, and their pitch with it. Loops stay in step with the drums, also while someone turns the tempo knob. Kick, snare and hats keep their pitch. At a preset's own tempo everything sounds as it does now.

## Decisions
- **Who follows:** T05–T08, by track type. `TRACK_TYPES` says for each type whether it follows the tempo. No mark in presets, nothing new in saves.
- **Always on:** no switch and no new knob.
- **Speed:** `tempo / tempo of the preset`, times the PITCH knob's `2^(pitch / 12)`. No limit: Boom Bap at 240 plays 3.1 times as fast.
- **The preset's tempo** comes from the current preset, with the existing rule that an unknown name counts as the first one. Each hit carries it, or `null` if its track doesn't follow the tempo.
- **A sounding hit follows the tempo from step to step.** The scheduler passes a changed tempo on with the time of the step at which it starts, in time order with the hits. So a hit that is dispatched later, or has an early offset, misses no change. The speed changes at that exact time, without a glide, which would make the loop drift.
- **Another preset during playback:** a hit keeps the tempo of the preset it started in. The old loop therefore moves to the new tempo and stays in step until it is replaced. The jump in pitch is accepted.
- **PITCH** still applies from the next hit. It still changes a loop's length, as now.
- **ATTACK, HOLD, DECAY and OFFSET** stay in milliseconds.
- **Display:** the waveform doesn't change with the tempo and isn't recomputed for it. The playhead follows the speed, also halfway through a hit and after selecting another track. Away from the preset's tempo the drawn envelope is slightly too long or too short. Accepted.
- **Resetting the tempo knob** goes to the current preset's tempo instead of 90.

## Precedents to reuse
- `chokeGroup` in `TRACK_TYPES`, for a property per track type.
- `pitch` and `decay`, which go through `Hit`, the scheduler and `CurrentHit`.
- `scheduledHits` and `dispatchHits` in `SequenceScheduler`, for passing changes on in time order.
- `getTempo` in the scheduler's options, for reading the preset's tempo.
- `currentPresetIndex` in `useGroovebox`.
- Tests: `fakeWebAudio.ts` and the existing specs of the files below.

## Out of scope
- Time-stretching that keeps the pitch, and slices.
- A tempo per sample, and loops on T01–T04 that follow.
- Half or double speed at extreme tempos.
- Making PITCH keep a loop's length.
- Changing presets or samples.

## Steps

- [x] **1.** Hits on T05–T08 start at the speed of the tempo. (check: tests that at the preset's tempo the speed is only that of PITCH; at double the tempo T05–T08 play twice as fast and T01–T04 don't change; PITCH and tempo multiply; an unknown preset name uses the first preset's tempo. Then `pnpm check`)
- [x] **2.** A sounding hit follows the tempo. (check: tests that a tempo change sets the speed at the time of the next scheduled step; over a turn of several tempos a four-bar loop has played exactly four bars after 64 steps; a hit with an early offset misses no change; an unchanged tempo schedules nothing; T01–T04 don't change; after a preset change the old loop follows the new tempo, measured against its own preset. Then `pnpm check`)
- [x] **3.** Resetting the tempo knob goes to the preset's tempo. (check: tests in `Global.spec.ts` that a reset gives the current preset's tempo, also after choosing another preset. Then `pnpm check`)
- [x] **4.** Try it on a tablet before building the rest: turning the tempo is fun; the loops of Boom Bap, Drill and Christmas stay with the drums while turning; nothing clicks; Android has no dropouts; the extremes and a preset change during a loop are acceptable. If it isn't fun, stop here and don't merge. (check: manual, record the result in the ticket)
- [x] **5.** The playhead follows the speed, and `GLOSSARY.md` gets "Varispeed". (check: tests that at double the tempo the playhead moves twice as fast; a change halfway continues from where it was, without a jump; a hit stays lit until its sample or its envelope ends; selecting another track during its loop shows the right place; a tempo change doesn't recompute the bars. Then `pnpm check`)
