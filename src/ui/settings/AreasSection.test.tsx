import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { listAreas } from '../../db/areas'
import { updateMeta } from '../../db/meta'
import { addPlanItem, setPlanStatus } from '../../db/plan'
import { seedDb } from '../../test/db'
import { renderWithProviders } from '../../test/render'
import { AreasSection } from './AreasSection'

beforeEach(async () => {
  await seedDb()
  await updateMeta({ uiLanguage: 'en' })
})

const render = () => renderWithProviders(<AreasSection />, { initialLang: 'en' })
const rowOf = async (name: string) => (await screen.findByText(name)).closest('li') as HTMLElement

describe('AreasSection', () => {
  it('lists the default Areas in order with emoji and localised names', async () => {
    render()
    await screen.findByText('Work')
    const items = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(items[0]).toContain('💼')
    expect(items.map((t) => ['Work', 'Health', 'Relationships', 'Money', 'Learning'].findIndex((n) => t!.includes(n)))).toEqual([0, 1, 2, 3, 4])
  })

  it('adds an Area', async () => {
    const user = userEvent.setup()
    render()
    await user.type(await screen.findByPlaceholderText('New area name'), 'Hobby{Enter}')
    expect(await screen.findByText('Hobby')).toBeTruthy()
    expect((await listAreas()).at(-1)?.name).toBe('Hobby')
  })

  it('renames an Area (a default one too)', async () => {
    const user = userEvent.setup()
    render()
    const row = await rowOf('Work')
    await user.click(within(row).getByRole('button', { name: 'Rename' }))
    const input = within(row).getByLabelText('Name')
    await user.clear(input)
    await user.type(input, 'Job{Enter}')
    expect(await screen.findByText('Job')).toBeTruthy()
    expect((await listAreas())[0].name).toBe('Job')
  })

  it('does not save an empty name', async () => {
    const user = userEvent.setup()
    render()
    const row = await rowOf('Work')
    await user.click(within(row).getByRole('button', { name: 'Rename' }))
    await user.clear(within(row).getByLabelText('Name'))
    expect((within(row).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('hides and unhides', async () => {
    const user = userEvent.setup()
    render()
    const row = await rowOf('Health')
    await user.click(within(row).getByRole('button', { name: 'Hide' }))
    await waitFor(async () => expect((await listAreas())[1].hidden).toBe(true))
    expect(await within(row).findByText('Hidden')).toBeTruthy()
    await user.click(within(row).getByRole('button', { name: 'Show' }))
    await waitFor(async () => expect((await listAreas())[1].hidden).toBe(false))
  })

  it('reorders', async () => {
    const user = userEvent.setup()
    render()
    const row = await rowOf('Health')
    await user.click(within(row).getByRole('button', { name: 'Move up' }))
    await waitFor(async () => expect((await listAreas())[0].defaultKey).toBe('health'))
    await waitFor(() => expect(screen.getAllByRole('listitem')[0].textContent).toContain('Health'))
  })

  it('deletes an unused Area', async () => {
    const user = userEvent.setup()
    render()
    const row = await rowOf('Money')
    await user.click(within(row).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByText('Money')).toBeNull())
    expect((await listAreas()).length).toBe(4)
  })

  it('cannot delete an Area used by any item, even a dropped one', async () => {
    const [work] = await listAreas()
    const item = await addPlanItem({ level: 'week', period: '2026-12-07', text: 'x', areaId: work.id })
    await setPlanStatus(item.id, 'dropped')
    render()
    const row = await rowOf('Work')
    expect(within(row).queryByRole('button', { name: 'Delete' })).toBeNull()
    expect(within(row).getByText('In use — hide instead of deleting')).toBeTruthy()
    // the other Areas can be deleted
    expect(within(await rowOf('Health')).getByRole('button', { name: 'Delete' })).toBeTruthy()
  })

  it('shows the title in Thai', async () => {
    await updateMeta({ uiLanguage: 'th' })
    renderWithProviders(<AreasSection />, { initialLang: 'th' })
    expect(await screen.findByRole('heading', { name: 'พื้นที่ชีวิต' })).toBeTruthy()
    expect(await screen.findByText('งาน')).toBeTruthy()
  })
})
