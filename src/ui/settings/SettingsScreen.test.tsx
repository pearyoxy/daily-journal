import { fireEvent, screen, waitFor } from '@testing-library/react'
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
  it('shows the language section and the device probe', async () => {
    renderWithProviders(<SettingsScreen />)
    expect(screen.getByRole('heading', { name: 'ภาษา / Language' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'ทดสอบเครื่อง' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'ไทย' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: 'English' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('shows the section heading in both languages', async () => {
    await updateMeta({ uiLanguage: 'en' })
    renderWithProviders(<SettingsScreen />)
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy())
    expect(screen.getByRole('heading', { name: 'ภาษา / Language' })).toBeTruthy()
  })
})

describe('device probe', () => {
  it('(a) has a plain Scribble textarea and a second textarea focused on mount', () => {
    renderWithProviders(<SettingsScreen />)
    const scribble = screen.getByLabelText('ลองเขียนภาษาไทยด้วย Apple Pencil')
    expect(scribble.tagName).toBe('TEXTAREA')
    const auto = screen.getByTestId('probe-autofocus')
    expect(auto.tagName).toBe('TEXTAREA')
    expect(document.activeElement).toBe(auto)
    expect(screen.getByTestId('probe-focus-result').textContent).toContain('สำเร็จ')
  })

  it('(b) shares daily-journal-probe.json and shows the canShare result', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    const canShare = vi.fn().mockReturnValue(true)
    Object.assign(navigator, { share, canShare })
    renderWithProviders(<SettingsScreen />)
    fireEvent.click(screen.getByRole('button', { name: /daily-journal-probe\.json/ }))
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    const data = share.mock.calls[0][0] as { files: File[] }
    expect(data.files).toHaveLength(1)
    expect(data.files[0].name).toBe('daily-journal-probe.json')
    expect(data.files[0].type).toBe('application/json')
    expect(canShare).toHaveBeenCalled()
    expect(screen.getByTestId('probe-canshare').textContent).toContain('true')
    await waitFor(() => expect(screen.getByTestId('probe-share-result').textContent).toContain('สำเร็จ'))
  })

  it('(b) reports an unsupported share API', async () => {
    Object.assign(navigator, { share: undefined, canShare: undefined })
    renderWithProviders(<SettingsScreen />)
    fireEvent.click(screen.getByRole('button', { name: /daily-journal-probe\.json/ }))
    await waitFor(() => expect(screen.getByTestId('probe-share-result').textContent).toContain('ไม่รองรับ'))
  })

  it('(c) has a file input without accept that shows the picked file name and size', async () => {
    renderWithProviders(<SettingsScreen />)
    const input = screen.getByTestId('probe-file') as HTMLInputElement
    expect(input.type).toBe('file')
    expect(input.hasAttribute('accept')).toBe(false)
    const file = new File(['hello'], 'x.json', { type: 'application/json' })
    fireEvent.change(input, { target: { files: [file] } })
    expect(screen.getByTestId('probe-file-result').textContent).toContain('x.json')
    expect(screen.getByTestId('probe-file-result').textContent).toContain('5')
  })

  it('(d) shows the stored persist() result and the standalone status', async () => {
    await updateMeta({ persistRequested: true, persisted: true })
    renderWithProviders(<SettingsScreen />)
    await waitFor(() => expect(screen.getByTestId('probe-persist').textContent).toContain('persisted=true'))
    expect(screen.getByTestId('probe-standalone').textContent).toContain('true')
  })
})
