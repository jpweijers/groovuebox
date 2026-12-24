import { vi } from 'vitest'

/** Minimal Web Audio stand-in: jsdom has none. Records the last value each parameter was sent to. */
export type FakeParamEvent = {
  method: string
  value: number
  time: number
  /** Only of a curve. */
  curve?: number[]
  duration?: number
}

export class FakeParam {
  /** What is scheduled, in call order. */
  events: FakeParamEvent[] = []
  constructor(public value = 0) {}
  private record(method: string, value: number, time: number) {
    this.events.push({ method, value, time })
    this.value = value
  }
  setValueAtTime(value: number, time = 0) {
    this.record('setValueAtTime', value, time)
  }
  setTargetAtTime(value: number, time = 0, _timeConstant?: number) {
    this.record('setTargetAtTime', value, time)
  }
  linearRampToValueAtTime(value: number, time = 0) {
    this.record('linearRampToValueAtTime', value, time)
  }
  exponentialRampToValueAtTime(value: number, time = 0) {
    this.record('exponentialRampToValueAtTime', value, time)
  }
  setValueCurveAtTime(curve: Float32Array, time: number, duration: number) {
    this.record('setValueCurveAtTime', curve[curve.length - 1]!, time)
    Object.assign(this.events[this.events.length - 1]!, { curve: [...curve], duration })
  }
  /** Like a browser: drops the events from `time` on. `.value` stays as it was. */
  cancelScheduledValues(time: number) {
    this.events = this.events.filter((event) => event.time < time)
  }
}

export class FakeNode {
  readonly outputs: FakeNode[] = []
  /** Everything this node was ever connected to, also after a `disconnect()`. */
  readonly everConnected: FakeNode[] = []
  /** The parameters this node moves. */
  readonly modulates: FakeParam[] = []
  constructor(readonly kind: string) {}
  connect(target: FakeNode | FakeParam) {
    if (target instanceof FakeParam) {
      this.modulates.push(target)
      return
    }
    this.outputs.push(target)
    this.everConnected.push(target)
  }
  /** Like a browser: disconnecting from a node it isn't connected to throws. */
  disconnect(target?: FakeNode) {
    if (target) {
      if (!this.outputs.includes(target)) throw new Error('InvalidAccessError: not connected')
      this.outputs.splice(this.outputs.indexOf(target), 1)
      return
    }
    this.outputs.length = 0
    this.modulates.length = 0
  }
}

export class FakeGain extends FakeNode {
  readonly gain = new FakeParam(1)
}

/** Whether sound from this node can reach the speakers. */
export function isHeard(node: FakeNode, visited = new Set<FakeNode>()): boolean {
  if (node.kind === 'destination') return true
  if (visited.has(node) || (node instanceof FakeGain && node.gain.value === 0)) return false

  visited.add(node)
  return node.outputs.some((output) => isHeard(output, visited))
}

export class FakeDelay extends FakeNode {
  readonly delayTime = new FakeParam()
  constructor(
    kind: string,
    readonly maxDelayTime: number,
  ) {
    super(kind)
  }

  /** The gain that feeds the delay back into itself. Found even while the loop is skipped. */
  get feedback(): FakeGain {
    return this.everConnected.find((node) => node.everConnected.includes(this)) as FakeGain
  }
}

export class FakeFilter extends FakeNode {
  type = ''
  readonly frequency = new FakeParam()
  readonly Q = new FakeParam()
}

export class FakeConvolver extends FakeNode {
  buffer: unknown = null
}

export class FakeSource extends FakeNode {
  loop = false
  readonly playbackRate = new FakeParam(1)
  private played: unknown = null
  /** Like a browser: playing a buffer empties the arrays its `getChannelData` gave out before. */
  set buffer(buffer: { acquire?: () => void } | null) {
    buffer?.acquire?.()
    this.played = buffer
  }
  get buffer(): unknown {
    return this.played
  }
  startedAt: number | null = null
  stoppedAt: number | null = null
  start(time: number) {
    this.startedAt = time
  }
  stop(time: number) {
    this.stoppedAt = time
  }
  addEventListener() {}
}

export class FakeOscillator extends FakeNode {
  readonly frequency = new FakeParam(440)
  running = false
  start() {
    this.running = true
  }
  stop() {
    this.running = false
  }
}

class FakeCompressor extends FakeNode {
  readonly threshold = new FakeParam(-24)
  /** Not the browser's 30, so that a test sees whether it was set. */
  readonly knee = new FakeParam(0)
  readonly ratio = new FakeParam(12)
  readonly attack = new FakeParam(0.003)
  readonly release = new FakeParam(0.25)
}

