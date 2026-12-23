// Compares how much main-thread work two versions of the app do while playing, untouched and while
// a knob turns. Builds both, serves each, and drives headless Chrome with a slowed-down CPU.
// The scenario: switch to the Techno preset, select track 8 (a long pad, expensive to draw as a
// waveform), press Play, play untouched, then turn the track's first knob (PITCH on Sound I).
//
//   pnpm bench:knobs [base] [head] [--runs 5] [--cpu 6] [--seconds 10] [--json results.json]
//
// `base` and `head` are git refs; `.` is the working tree. Defaults: `main` against `.`.
// Chrome is found at its usual place on macOS or Linux, or set CHROME to its path.
//
// A desktop doesn't reproduce a phone's stalls, even slowed down: the numbers compare the two
// versions, not a device's frame rate. Runs alternate between the versions to cancel out drift.

import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'

interface Options {
  base: string
  head: string
  runs: number
  cpu: number
  seconds: number
  json?: string
}

/** Per second of a phase. */
interface PhaseResult {
  fps: number
  scriptMs: number
  layoutStyleMs: number
  allTasksMs: number
  longTasks: number
  longTaskMs: number
  storageWrites: number
  pointerMoves: number
}

interface RunResult {
  version: string
  untouched: PhaseResult
  turning: PhaseResult
}

interface Sample extends Record<string, number> {
  time: number
  script: number
  task: number
  layout: number
  style: number
  frames: number
  longTasks: number
  longTaskMs: number
  setItems: number
  moves: number
}

type Send = (method: string, params?: object) => Promise<Record<string, unknown>>

const ROOT = resolve(import.meta.dirname, '..')
const CHROME_PATHS = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
]
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
}

/** Counters in the page: frames, long tasks, `localStorage` writes and pointer moves. */
const PROBE = `
  window.__bench = { frames: 0, longTasks: 0, longTaskMs: 0, setItems: 0, moves: 0 }
  const countFrame = () => { window.__bench.frames++; requestAnimationFrame(countFrame) }
  requestAnimationFrame(countFrame)
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      window.__bench.longTasks++
      window.__bench.longTaskMs += entry.duration
    }
  }).observe({ type: 'longtask' })
  const setItem = Storage.prototype.setItem
  Storage.prototype.setItem = function (...args) {
    window.__bench.setItems++
    return setItem.apply(this, args)
  }
  addEventListener('pointermove', () => window.__bench.moves++, true)
`

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))

function parseOptions(args: string[]): Options {
  const refs: string[] = []
  const options: Omit<Options, 'base' | 'head'> = { runs: 5, cpu: 6, seconds: 10 }

  for (let index = 0; index < args.length; index++) {
    const arg = args[index]!
    const value = args[index + 1]
    if (arg === '--runs') options.runs = Number(value)
    else if (arg === '--cpu') options.cpu = Number(value)
    else if (arg === '--seconds') options.seconds = Number(value)
    else if (arg === '--json') options.json = value
    else {
      refs.push(arg)
      continue
    }
    index++
  }

  return { base: refs[0] ?? 'main', head: refs[1] ?? '.', ...options }
}

function findChrome(): string {
  const chrome = process.env.CHROME ?? CHROME_PATHS.find((path) => existsSync(path))
  if (!chrome) throw new Error('Chrome not found: set CHROME to its path')
  return chrome
}

/** Builds a git ref, or the working tree for `.`, and returns the folder with the build. */
function build(ref: string, work: string, name: string): string {
  const out = join(work, `${name}-dist`)
  let source = ROOT

  if (ref !== '.') {
    source = join(work, `${name}-src`)
    execFileSync('mkdir', ['-p', source])
    const archive = execFileSync('git', ['archive', ref], { cwd: ROOT, maxBuffer: 1 << 30 })
    execFileSync('tar', ['-x', '-C', source], { input: archive })
    // Same dependencies as the working tree: fine as long as the lockfile didn't change much
    symlinkSync(join(ROOT, 'node_modules'), join(source, 'node_modules'))
  }

  console.error(`Building ${ref} ...`)
  execFileSync(join(ROOT, 'node_modules/.bin/vite'), ['build', '--outDir', out, '--emptyOutDir'], {
    cwd: source,
    env: { ...process.env, VITE_CONFIG_NATIVE_IGNORE_WARNING: 'true' },
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  return out
}

function serve(folder: string): Promise<{ server: Server; url: string }> {
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname)
    let file = join(folder, path)
    if (!file.startsWith(folder) || !existsSync(file)) {
      response.writeHead(404).end()
      return
    }
    if (statSync(file).isDirectory()) file = join(file, 'index.html')

    response.writeHead(200, {
      'Content-Type': MIME_TYPES[extname(file)] ?? 'application/octet-stream',
    })
    response.end(readFileSync(file))
  })

  return new Promise((done) =>
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (typeof address !== 'object' || !address) throw new Error('No server address')
      done({ server, url: `http://127.0.0.1:${address.port}/` })
    }),
  )
}

