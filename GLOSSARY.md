# Glossary

**Sound parameter**: a setting that shapes how a track or the whole mix sounds or is timed, with a default and allowed values. Defined in `src/domain/sound-parameters.ts`. Tempo, steps, mute, solo and choke groups are not sound parameters.

**Channel**: the effects chain a track plays through, from crusher to mute. Defined in `src/audio/TrackChannel.ts`. Every track with a sample has its own channel, and all channels come together in the compressor.

**Preset**: a complete groove built into the code: tempo, steps per track and optional sound parameters, matched to tracks by name. The first preset in `PRESETS` is the starting groove that Reset goes back to. Defined in `src/domain/presets.ts`.
