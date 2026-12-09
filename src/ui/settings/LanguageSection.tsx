import { setUiLanguage } from '../../db/meta'
import { useT } from '../../i18n'
import { LANGS } from '../../i18n/lang'

/** Settings -> "ภาษา / Language". Switches immediately and persists in `meta.uiLanguage`. */
export function LanguageSection() {
  const { t, lang } = useT()
  return (
    <section className="card">
      <h2>{t('settings.language')}</h2>
      <div className="segmented" role="group" aria-label={t('settings.language')}>
        {LANGS.map((l) => (
          <button
            key={l}
            type="button"
            className={l === lang ? 'seg active' : 'seg'}
            aria-pressed={l === lang}
            onClick={() => void setUiLanguage(l)}
          >
            {t(l === 'th' ? 'lang.th' : 'lang.en')}
          </button>
        ))}
      </div>
    </section>
  )
}