async function launchChrome(chromePath: string) {
  const profile = mkdtempSync(join(tmpdir(), 'bench-profile-'))
  const port = 9300 + Math.floor(Math.random() * 600)
  const chrome: ChildProcess = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--window-size=1280,900',
    '--autoplay-policy=no-user-gesture-required',
    // The audio still runs, only nothing comes out of the speakers
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    'about:blank',
  ])

  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as {
        type: string
        webSocketDebuggerUrl: string
      }[]
      const page = targets.find((target) => target.type === 'page')
      if (page) return { chrome, profile, wsUrl: page.webSocketDebuggerUrl }
    } catch {
      // Not listening yet
    }
    await sleep(100)
  }
  chrome.kill()
  throw new Error('Chrome did not start')
}

async function connect(wsUrl: string): Promise<{ send: Send; close: () => void }> {
  const socket = new WebSocket(wsUrl)
  const pending = new Map<
    number,
    { done: (result: Record<string, unknown>) => void; fail: (error: Error) => void }
  >()
  let lastId = 0

  socket.onmessage = ({ data }) => {
    const message = JSON.parse(String(data)) as {
      id?: number
      result?: Record<string, unknown>
      error?: { message: string }
    }
    const waiting = message.id === undefined ? undefined : pending.get(message.id)
    if (!waiting) return

    pending.delete(message.id!)
    if (message.error) waiting.fail(new Error(message.error.message))
    else waiting.done(message.result ?? {})
  }

  const send: Send = (method, params = {}) =>
    new Promise((done, fail) => {
      const id = ++lastId
      pending.set(id, { done, fail })
      socket.send(JSON.stringify({ id, method, params }))
    })

  await new Promise((done) => (socket.onopen = done))
  return { send, close: () => socket.close() }
}

async function evaluate<T>(send: Send, expression: string): Promise<T> {
  const { result, exceptionDetails } = (await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })) as { result: { value: T }; exceptionDetails?: unknown }
  if (exceptionDetails) throw new Error(`In the page: ${JSON.stringify(exceptionDetails)}`)
  return result.value
}

async function sample(send: Send): Promise<Sample> {
  const { metrics } = (await send('Performance.getMetrics')) as {
    metrics: { name: string; value: number }[]
  }
  const byName = Object.fromEntries(metrics.map(({ name, value }) => [name, value]))
  const counters = await evaluate<Record<string, number>>(
    send,
    'JSON.parse(JSON.stringify(window.__bench))',
  )
  return {
    time: byName.Timestamp!,
    script: byName.ScriptDuration!,
    task: byName.TaskDuration!,
    layout: byName.LayoutDuration!,
    style: byName.RecalcStyleDuration!,
    frames: counters.frames!,
    longTasks: counters.longTasks!,
    longTaskMs: counters.longTaskMs!,
    setItems: counters.setItems!,
    moves: counters.moves!,
  }
}

function perSecond(before: Sample, after: Sample): PhaseResult {
  const seconds = after.time - before.time
  const rate = (key: keyof Sample) => (after[key]! - before[key]!) / seconds
  return {
    fps: rate('frames'),
    scriptMs: rate('script') * 1000,
    layoutStyleMs: (rate('layout') + rate('style')) * 1000,
    allTasksMs: rate('task') * 1000,
    longTasks: rate('longTasks'),
    longTaskMs: rate('longTaskMs'),
    storageWrites: rate('setItems'),
    pointerMoves: rate('moves'),
  }
}

/** The middle of the `index`th visible element matching `selector`, counted from 0. */
function centerOf(send: Send, selector: string, index = 0): Promise<{ x: number; y: number }> {
  return evaluate(
    send,
    `(() => {
      const element = [...document.querySelectorAll(${JSON.stringify(selector)})]
        .filter((element) => element.getBoundingClientRect().width > 0)[${index}]
      if (!element) throw new Error('No visible element ${index} for ${selector}')
      const box = element.getBoundingClientRect()
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    })()`,
  )
}

function mouse(send: Send, type: string, x: number, y: number, buttons = 1) {
  return send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 })
}

async function click(send: Send, selector: string, index = 0): Promise<void> {
  const { x, y } = await centerOf(send, selector, index)
  await mouse(send, 'mousePressed', x, y)
  await mouse(send, 'mouseReleased', x, y, 0)
}

