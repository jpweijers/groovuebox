import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Cloudflare Pages `_headers` format: a URL pattern on its own line, followed by
// indented `Name: value` lines that apply to it.
function parseHeaders(text: string): Map<string, Record<string, string>> {
  const rules = new Map<string, Record<string, string>>()
  let current: Record<string, string> | undefined

  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue

    if (/^\s/.test(line)) {
      if (!current) throw new Error(`Header without a URL pattern: ${line}`)
      const colon = line.indexOf(':')
      const name = line.slice(0, colon).trim().toLowerCase()
      current[name] = line.slice(colon + 1).trim()
    } else {
      current = {}
      rules.set(line.trim(), current)
    }
  }

  return rules
}

const rules = parseHeaders(readFileSync('public/_headers', 'utf8'))

describe('public/_headers', () => {
  it.each(['/assets/*', '/samples/*'])('caches %s as immutable for a year', (path) => {
    expect(rules.get(path)?.['cache-control']).toBe('public, max-age=31536000, immutable')
  })

  it.each(['/', '/index.html', '/sw.js', '/manifest.webmanifest'])(
    'serves %s with no-cache',
    (path) => {
      expect(rules.get(path)?.['cache-control']).toBe('no-cache')
    },
  )

  it('has no catch-all /* rule', () => {
    expect(rules.has('/*')).toBe(false)
  })
})
