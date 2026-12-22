// @vitest-environment node
import { execSync } from 'node:child_process'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import packageJson from '../package.json'
import { appVersion, formatVersion } from './app-version'

vi.mock('node:child_process', () => ({ execSync: vi.fn() }))

describe('formatVersion', () => {
  it('is the bare version on a clean build of its release tag', () => {
    expect(
      formatVersion({ version: '0.2.0', commit: 'b88b2b9', dirty: false, commitsSinceTag: 0 }),
    ).toBe('0.2.0')
  })

  it('counts the commits since the release tag', () => {
    expect(
      formatVersion({ version: '0.2.0', commit: 'b88b2b9', dirty: false, commitsSinceTag: 3 }),
    ).toBe('0.2.0+3.b88b2b9')
  })

  it('marks uncommitted changes, even on the release tag', () => {
    expect(
      formatVersion({ version: '0.2.0', commit: 'b88b2b9', dirty: true, commitsSinceTag: 0 }),
    ).toBe('0.2.0+0.b88b2b9-dirty')
  })

  it('shows only the commit when the release tag is not in the clone', () => {
    expect(formatVersion({ version: '0.2.0', commit: 'b88b2b9', dirty: false })).toBe(
      '0.2.0+b88b2b9',
    )
  })

  it('is the bare version without git', () => {
    expect(formatVersion({ version: '0.2.0' })).toBe('0.2.0')
  })
})

describe('appVersion', () => {
  const { version } = packageJson

  /** What git answers per command. A command that isn't there fails. */
  let answers: Record<string, string>

  beforeEach(() => {
    answers = {
      'rev-parse --short HEAD': 'b88b2b9\n',
      'status --porcelain': '',
      [`rev-list --count v${version}..HEAD`]: '3\n',
      'log -1 --format=%s': 'Ticket 1: something\n',
    }
    vi.mocked(execSync).mockImplementation((command) => {
      const answer = answers[command.replace(/^git /, '')]
      if (answer === undefined) throw new Error(`failed: ${command}`)
      return answer
    })
  })

  it('counts the commits since the tag of the version in package.json', () => {
    expect(appVersion()).toBe(`${version}+3.b88b2b9`)
  })

  it('marks uncommitted changes', () => {
    answers['status --porcelain'] = ' M src/main.ts\n'

    expect(appVersion()).toBe(`${version}+3.b88b2b9-dirty`)
  })

  it('is the bare version without git', () => {
    answers = {}

    expect(appVersion()).toBe(version)
  })

  describe('in a clone without tags', () => {
    beforeEach(() => {
      delete answers[`rev-list --count v${version}..HEAD`]
    })

    it('shows only the commit', () => {
      expect(appVersion()).toBe(`${version}+b88b2b9`)
    })

    it('knows the release commit by its message', () => {
      answers['log -1 --format=%s'] = `Release ${version}\n`

      expect(appVersion()).toBe(version)
    })
  })
})
