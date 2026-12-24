// Breadcrumbs: the places above something as links, then itself (not a link).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import Breadcrumbs from './Breadcrumbs.svelte'

afterEach(cleanup)

const items = [
	{ id: 'home', label: 'Home', icon: 'lucide:house' as const },
	{ id: 'notes', label: 'Notes' },
	{ id: 'reading', label: 'Reading' },
]

describe('Breadcrumbs', () => {
	it('goes to a place above, and the last is where you are', async () => {
		const onnavigate = vi.fn()
		const { getAllByTestId, getByRole } = render(Breadcrumbs, { items, onnavigate })
		const crumbs = getAllByTestId('breadcrumbs-item') as HTMLButtonElement[]
		expect(crumbs.map((c) => c.textContent?.trim())).toEqual(['Home', 'Notes', 'Reading'])
		expect(getByRole('navigation', { name: 'Breadcrumbs' })).toBeTruthy()
		await fireEvent.click(crumbs[1])
		expect(onnavigate.mock.calls.map((c) => c[0])).toEqual(['notes'])
		expect(crumbs[2].disabled).toBe(true)
		expect(crumbs[2].getAttribute('aria-current')).toBe('location')
	})

	it('passes a middle-click on, for a new tab', async () => {
		const onnavigate = vi.fn()
		const { getAllByTestId } = render(Breadcrumbs, { items, onnavigate })
		await fireEvent(getAllByTestId('breadcrumbs-item')[0], new MouseEvent('auxclick', { button: 1, bubbles: true }))
		expect(onnavigate).toHaveBeenCalledWith('home', expect.any(MouseEvent))
	})

	it('renames where you are in place: Enter keeps it and gives the focus back', async () => {
		const onrename = vi.fn()
		const { getAllByTestId, getByTestId } = render(Breadcrumbs, { items, onnavigate: () => {}, onrename })
		const last = getAllByTestId('breadcrumbs-item')[2] as HTMLButtonElement
		expect(last.disabled).toBe(false)
		expect(last.getAttribute('aria-current')).toBe('location')
		await fireEvent.click(last)
		const field = getByTestId('breadcrumbs-rename') as HTMLInputElement
		expect(field.value).toBe('Reading')
		expect(document.activeElement).toBe(field)
		field.value = '  Read later '
		await fireEvent.keyDown(field, { key: 'Enter' })
		await tick()
		await tick()
		expect(onrename).toHaveBeenCalledWith('Read later')
		const back = getAllByTestId('breadcrumbs-item')[2]
		expect(document.activeElement).toBe(back)
	})

	it('F2 and a right-click start a rename; Escape puts the name back', async () => {
		const onrename = vi.fn()
		const { getAllByTestId, getByTestId, queryByTestId } = render(Breadcrumbs, { items, onnavigate: () => {}, onrename })
		await fireEvent.keyDown(getAllByTestId('breadcrumbs-item')[2], { key: 'F2' })
		const field = getByTestId('breadcrumbs-rename') as HTMLInputElement
		field.value = 'Other'
		await fireEvent.keyDown(field, { key: 'Escape' })
		await tick()
		await tick()
		expect(queryByTestId('breadcrumbs-rename')).toBeNull()
		expect(onrename).not.toHaveBeenCalled()
		expect(document.activeElement).toBe(getAllByTestId('breadcrumbs-item')[2])
		await fireEvent.contextMenu(getAllByTestId('breadcrumbs-item')[2])
		expect(getByTestId('breadcrumbs-rename')).toBeTruthy()
	})

	it('keeps the field open with what was typed when the rename is turned down', async () => {
		const onrename = vi.fn(() => false)
		const { getAllByTestId, getByTestId } = render(Breadcrumbs, { items, onnavigate: () => {}, onrename })
		await fireEvent.click(getAllByTestId('breadcrumbs-item')[2])
		const field = getByTestId('breadcrumbs-rename') as HTMLInputElement
		field.value = 'Notes'
		await fireEvent.keyDown(field, { key: 'Enter' })
		await tick()
		await tick()
		expect(onrename).toHaveBeenCalledWith('Notes')
		expect((getByTestId('breadcrumbs-rename') as HTMLInputElement).value).toBe('Notes')
	})

	it('an unchanged name calls nothing', async () => {
		const onrename = vi.fn()
		const { getAllByTestId, getByTestId } = render(Breadcrumbs, { items, onnavigate: () => {}, onrename })
		await fireEvent.click(getAllByTestId('breadcrumbs-item')[2])
		await fireEvent.keyDown(getByTestId('breadcrumbs-rename'), { key: 'Enter' })
		expect(onrename).not.toHaveBeenCalled()
	})

	it('draws nothing with no items', () => {
		const { queryByTestId } = render(Breadcrumbs, { items: [], onnavigate: () => {} })
		expect(queryByTestId('breadcrumbs')).toBeNull()
	})
})
