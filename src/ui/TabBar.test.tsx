import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '../test/render'
import { TabBar } from './TabBar'

describe('TabBar', () => {
  it('shows the four Thai tabs in order, with the active one selected', () => {
    renderWithProviders(<TabBar active="today" onSelect={() => {}} />)
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.getAttribute('aria-label'))).toEqual(['วันนี้', 'สัปดาห์', 'แผน', 'ตั้งค่า'])
    expect(tabs.map((t) => t.querySelector('.tab-label')?.textContent)).toEqual(['วันนี้', 'สัปดาห์', 'แผน', 'ตั้งค่า'])
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false'])
  })

  it('shows the English labels in English', () => {
    renderWithProviders(<TabBar active="plan" onSelect={() => {}} />, { initialLang: 'en' })
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'))).toEqual(['Today', 'Week', 'Plan', 'Settings'])
    expect(screen.getByRole('tablist', { name: 'Main menu' })).toBeTruthy()
  })

  it('reports the tapped tab', () => {
    const onSelect = vi.fn()
    renderWithProviders(<TabBar active="today" onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('tab', { name: 'แผน' }))
    expect(onSelect).toHaveBeenCalledWith('plan')
  })

  it('shows the badge only on the Week tab, and only when asked to', () => {
    const { unmount } = renderWithProviders(<TabBar active="today" onSelect={() => {}} />)
    expect(screen.queryByTestId('tab-badge')).toBeNull()
    unmount()
    renderWithProviders(<TabBar active="today" onSelect={() => {}} badge />)
    const badge = screen.getByTestId('tab-badge')
    expect(screen.getByRole('tab', { name: 'สัปดาห์' }).contains(badge)).toBe(true)
    expect(screen.getAllByTestId('tab-badge')).toHaveLength(1)
  })
})
