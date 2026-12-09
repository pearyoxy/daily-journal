import { afterEach, describe, expect, it, vi } from 'vitest'
import { isStandalone } from './standalone'

function mockMatchMedia(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query === '(display-mode: standalone)' ? matches : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  delete (navigator as unknown as Record<string, unknown>).standalone
})

describe('isStandalone', () => {
  it('is false in a plain browser tab', () => {
    mockMatchMedia(false)
    expect(isStandalone()).toBe(false)
  })

  it('is true when display-mode: standalone matches', () => {
    mockMatchMedia(true)
    expect(isStandalone()).toBe(true)
  })

  it('is true when navigator.standalone === true (iOS)', () => {
    mockMatchMedia(false)
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true })
    expect(isStandalone()).toBe(true)
  })

  it('is false when navigator.standalone is false', () => {
    mockMatchMedia(false)
    Object.defineProperty(navigator, 'standalone', { value: false, configurable: true })
    expect(isStandalone()).toBe(false)
  })
})
