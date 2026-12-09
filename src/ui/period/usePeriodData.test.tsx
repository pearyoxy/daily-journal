import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { addNote, toggleNoteStar } from '../../db/notes'
import { seedDb } from '../../test/db'
import { usePeriodData } from './usePeriodData'

function Probe() {
  const data = usePeriodData('week', '2026-12-07')
  return <div data-testid="out">{data ? JSON.stringify(data.notes.map((n) => n.starred)) : 'loading'}</div>
}

beforeEach(async () => {
  await seedDb()
})

describe('usePeriodData', () => {
  it('sees a Note that was added and starred while the view was closed (no stale Dexie cache)', async () => {
    const { unmount } = render(<Probe />)
    await screen.findByText('[]')
    unmount()
    const note = await addNote('2026-12-08', 'x', new Date('2026-12-08T12:00:00').getTime())
    await toggleNoteStar(note.id)
    render(<Probe />)
    expect(await screen.findByText('[true]')).toBeTruthy()
  })
})
