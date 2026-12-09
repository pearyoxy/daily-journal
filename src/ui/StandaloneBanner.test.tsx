import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders, stubStandalone } from '../test/render'
import { StandaloneBanner } from './StandaloneBanner'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('StandaloneBanner', () => {
  it('shows the add-to-Home-Screen notice (Thai by default) when not standalone', () => {
    stubStandalone(false)
    renderWithProviders(<StandaloneBanner />)
    expect(screen.getByRole('note').textContent).toBe(
      'เพิ่มแอปนี้ลงหน้าจอโฮมก่อนใช้งาน — ข้อมูลที่เขียนในแท็บ Safari จะไม่อยู่ในแอปที่ติดตั้ง',
    )
  })

  it('shows the English notice in English', () => {
    stubStandalone(false)
    renderWithProviders(<StandaloneBanner />, { initialLang: 'en' })
    expect(screen.getByRole('note').textContent).toBe(
      'Add this app to your Home Screen first — notes written in a Safari tab are not kept in the installed app',
    )
  })

  it('hides when display-mode: standalone matches', () => {
    stubStandalone(true)
    renderWithProviders(<StandaloneBanner />)
    expect(screen.queryByRole('note')).toBeNull()
  })
})
