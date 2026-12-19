import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { updateOnResume } from '@/pwa/updateOnResume.ts'

describe('updateOnResume', () => {
  let visibility: DocumentVisibilityState
  const nav = { onLine: true }
  const registration = {
    installing: null as ServiceWorker | null,
    update: vi.fn(),
  }
  let stop: () => void

  beforeEach(() => {
    visibility = 'hidden'
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
    nav.onLine = true
    registration.installing = null
    registration.update.mockReset().mockResolvedValue(undefined)
    stop = updateOnResume(registration, document, nav)
  })

  afterEach(() => {
    stop()
    vi.restoreAllMocks()
  })

  function becomes(state: DocumentVisibilityState) {
    visibility = state
    document.dispatchEvent(new Event('visibilitychange'))
  }

  it('checks for an update when the app comes back on screen', () => {
    becomes('visible')

    expect(registration.update).toHaveBeenCalledTimes(1)
  })

  it('checks again on every resume', () => {
    becomes('visible')
    becomes('hidden')
    becomes('visible')

    expect(registration.update).toHaveBeenCalledTimes(2)
  })

  it('does not check when the app goes off screen', () => {
    becomes('hidden')

    expect(registration.update).not.toHaveBeenCalled()
  })

  it('does not check while a new version is already installing', () => {
    registration.installing = {} as ServiceWorker

    becomes('visible')

    expect(registration.update).not.toHaveBeenCalled()
  })

  it('does not check while offline', () => {
    nav.onLine = false

    becomes('visible')

    expect(registration.update).not.toHaveBeenCalled()
  })

  it('keeps running when the check fails', async () => {
    registration.update.mockRejectedValue(new Error('offline'))

    becomes('visible')
    await Promise.resolve()

    expect(registration.update).toHaveBeenCalledTimes(1)
  })

  it('stops checking once stopped', () => {
    stop()

    becomes('visible')

    expect(registration.update).not.toHaveBeenCalled()
  })
})
