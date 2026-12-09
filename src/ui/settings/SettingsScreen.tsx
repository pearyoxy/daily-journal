import { useT } from '../../i18n'
import { AreasSection } from './AreasSection'
import { DataSection } from './DataSection'
import { LanguageSection } from './LanguageSection'
import { ProbeSection } from './ProbeSection'

/** Composes the section files only; each task owns its own section file. */
export function SettingsScreen() {
  const { t } = useT()
  return (
    <section>
      <h1>{t('settings.title')}</h1>
      <LanguageSection />
      <AreasSection />
      <DataSection />
      <ProbeSection />
    </section>
  )
}
