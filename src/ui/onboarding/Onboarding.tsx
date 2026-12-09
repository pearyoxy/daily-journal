import { useState } from 'react'
import { setUiLanguage, updateMeta } from '../../db/meta'
import { addPlanItem, usePlanItems } from '../../db/plan'
import { formatMonthLabel, todayLocal } from '../../domain/dates'
import { cleanEntries, cleanLines, MAX_LINES, onboardingTarget } from '../../domain/onboarding'
import { useT } from '../../i18n'
import { LANGS } from '../../i18n/lang'
import './onboarding.css'

interface MonthLine {
  text: string
  /** Id of a Year Goal, or '' for none. */
  parentId: string
}

const blankLines = () => Array.from({ length: MAX_LINES }, () => '')
const blankMonthLines = (): MonthLine[] => Array.from({ length: MAX_LINES }, () => ({ text: '', parentId: '' }))

/**
 * First-launch overlay (App mounts it while `meta.onboardingDone === false`).
 * Step 1 language, Step 2 Year Goals, Step 3 Month Goals. Next saves the step's
 * lines; Skip moves on without saving them; Next or Skip on Step 3 finishes.
 * `today` is for tests; the target period is fixed when the overlay opens.
 */
export function Onboarding({ today }: { today?: string }) {
  const { t, lang } = useT()
  const [target] = useState(() => onboardingTarget(today ?? todayLocal()))
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [busy, setBusy] = useState(false)
  const [yearLines, setYearLines] = useState(blankLines)
  const [monthLines, setMonthLines] = useState(blankMonthLines)
  // Year Goals of the target year already in the DB (typed in Step 2 or from earlier use).
  const yearGoals = usePlanItems('year', target.year)?.filter((g) => g.status !== 'dropped') ?? []

  const monthName = formatMonthLabel(target.month, lang).replace(/\s*\d{4}$/, '')

  const finish = () => updateMeta({ onboardingDone: true })

  const run = async (work: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await work()
    } finally {
      setBusy(false)
    }
  }

  const nextFromYear = () =>
    run(async () => {
      for (const text of cleanLines(yearLines)) await addPlanItem({ level: 'year', period: target.year, text })
      setStep(3)
    })

  const nextFromMonth = () =>
    run(async () => {
      const validParents = new Set(yearGoals.map((g) => g.id))
      for (const { text, parentId } of cleanEntries(monthLines)) {
        await addPlanItem({
          level: 'month',
          period: target.month,
          text,
          ...(parentId && validParents.has(parentId) ? { parentId } : {}),
        })
      }
      await finish()
    })

  const skipFromMonth = () => run(finish)

  const [onNext, onSkip] =
    step === 1
      ? [() => setStep(2), () => setStep(2)]
      : step === 2
        ? [nextFromYear, () => setStep(3)]
        : [nextFromMonth, skipFromMonth]

  return (
    <div className="onboarding" role="dialog" aria-modal="true" aria-label={t('onboarding.dialog')}>
      <div className="column onboarding-body">
        {step === 1 && (
          <>
            <h1>{t('settings.language')}</h1>
            <div className="segmented" role="group" aria-label={t('settings.language')}>
              {LANGS.map((code) => (
                <button
                  key={code}
                  type="button"
                  className={`seg${lang === code ? ' active' : ''}`}
                  aria-pressed={lang === code}
                  onClick={() => void setUiLanguage(code)}
                >
                  {t(code === 'th' ? 'lang.th' : 'lang.en')}
                </button>
              ))}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1>{t('onboarding.yearTitle', { year: target.year })}</h1>
            {yearLines.map((text, i) => (
              <input
                key={i}
                type="text"
                className="onboarding-line"
                value={text}
                aria-label={t('onboarding.line', { n: i + 1 })}
                placeholder={t('onboarding.line', { n: i + 1 })}
                enterKeyHint="next"
                onChange={(e) => setYearLines((lines) => lines.map((l, j) => (j === i ? e.target.value : l)))}
              />
            ))}
          </>
        )}

        {step === 3 && (
          <>
            <h1>{t('onboarding.monthTitle', { month: monthName })}</h1>
            {monthLines.map((line, i) => (
              <div key={i} className="onboarding-month-line">
                <input
                  type="text"
                  className="onboarding-line"
                  value={line.text}
                  aria-label={t('onboarding.line', { n: i + 1 })}
                  placeholder={t('onboarding.line', { n: i + 1 })}
                  enterKeyHint="next"
                  onChange={(e) =>
                    setMonthLines((lines) => lines.map((l, j) => (j === i ? { ...l, text: e.target.value } : l)))
                  }
                />
                {yearGoals.length > 0 && (
                  <select
                    className="onboarding-parent"
                    value={line.parentId}
                    aria-label={t('onboarding.parent')}
                    onChange={(e) =>
                      setMonthLines((lines) => lines.map((l, j) => (j === i ? { ...l, parentId: e.target.value } : l)))
                    }
                  >
                    <option value="">{t('onboarding.parentNone')}</option>
                    {yearGoals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.text}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </>
        )}

        <div className="onboarding-actions">
          <button type="button" className="btn" disabled={busy} onClick={() => void onSkip()}>
            {t('onboarding.skip')}
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void onNext()}>
            {t('onboarding.next')}
          </button>
        </div>
      </div>
    </div>
  )
}