async function measure(
  chromePath: string,
  version: string,
  url: string,
  options: Options,
): Promise<RunResult> {
  const { chrome, profile, wsUrl } = await launchChrome(chromePath)
  const { send, close } = await connect(wsUrl)

  try {
    await send('Page.enable')
    // Headless pages start hidden, which stops frames, and the app stops playing when hidden
    await send('Page.bringToFront')
    await send('Emulation.setFocusEmulationEnabled', { enabled: true })
    await send('Runtime.enable')
    await send('Performance.enable', { timeDomain: 'threadTicks' })
    await send('Page.addScriptToEvaluateOnNewDocument', { source: PROBE })
    await send('Emulation.setCPUThrottlingRate', { rate: options.cpu })
    await send('Page.navigate', { url })
    await sleep(4000)

    // Techno, two presets after Boom Bap, and its track 8: a long pad that hits once a bar
    await click(send, '[aria-label="Next preset"]')
    await sleep(500)
    await click(send, '[aria-label="Next preset"]')
    await sleep(500)
    await click(send, '.track-grid .hardware-button', 7)
    await sleep(1000)
    const screen = await evaluate<string>(
      send,
      `document.querySelector('.preset__name').innerText + ' / ' + document.querySelector('.parameters').innerText`,
    )
    if (!screen.startsWith('Techno') || !/pad_loop_ground/i.test(screen)) {
      throw new Error(`${version} is not on Techno track 8: ${screen.slice(0, 80)}`)
    }

    await click(send, '.play')
    await sleep(3000)
    if (!(await evaluate<boolean>(send, `!!document.querySelector('.play .active')`))) {
      throw new Error(`${version} did not start playing`)
    }

    const start = await sample(send)
    await sleep(options.seconds * 1000)
    const untouched = await sample(send)

    // The track's first knob (PITCH on Sound I), up and down 60 px at 120 moves a second
    const knob = await centerOf(send, '.encoder-row .knob')
    await mouse(send, 'mousePressed', knob.x, knob.y)
    const turnStart = await sample(send)
    const startedAt = Date.now()
    for (let move = 0; Date.now() - startedAt < options.seconds * 1000; move++) {
      const phase = (move % 120) / 120
      const offset = (phase < 0.5 ? phase : 1 - phase) * 2 * 60
      // Not awaited: moves keep coming at their pace, as from a finger, however busy the page is
      mouse(send, 'mouseMoved', knob.x, knob.y - offset).catch(() => {})
      await sleep(1000 / 120)
    }
    const turnEnd = await sample(send)
    await mouse(send, 'mouseReleased', knob.x, knob.y, 0)

    return {
      version,
      untouched: perSecond(start, untouched),
      turning: perSecond(turnStart, turnEnd),
    }
  } finally {
    close()
    chrome.kill()
    await sleep(500)
    rmSync(profile, { recursive: true, force: true })
  }
}

function summarize(results: RunResult[], versions: string[]): string {
  const rows: [string, keyof PhaseResult, number][] = [
    ['fps', 'fps', 1],
    ['script ms/s', 'scriptMs', 1],
    ['layout + style ms/s', 'layoutStyleMs', 1],
    ['all main-thread tasks ms/s', 'allTasksMs', 0],
    ['long tasks /s', 'longTasks', 2],
    ['long task ms/s', 'longTaskMs', 1],
    ['localStorage writes /s', 'storageWrites', 1],
    ['pointer moves /s', 'pointerMoves', 0],
  ]
  const columns = (['untouched', 'turning'] as const).flatMap((phase) =>
    versions.map((version) => ({ phase, version })),
  )

  const cell = (
    phase: 'untouched' | 'turning',
    version: string,
    key: keyof PhaseResult,
    digits: number,
  ) => {
    const values = results
      .filter((result) => result.version === version)
      .map((result) => result[phase][key])
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length
    const low = Math.min(...values).toFixed(digits)
    const high = Math.max(...values).toFixed(digits)
    return low === high ? mean.toFixed(digits) : `${mean.toFixed(digits)} (${low}–${high})`
  }

  const header = `| per second, mean (range) | ${columns.map(({ phase, version }) => `${version}, ${phase}`).join(' | ')} |`
  const divider = `|---|${columns.map(() => '---').join('|')}|`
  const lines = rows.map(
    ([label, key, digits]) =>
      `| ${label} | ${columns.map(({ phase, version }) => cell(phase, version, key, digits)).join(' | ')} |`,
  )
  return [header, divider, ...lines].join('\n')
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2))
  const chromePath = findChrome()
  const work = mkdtempSync(join(tmpdir(), 'bench-knobs-'))
  const servers: Server[] = []

  try {
    const label = (ref: string) => (ref === '.' ? 'working tree' : ref)
    const versions = [label(options.base), label(options.head)]
    const urls: Record<string, string> = {}
    for (const [index, ref] of [options.base, options.head].entries()) {
      const { server, url } = await serve(build(ref, work, `v${index}`))
      servers.push(server)
      urls[versions[index]!] = url
    }

    console.error(
      `${options.runs} runs each, CPU slowed down ${options.cpu}×, ${options.seconds} s per phase`,
    )
    const results: RunResult[] = []
    for (let round = 0; round < options.runs; round++) {
      const order = round % 2 ? [...versions].reverse() : versions
      for (const version of order) {
        const result = await measure(chromePath, version, urls[version]!, options)
        results.push(result)
        console.error(
          `${version}: script ${result.untouched.scriptMs.toFixed(1)} ms/s untouched, ${result.turning.scriptMs.toFixed(1)} ms/s turning`,
        )
      }
    }

    console.log(summarize(results, versions))
    if (options.json) writeFileSync(options.json, JSON.stringify(results, null, 2))
  } finally {
    for (const server of servers) server.close()
    rmSync(work, { recursive: true, force: true })
  }
}

await main()
