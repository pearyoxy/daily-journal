import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { seedDb } from '../test/db'
import { updateMeta, useMeta } from './meta'

beforeEach(async () => {
  await seedDb(() => 42)
})

describe('useMeta', () => {
  it('returns the live meta row and follows updates', async () => {
    const { result } = renderHook(() => useMeta())
    await waitFor(() => expect(result.current?.firstUseAt).toBe(42))
    expect(result.current?.onboardingDone).toBe(false)
    await act(async () => {
      await updateMeta({ onboardingDone: true })
    })
    await waitFor(() => expect(result.current?.onboardingDone).toBe(true))
  })
})
