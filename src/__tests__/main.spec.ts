import { registerSW } from 'virtual:pwa-register'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { updateOnResume } from '@/pwa/updateOnResume.ts'

vi.mock('virtual:pwa-register', () => ({ registerSW: vi.fn() }))
vi.mock('@/pwa/updateOnResume.ts', () => ({ updateOnResume: vi.fn() }))

beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>'
})

afterEach(() => {
  document.body.innerHTML = ''
})

it('shows the groovebox and keeps the installed app up to date', async () => {
  await import('@/main.ts')

  expect(document.querySelector('#app .sequencer')).not.toBeNull()

  const { immediate, onRegisteredSW } = vi.mocked(registerSW).mock.calls[0]![0]!
  expect(immediate).toBe(true)

  // Without a registration there is nothing to update
  onRegisteredSW!('/sw.js', undefined)
  expect(updateOnResume).not.toHaveBeenCalled()

  const registration = {} as ServiceWorkerRegistration
  onRegisteredSW!('/sw.js', registration)
  expect(updateOnResume).toHaveBeenCalledWith(registration)
})
