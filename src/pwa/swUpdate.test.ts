import { describe, expect, it, vi } from 'vitest'
import { watchForUpdates } from './swUpdate'

function setVisibility(doc: Document, state: 'visible' | 'hidden') {
  Object.defineProperty(doc, 'visibilityState', { value: state, configurable: true })
}

describe('watchForUpdates', () => {
  it('calls registration.update() on launch', () => {
    const registration = { update: vi.fn().mockResolvedValue(undefined) }
    watchForUpdates(registration, document)
    expect(registration.update).toHaveBeenCalledTimes(1)
  })

  it('calls update() when the page becomes visible, not when hidden', () => {
    const registration = { update: vi.fn().mockResolvedValue(undefined) }
    watchForUpdates(registration, document)
    registration.update.mockClear()

    setVisibility(document, 'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(registration.update).not.toHaveBeenCalled()

    setVisibility(document, 'visible')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(registration.update).toHaveBeenCalledTimes(1)
  })

  it('stops listening after cleanup and swallows update() failures', async () => {
    const registration = { update: vi.fn().mockRejectedValue(new Error('offline')) }
    const stop = watchForUpdates(registration, document)
    await Promise.resolve()
    registration.update.mockClear()
    stop()
    setVisibility(document, 'visible')
    document.dispatchEvent(new Event('visibilitychange'))
    expect(registration.update).not.toHaveBeenCalled()
  })
})
