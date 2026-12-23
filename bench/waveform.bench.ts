// How long one waveform run takes, for a short hit and for a long pad, with PITCH changing as
// while a knob turns. Run with `pnpm bench:waveform`.
import { execFileSync } from 'node:child_process'
import { bench, describe } from 'vitest'
import {
  computeApproximateWaveform,
  computeWaveform,
  makeWaveformCopies,
  type WaveformSample,
} from '@/audio/waveform.ts'
import { toTrackParameters } from '@/domain/sound-parameters.ts'

const SAMPLE_RATE = 44_100

/** Decodes a sample to stereo with ffmpeg, which has to be installed. */
function readSample(path: string): WaveformSample {
  const args = ['-v', 'error', '-i', path, '-ac', '2', '-ar', `${SAMPLE_RATE}`, '-f', 'f32le', '-']
  const bytes = execFileSync('ffmpeg', args, { maxBuffer: 256 * 1024 * 1024 })
  const frames = bytes.byteLength / 8
  const readChannel = (channel: number) =>
    Float32Array.from({ length: frames }, (_, frame) =>
      bytes.readFloatLE((frame * 2 + channel) * 4),
    )

  return { channels: [readChannel(0), readChannel(1)], sampleRate: SAMPLE_RATE }
}

const SAMPLES = {
  'short hit (Techno kick)': 'public/samples/techno/BOS_HDT_Kick_One_Shot_Rumble.flac',
  'long pad (Techno track 8)': 'public/samples/techno/BOS_HDT_130_Synth_Pad_Loop_Ground_Fm.flac',
}

describe('computeWaveform while PITCH turns', () => {
  for (const [name, path] of Object.entries(SAMPLES)) {
    const sample = readSample(path)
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
  const copies = makeWaveformCopies(readSample(SAMPLES[name]))!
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
