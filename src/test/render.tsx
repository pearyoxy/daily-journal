import { render, type RenderOptions } from '@testing-library/react'
import type { ReactElement } from 'react'
import { vi } from 'vitest'
import { I18nProvider } from '../i18n'
import type { Lang } from '../i18n/lang'

/** Renders `ui` inside the app's providers (language from the live `meta` row, like main.tsx). */
export function renderWithProviders(ui: ReactElement, options: RenderOptions & { initialLang?: Lang } = {}) {
  const { initialLang, ...rest } = options
  return render(<I18nProvider initialLang={initialLang}>{ui}</I18nProvider>, rest)
}

/** Make `isStandalone()` report `standalone` (the browser-tab banner shows when false). */
export function stubStandalone(standalone: boolean): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: standalone && query === '(display-mode: standalone)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
}
