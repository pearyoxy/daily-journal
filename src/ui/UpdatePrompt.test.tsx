import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../test/render'

const state = { needRefresh: false, update: vi.fn() }
vi.mock('../pwa/useServiceWorker', () => ({
  useServiceWorker: () => state,
}))

import { UpdatePrompt } from './UpdatePrompt'

beforeEach(() => {
  state.needRefresh = false
  state.update = vi.fn()
})

describe('UpdatePrompt', () => {
  it('renders nothing when no new version is waiting', () => {
    renderWithProviders(<UpdatePrompt />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows the prompt when a new version is waiting, and reloads only on tap', () => {
    state.needRefresh = true
    renderWithProviders(<UpdatePrompt />)
    const btn = screen.getByRole('button', { name: 'มีเวอร์ชันใหม่ — แตะเพื่อโหลดใหม่' })
    expect(state.update).not.toHaveBeenCalled()
    fireEvent.click(btn)
    expect(state.update).toHaveBeenCalledTimes(1)
  })

  it('is translated', () => {
    state.needRefresh = true
    renderWithProviders(<UpdatePrompt />, { initialLang: 'en' })
    expect(screen.getByRole('button', { name: 'New version — tap to reload' })).toBeTruthy()
  })
})
