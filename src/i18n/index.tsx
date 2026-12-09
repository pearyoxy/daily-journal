import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useMeta } from '../db/meta'
import { en } from './en'
import { DEFAULT_LANG, type Lang } from './lang'
import { th, type TKey } from './th'

export type { Lang } from './lang'
export type { TKey } from './th'

const DICTIONARIES: Record<Lang, Record<TKey, string>> = { th, en }

export type TParams = Record<string, string | number>

/** Look up `key` in the dictionary of `lang`; `{name}` placeholders are filled from `params`. */
export function translate(lang: Lang, key: TKey, params?: TParams): string {
  const text = DICTIONARIES[lang][key]
  if (!params) return text
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole))
}

export type TFunction = (key: TKey, params?: TParams) => string

interface I18n {
  lang: Lang
  t: TFunction
}

function makeI18n(lang: Lang): I18n {
  return { lang, t: (key, params) => translate(lang, key, params) }
}

// Without a provider (e.g. an isolated component test) the UI is Thai, the default.
const I18nContext = createContext<I18n>(makeI18n(DEFAULT_LANG))

/**
 * Provides the UI language from the live `meta.uiLanguage`. `initialLang` is
 * what to show until the first meta read resolves (main.tsx passes the value it
 * already read at startup, so an English UI never flashes Thai).
 */
export function I18nProvider({ children, initialLang }: { children: ReactNode; initialLang?: Lang }) {
  const meta = useMeta()
  const lang = meta?.uiLanguage ?? initialLang ?? DEFAULT_LANG
  const value = useMemo(() => makeI18n(lang), [lang])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

/** `const { t, lang } = useT()`. Re-renders when the language changes. */
export function useT(): I18n {
  return useContext(I18nContext)
}
