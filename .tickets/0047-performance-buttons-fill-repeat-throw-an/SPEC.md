# Performance buttons: FILL, REPEAT, THROW and TAPE

## Goal
Four buttons at the bottom of the Tracks panel that do something for as long as you hold them. Let go, and the groove carries on, still on the beat. They never change the saved groove, and cost no audio work when not in use.

## Decisions

**The buttons**
- **Place:** two rows of two under Mute and Solo: FILL and REPEAT, then THROW and TAPE. In amber, lit while held. They stand at the bottom of the panel, apart from Mute and Solo. The device doesn't grow.
- **A new mode in `HardwareButton`**, next to `hold`: it emits a press at once and a release when the finger lifts. It captures the pointer, so sliding off doesn't end it. A cancelled or lost pointer and unmounting count as a release. A second finger on the same button is ignored.
- **State:** which buttons are held is runtime state in `useGroovebox`, never saved. When the page is hidden, all are released.
- **While stopped** the buttons light up but do nothing. FILL and REPEAT also work when Play is pressed while they are held.
- **Several at once** is allowed. Another preset while holding: the button carries on with the new groove.
- **Step lights** keep following the groove underneath, for all four.

**FILL and REPEAT: in the scheduler**
- Both start and end at the next step that isn't scheduled yet, so about 0.1 s ahead, plus the earliest offset. The step count and the bars carry on underneath.
- **FILL** is one pattern of 16 steps for all genres, for the snare and the closed hat, in the notation of the presets. The snare builds up to sixteenths in the last beat. It plays each preset's own samples.
  - It only adds hits on steps where the track has none. The groove's own hits keep their velocity.
  - It only plays on tracks with at least one active step. Otherwise it would give away the easter eggs in the Christmas preset, whose hats have samples but no steps.
  - Muted tracks stay muted. BARS doesn't hold fill hits back, and fill hits don't count for BARS.
- **REPEAT** repeats the last two steps, an eighth, before the step at which it starts. What plays comes from the repeated step; the timing, including swing, from the step the groove is really on.
  - Tracks with BARS above 1 carry on as normal: they are long loops, and restarting them would put them out of step.
  - Hits that are already sounding ring on. If the two steps are empty, only those are heard. Accepted.
  - With FILL held too, the fill of the repeated step is repeated.

**THROW: one shared echo**
- It sends the track that was selected when the button was pressed, also after another one is selected. Taken after the track's mute, so a muted track throws nothing. The track itself keeps sounding.
- The echo comes back every dotted eighth at the current tempo, with a feedback of about 0.6. It goes into the pump, with the other tracks.
- Every throw gets its own send gain, which glides open and shut and is removed after the glide. So a new throw on another track can't cut off the one before.
- The delay is wired in at the first throw and wired out when its echoes have died away. After Stop the echoes ring out.

**TAPE: a delay on the whole mix**
- Not by changing the speed of every hit: a growing delay lowers the pitch of everything at once, echoes, reverb and crackle included. It doesn't touch varispeed. It sits between `master` and the DJ filter.
- **Down:** starts right away. The speed goes from normal to zero in two quarter notes at the current tempo, so the delay grows as `t² / (2 × duration)`, to at most 1.5 s at 40 BPM. The sound fades out at the end. Then the delay goes back to 0 in silence.
- **Up:** the groove plays on underneath, unheard. After letting go, the sound comes back on the next beat that isn't scheduled yet, early enough not to cut off hits with an early offset. Loops are then where they would have been.
- **Letting go before it has stopped** fades out quickly and also comes back on that beat.
- **Pressing again** before the sound is back keeps it silent until the next release.
- **Stop** keeps it silent. Play always starts with sound, and TAPE then needs a new press.
- Wired out when not in use, with the delay at 0.

**Documents:** "Performance button" in `GLOSSARY.md`, the architecture notes in `CLAUDE.md`, and the README's features and how to play.

## Precedents to reuse
- Pointer capture and the pointer tests of `HardwareButton`.
- `getTempo` in the scheduler's options, for reading which buttons are held.
- `scheduledEvents` in `SequenceScheduler`, for bringing the sound back at a beat.
- The parser of preset steps, for the fill pattern.
- `delayTailSeconds` and `skipDelayAfterTail` in `TrackChannel`, and the way `TapeWobble` wires itself in and out.
- `fakeWebAudio.ts`, which may need `setValueCurveAtTime`.

## Out of scope
- Latching a button, recording what you play, and saving it with the groove.
- Knobs or choices for the fill, the repeat's length, the echo or the tape's speed.
- A fill per preset.
- Operating the buttons with a keyboard.
- Showing the effects separately on the display.

## Steps

- [ ] **1.** The button mode and FILL. (check: tests that press and release are emitted once each, also after sliding off, a cancelled pointer, a second finger and unmounting; hiding the page releases; FILL adds the pattern's hits from the next unscheduled step and stops after release; own hits keep their velocity; tracks without steps stay silent; BARS is unaffected; the saved steps don't change. Then `pnpm check`)
- [ ] **2.** Try FILL on a tablet: it is easy to hold while turning a knob, it sounds right in at least Boom Bap, House, Drill and Christmas, and the panel still fits at 1280 × 800. Tune the pattern by ear. (check: manual, record the result in the ticket)
- [ ] **3.** REPEAT. (check: tests that it repeats the two steps before its start, also across the bar line; swing follows the real step; tracks with BARS above 1 play as normal; after release the groove is at the step where it would have been; FILL and REPEAT together repeat the fill. Then `pnpm check`, and try it on a tablet)
- [ ] **4.** THROW. (check: tests that only the track selected at the press is sent, also after selecting another; a muted track sends nothing; the echo time follows the tempo; a second throw doesn't cut off the first; the delay is wired out only after its echoes; before the first throw it doesn't exist. Then `pnpm check`, and try it on a tablet)
- [ ] **5.** TAPE. (check: tests of the delay curve and its limit at 40 BPM; the sound comes back on the next unscheduled beat and before an early hit; letting go early, pressing again, Stop and Play behave as decided; the delay is wired out afterwards. Then `pnpm check`, and try it on a tablet)
- [ ] **6.** Update `GLOSSARY.md`, `CLAUDE.md` and the README. (check: read them against the code, then `pnpm check`)
- [ ] **7.** Check by hand, on headphones and on an Android device with 8 tracks playing: no clicks when pressing and letting go; no dropouts, also with all four held; no button gets stuck after switching apps; the echo and the tape stop sound right. Tune by ear. (check: manual, record the result in the commit message)
