import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCurrentDay } from './useCurrentDay'

const DEC_31 = new Date(2026, 11, 31, 23, 50)
const JAN_1 = new Date(2027, 0, 1, 0, 10)

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
}

function resume() {
  setVisibility('visible')
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: DEC_31 })
  setVisibility('visible')
})

afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(document, 'visibilityState')
})

describe('useCurrentDay', () => {
  it('starts on the current local Day', () => {
    const { result } = renderHook(() => useCurrentDay())
    expect(result.current[0]).toBe('2026-12-31')
  })

  it('moves to the new today when resumed after midnight', () => {
    const { result } = renderHook(() => useCurrentDay())
    vi.setSystemTime(JAN_1)
    resume()
    expect(result.current[0]).toBe('2027-01-01')
  })

  it('also moves on window focus', () => {
    const { result } = renderHook(() => useCurrentDay())
    vi.setSystemTime(JAN_1)
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(result.current[0]).toBe('2027-01-01')
  })

  it('does nothing while hidden and catches up when visible', () => {
    const { result } = renderHook(() => useCurrentDay())
    vi.setSystemTime(JAN_1)
    setVisibility('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current[0]).toBe('2026-12-31')
    resume()
    expect(result.current[0]).toBe('2027-01-01')
  })

  it('leaves a Day the owner navigated to alone', () => {
    const { result } = renderHook(() => useCurrentDay())
    act(() => result.current[1]('2026-12-01'))
    vi.setSystemTime(JAN_1)
    resume()
    expect(result.current[0]).toBe('2026-12-01')
  })

  it('removes its listeners on unmount', () => {
    const { result, unmount } = renderHook(() => useCurrentDay())
    unmount()
    vi.setSystemTime(JAN_1)
    resume()
    expect(result.current[0]).toBe('2026-12-31')
  })
})

describe('useCurrentDay onRollover', () => {
  it('reports the previous and new today once per roll-over', () => {
    const onRollover = vi.fn()
    renderHook(() => useCurrentDay(onRollover))
    resume()
    expect(onRollover).not.toHaveBeenCalled()
    vi.setSystemTime(JAN_1)
    resume()
    resume()
    expect(onRollover).toHaveBeenCalledTimes(1)
    expect(onRollover).toHaveBeenCalledWith('2026-12-31', '2027-01-01')
  })
})
