import { describe, expect, it } from 'vitest'
import { formatVersion } from './app-version'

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
