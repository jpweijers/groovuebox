# Glossary

**Sound parameter**: a setting that shapes how a track or the whole mix sounds or is timed, with a default and allowed values. Defined in `src/domain/sound-parameters.ts`. Tempo, steps, mute, solo and choke groups are not sound parameters.

**Channel**: the effects chain a track plays through, from crusher to mute. Defined in `src/audio/TrackChannel.ts`. Every track with a sample has its own channel, and all channels come together in the master effects and the compressor.

**Master effect**: an effect on the whole mix with one knob, between the channels and the compressor, like the DJ filter, the crackle, the wobble and the pump. At neutral it takes no audio work, except for the pump, which leaves one gain in the path. Its setting is in `master`, saved with the groove and set by presets.

**Perform view**: the part of the phone layout for playing live: the performance buttons as large pads, Mute, Solo and the DJ filter, under a strip with the sample and waveform of the selected track. It takes the place of the Sound view. Defined in `src/components/Groovebox/Perform.vue`.

**Performance button**: a button that does something for as long as it is held, and never changes the saved groove. Which ones are held is runtime state. FILL adds a fill to the snare and the closed hat. REPEAT repeats the last two steps, except on tracks that play once in several bars. THROW sends the track that was selected at the press into a shared echo. TAPE slows the whole mix down to silence, and the groove comes back on the next beat.

**Playback**: whether the groovebox is playing, which step it is on, and the hits sounding right now. It moves on its own while playing and is never saved. Solo is not part of playback.

**Preset**: a complete groove built into the code: tempo, steps per track and optional sound parameters, matched to tracks by track type. The first preset in `PRESETS` is the starting groove. Reset goes back to the current preset, which the state keeps by name. Each has its own file in `src/domain/presets/`, and `src/domain/presets.ts` lists them in order.

**Pump**: the master effect that makes all other tracks and the reverb dip on every kick and come back in time with the tempo, also while the kick is muted or silenced by a solo. The kick itself doesn't dip, and neither does the crackle. Defined in `src/audio/Pump.ts`.

**Sample library**: loads each sample once, without an AudioContext, and remembers which samples failed to load until the next Play. The engine plays from it and the display draws from it. Defined in `src/audio/SampleLibrary.ts`.

**Varispeed**: perc, bass, chord and FX speed up and slow down with the tempo, and their pitch with it, like a turntable's pitch slider. Kick, snare and hats don't. The speed is the tempo divided by the tempo of the preset the hit started in, on top of its PITCH.

**Sound view**: the part of the phone layout for shaping the sound: the display, four knobs and the pages with sound parameters. It is open at the start, and shares its place with the Perform view. The original layout has no views: everything is on it at once.

**Track type**: what a track is for: kick, snare, closed hat, open hat, perc, bass, chord or FX. Every track has one, and every genre uses the same 8 types in the same order, so T01 is always the kick. The type sets the track's label and choke group. Defined in `src/domain/track-types.ts`.
