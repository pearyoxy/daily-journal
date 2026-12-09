import { describe, expect, it } from 'vitest'
import { cleanLines, MAX_LINES, onboardingTarget } from './onboarding'

describe('onboardingTarget', () => {
  it('December targets next year and January', () => {
    expect(onboardingTarget('2026-12-09')).toEqual({ year: '2027', month: '2027-01' })
    expect(onboardingTarget('2026-12-01')).toEqual({ year: '2027', month: '2027-01' })
    expect(onboardingTarget('2026-12-31')).toEqual({ year: '2027', month: '2027-01' })
  })

  it('any other month targets the current year and month', () => {
    expect(onboardingTarget('2026-11-30')).toEqual({ year: '2026', month: '2026-11' })
    expect(onboardingTarget('2027-01-01')).toEqual({ year: '2027', month: '2027-01' })
    expect(onboardingTarget('2026-06-15')).toEqual({ year: '2026', month: '2026-06' })
  })
})

describe('cleanLines', () => {
  it('trims, drops blank lines and keeps the order', () => {
    expect(cleanLines(['  a ', '', '   ', 'b'])).toEqual(['a', 'b'])
  })

  it('keeps at most 5 lines', () => {
    expect(MAX_LINES).toBe(5)
    expect(cleanLines(['1', '2', '3', '4', '5', '6', '7'])).toEqual(['1', '2', '3', '4', '5'])
  })
})
