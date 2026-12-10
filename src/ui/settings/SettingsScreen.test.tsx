import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { updateMeta } from '../../db/meta'
import { seedDb } from '../../test/db'
import { renderWithProviders, stubStandalone } from '../../test/render'
import { SettingsScreen } from './SettingsScreen'

beforeEach(async () => {
  stubStandalone(true)
  await seedDb()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SettingsScreen', () => {
  it('shows the language and Data sections, and no device probe (removed in Task 7a)', async () => {
    renderWithProviders(<SettingsScreen />)
    expect(screen.getByRole('heading', { name: 'ภาษา / Language' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'ข้อมูล' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'ทดสอบเครื่อง' })).toBeNull()
    expect(screen.queryByTestId('probe-section')).toBeNull()
    expect(screen.getByRole('button', { name: 'ไทย' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'English' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('shows the section heading in both languages', async () => {
    await updateMeta({ uiLanguage: 'en' })
    renderWithProviders(<SettingsScreen />)
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy())
    expect(screen.getByRole('heading', { name: 'ภาษา / Language' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Data' })).toBeTruthy()
  })
})
