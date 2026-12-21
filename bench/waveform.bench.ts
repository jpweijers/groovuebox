// How long one waveform run takes, for a short hit and for a long pad, with PITCH changing as
// while a knob turns. Run with `pnpm bench:waveform`.
import { readFileSync } from 'node:fs'
import { bench, describe } from 'vitest'
import {
  computeApproximateWaveform,
  computeWaveform,
  makeWaveformCopies,
  type WaveformSample,
} from '@/audio/waveform.ts'
import { toTrackParameters } from '@/domain/sound-parameters.ts'

/** Reads a PCM or float WAV, also the extensible format, into one array per channel. */
function readWav(path: string): WaveformSample {
  const file = readFileSync(path)
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
  let format = 0
  let channelCount = 0
  let sampleRate = 0
  let bits = 0

  for (let offset = 12; offset + 8 <= file.byteLength;) {
    const id = file.toString('ascii', offset, offset + 4)
    const size = view.getUint32(offset + 4, true)
    const body = offset + 8

    if (id === 'fmt ') {
      format = view.getUint16(body, true)
      channelCount = view.getUint16(body + 2, true)
      sampleRate = view.getUint32(body + 4, true)
      bits = view.getUint16(body + 14, true)
      // WAVE_FORMAT_EXTENSIBLE: the real format is in the sub-format GUID
      if (format === 0xfffe) format = view.getUint16(body + 24, true)
    } else if (id === 'data') {
      const bytes = bits / 8
      const frames = Math.floor(size / (bytes * channelCount))
      const channels = Array.from({ length: channelCount }, () => new Float32Array(frames))

      for (let frame = 0; frame < frames; frame++) {
        for (let channel = 0; channel < channelCount; channel++) {
          const at = body + (frame * channelCount + channel) * bytes
          channels[channel]![frame] =
            format === 3
              ? view.getFloat32(at, true)
              : bits === 16
                ? view.getInt16(at, true) / 0x8000
                : bits === 24
                  ? (view.getUint8(at) |
                      (view.getUint8(at + 1) << 8) |
                      (view.getInt8(at + 2) << 16)) /
                    0x800000
                  : view.getInt32(at, true) / 0x80000000
        }
      }
      return { channels, sampleRate }
    }

    offset = body + size + (size % 2)
  }

  throw new Error(`No data in ${path}`)
}

const SAMPLES = {
  'short hit (Techno kick)': 'public/samples/techno/BOS_HDT_Kick_One_Shot_Rumble.wav',
  'long pad (Techno track 8)': 'public/samples/techno/BOS_HDT_130_Synth_Pad_Loop_Ground_Fm.wav',
}

describe('computeWaveform while PITCH turns', () => {
  for (const [name, path] of Object.entries(SAMPLES)) {
    const sample = readWav(path)
    const seconds = (sample.channels[0]!.length / sample.sampleRate).toFixed(1)
    const settings = toTrackParameters()
    let pitch = 0

    bench(`${name}, ${seconds} s`, () => {
      // A new pitch each run, as each frame of a turn brings one
      pitch = pitch >= 12 ? -12 : pitch + 1
      computeWaveform(sample, { ...settings, pitch })
    })
  }
})

describe('computeApproximateWaveform while PITCH turns', () => {
  const name = 'long pad (Techno track 8)'
  const copies = makeWaveformCopies(readWav(SAMPLES[name]))!
  const seconds = (copies.mix.length / copies.sampleRate).toFixed(1)
  const settings = toTrackParameters()
  let pitch = 0

  bench(`${name}, ${seconds} s`, () => {
    pitch = pitch >= 12 ? -12 : pitch + 1
    computeApproximateWaveform(copies, { ...settings, pitch })
  })

  // Each setting adds its own work per value. The longest DECAY is the slowest: nothing is cut off
  const filtered = {
    'FILTER turned down': {},
    'FILTER and DRIVE': { distortion: 0.5 },
    'FILTER, DRIVE and BIT DEPTH': { distortion: 1, bitDepth: 4 },
    'FILTER, DRIVE, BIT DEPTH and RATE': { distortion: 1, bitDepth: 4, sampleRateReduction: 16 },
    'FILTER, DRIVE and DECAY': { distortion: 0.5, decay: 1_999 },
  }

  for (const [turned, values] of Object.entries(filtered)) {
    bench(`${name}, ${seconds} s, ${turned}`, () => {
      pitch = pitch >= 12 ? -12 : pitch + 1
      computeApproximateWaveform(copies, { ...settings, pitch, filter: 500, ...values })
    })
  }
})
