import { useLiveQuery } from 'dexie-react-hooks'
import { Fragment, useMemo, useState } from 'react'
import { db, type Note } from '../../db/schema'
import { formatDate } from '../../domain/dates'
import { searchNotes, type Match } from '../../domain/search'
import { useT } from '../../i18n'
import { dayHref, TAB_HREF } from '../../routes'
import './search.css'

function Highlighted({ match }: { match: Match }) {
  const { text, ranges } = match
  const parts: React.ReactNode[] = []
  let at = 0
  ranges.forEach(([start, end], i) => {
    if (start > at) parts.push(<Fragment key={`t${i}`}>{text.slice(at, start)}</Fragment>)
    parts.push(<mark key={`m${i}`}>{text.slice(start, end)}</mark>)
    at = end
  })
  if (at < text.length) parts.push(<Fragment key="tail">{text.slice(at)}</Fragment>)
  return <>{parts}</>
}

/** Route `#/search`: Note search, results grouped by Day (newest first), each linking to `#/day/<date>`. */
export function SearchScreen() {
  const { t, lang } = useT()
  const [query, setQuery] = useState('')
  const searching = query.trim() !== ''

  // An empty query reads nothing; otherwise all Notes are read (live) and filtered in memory.
  const notes = useLiveQuery<Note[]>(() => (searching ? db.notes.toArray() : []), [searching])
  const groups = useMemo(() => (searching && notes ? searchNotes(notes, query) : []), [searching, notes, query])
  const ready = searching && notes !== undefined

  return (
    <section data-testid="search-screen">
      <header className="screen-header">
        <a className="icon-btn" href={TAB_HREF.today} aria-label={t('search.back')}>
          ‹
        </a>
        <h1>{t('today.search')}</h1>
      </header>
      <input
        type="search"
        className="search-input"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('search.placeholder')}
        aria-label={t('search.placeholder')}
        enterKeyHint="search"
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        autoFocus
      />
      {ready && groups.length === 0 && (
        <p className="muted" role="status">
          {t('search.noResults')}
        </p>
      )}
      {ready && groups.length > 0 && (
        <div aria-label={t('search.results')} role="region">
          {groups.map(({ date, hits }) => (
            <section key={date} className="search-day">
              <h2>{formatDate(date, lang)}</h2>
              <ul className="search-hits">
                {hits.map(({ note, match }) => (
                  <li key={note.id}>
                    <a className="search-hit" href={dayHref(date)}>
                      <Highlighted match={match} />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  )
}
