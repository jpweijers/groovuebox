# Rename SequencerScheduler to SequenceScheduler

## Goal

The scheduler class has the same name as its file: `src/audio/SequenceScheduler.ts` exports `SequenceScheduler`. The app behaves exactly as before.

## Decisions

- Rename the class, not the file. The file, its spec file and all import paths stay as they are, so ticket 9, which edits `SequenceScheduler.ts` by path, still applies.
- Leave `wave` alone, although the ticket mentions it. Ticket 11 replaces the fixed shape with the sample's real waveform, which makes the name accurate.
- No new test: no behaviour changes. The grep fails before the step and passes after it; the existing tests guard the behaviour.

## Precedents to reuse

- `src/audio/AudioEngine.ts`, `src/audio/TrackChannel.ts` and `src/audio/Bitcrusher.ts`: the file is named after what it holds.
- Ticket 7 (commit `b8a974d`): a change without new behaviour, checked with a negated grep plus `pnpm check`.

## Out of scope

- `wave` in `Parameters.vue` and `HardwareDisplay.vue`, and drawing the real waveform (ticket 11).
- The hard-coded `16` in `advance()` (ticket 9).
- Other names in the scheduler, such as `SchedulerOptions` and the `scheduler` variables.
- Mentions of the old name in `.tickets`, which are a record of earlier work.

## Steps

- [x] **1.** Rename the class `SequencerScheduler` to `SequenceScheduler` in `src/audio/SequenceScheduler.ts`, and update its uses in `src/composables/useGroovebox.ts` and `src/__tests__/SequenceScheduler.spec.ts`, including the `describe` title. (check: `! git grep -n "SequencerScheduler" -- src && pnpm check && pnpm build`)
