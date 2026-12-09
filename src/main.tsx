import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { getMeta, startup } from './db/meta'
import { I18nProvider } from './i18n'
import type { Lang } from './i18n/lang'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { isStandalone } from './ui/standalone'
import './index.css'

// Seed on first launch and handle storage persistence before showing the UI,
// so screens never observe an unseeded database.
async function boot(): Promise<Lang | undefined> {
  try {
    await startup(isStandalone())
    return (await getMeta())?.uiLanguage
  } catch (e) {
    console.error('startup failed', e)
    return undefined
  }
}

void boot().then((initialLang) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <I18nProvider initialLang={initialLang}>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </I18nProvider>
    </StrictMode>,
  )
})
