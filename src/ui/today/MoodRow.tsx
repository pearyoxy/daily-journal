import { MOOD_EMOJI, MOOD_VALUES, toggleDayMood, useDayMood } from '../../db/moods'
import { useT } from '../../i18n'

export function MoodRow({ day }: { day: string }) {
  const { t } = useT()
  const selected = useDayMood(day)
  return (
    <div className="mood-row" role="group" aria-label={t('today.moodLabel')}>
      {MOOD_VALUES.map((m) => (
        <button
          key={m}
          type="button"
          className="mood-btn"
          aria-pressed={selected === m}
          aria-label={t(`today.mood.${m}`)}
          onClick={() => void toggleDayMood(day, m)}
        >
          <span className="mood-emoji" aria-hidden="true">
            {MOOD_EMOJI[m]}
          </span>
          <span aria-hidden="true">{t(`today.mood.${m}`)}</span>
        </button>
      ))}
    </div>
  )
}