export class FakeAnalyser extends FakeNode {
  fftSize = 2048
  /** The steady level that this analyser measures. */
  level = 0
  getFloatTimeDomainData(samples: Float32Array) {
    samples.fill(this.level)
  }
}

class FakeWorkletNode extends FakeNode {
  stopped = false
  readonly port = {
    postMessage: () => {
      this.stopped = true
    },
  }
  readonly parameters = new Map([
    ['bitDepth', new FakeParam(16)],
    ['sampleRateReduction', new FakeParam(1)],
  ])
  constructor(context: FakeAudioContext, name: string) {
    super(name)
    // Browsers register worklet modules per context
    if (!context.workletLoaded) throw new Error(`Unknown AudioWorklet name '${name}'`)
    context.crushers.push(this)
  }
}

export class FakeAudioContext {
  static instances: FakeAudioContext[] = []
  static get current(): FakeAudioContext {
    return FakeAudioContext.instances[FakeAudioContext.instances.length - 1]!
  }

  currentTime = 0
  outputLatency = 0
  state = 'running'
  readonly sampleRate: number = 100
  readonly destination = new FakeNode('destination')
  readonly crushers: FakeWorkletNode[] = []
  readonly gains: FakeGain[] = []
  readonly analysers: FakeAnalyser[] = []
  readonly allDelays: FakeDelay[] = []
  /** The echoes of the tracks, which hold up to 4 s, unlike the 6 ms lookahead. Skipped or not. */
  get delays(): FakeDelay[] {
    return this.allDelays.filter((delay) => delay.maxDelayTime >= 1)
  }
  readonly convolvers: FakeConvolver[] = []
  /** One per channel, always on its path to the speakers. */
  readonly filters: FakeFilter[] = []
  readonly distortions: FakeNode[] = []
  readonly sources: FakeSource[] = []
  readonly oscillators: FakeOscillator[] = []
  compressor!: FakeCompressor
  workletLoaded = false

  readonly audioWorklet = {
    addModule: async () => {
      this.workletLoaded = true
    },
  }

  constructor() {
    FakeAudioContext.instances.push(this)
  }

  async resume() {
    this.state = 'running'
  }
  async close() {
    this.state = 'closed'
  }
  async decodeAudioData() {
    return {}
  }
  createGain() {
    const gain = new FakeGain('gain')
    this.gains.push(gain)
    return gain
  }
  createAnalyser() {
    const analyser = new FakeAnalyser('analyser')
    this.analysers.push(analyser)
    return analyser
  }
  createDynamicsCompressor() {
    return (this.compressor = new FakeCompressor('compressor'))
  }
  createStereoPanner() {
    return Object.assign(new FakeNode('panner'), { pan: new FakeParam() })
  }
  createBiquadFilter() {
    const filter = new FakeFilter('filter')
    this.filters.push(filter)
    return filter
  }
  createWaveShaper() {
    const distortion = new FakeNode('distortion')
    this.distortions.push(distortion)
    return distortion
  }
  createConvolver() {
    const convolver = new FakeConvolver('reverb')
    this.convolvers.push(convolver)
    return convolver
  }
  createDelay(maxDelayTime: number) {
    const delay = new FakeDelay('delay', maxDelayTime)
    this.allDelays.push(delay)
    return delay
  }
  createOscillator() {
    const oscillator = new FakeOscillator('oscillator')
    this.oscillators.push(oscillator)
    return oscillator
  }
  createBufferSource() {
    const source = new FakeSource('source')
    this.sources.push(source)
    return source
  }
  createBuffer(numberOfChannels: number, length: number) {
    return { numberOfChannels, getChannelData: () => new Float32Array(length) }
  }
}

/** Decodes without playing, so it needs no click. Only that is faked: it has no output. */
export class FakeOfflineAudioContext {
  static instances: FakeOfflineAudioContext[] = []

  constructor() {
    FakeOfflineAudioContext.instances.push(this)
  }

  /** A tenth of a second at a steady half of full scale: bars of a known height. */
  async decodeAudioData() {
    let channel = new Float32Array(640).fill(0.5)
    return {
      numberOfChannels: 1,
      length: 640,
      sampleRate: 6400,
      getChannelData: () => channel,
      acquire: () => {
        channel = structuredClone(channel, { transfer: [channel.buffer] })
      },
    }
  }
}

export function installFakeWebAudio(): void {
  FakeAudioContext.instances = []
  FakeOfflineAudioContext.instances = []
  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.stubGlobal('OfflineAudioContext', FakeOfflineAudioContext)
  vi.stubGlobal('AudioWorkletNode', FakeWorkletNode)
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) })),
  )
}

export function installFakeStorage(): void {
  const items = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  })
}
