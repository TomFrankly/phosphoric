// EditableIcon: the icon as a button that opens the IconPicker; a pick sets it and closes the
// picker, Colour (the same icon again) keeps it open, Remove clears it. Read-only, it's the icon alone.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import EditableIcon from './editable-icon.svelte'
import { clearRecentIcons, searchNames, type IconSource } from '../../icon-value'

afterEach(cleanup)
beforeEach(() => {
	clearRecentIcons()
	localStorage.removeItem('parasol:icon-picker:source')
})

const shapes: IconSource = {
	id: 'shapes',
	name: 'Shapes',
	icon: 'lucide:box',
	color: true,
	local: true,
	search: (q) => ({ groups: [{ id: 'all', items: searchNames([{ name: 'house' }, { name: 'star' }], q).map(({ name }) => ({ value: { type: 'icon', name: `lucide:${name}` }, label: name[0].toUpperCase() + name.slice(1) })) }] }),
}

// The picker's popover is hidden from the accessibility tree while it animates in (jsdom never ends it).
const options = () => screen.queryAllByRole('option', { hidden: true })

describe('EditableIcon', () => {
	it('opens the picker; a pick changes the icon and closes it', async () => {
		const onchange = vi.fn()
		render(EditableIcon, { value: '🚀', onchange, sources: [shapes], label: 'Page icon' })
		await fireEvent.click(screen.getByRole('button', { name: 'Change icon' }))
		const field = await screen.findByRole('combobox', { hidden: true })
		await waitFor(() => expect(options()).toHaveLength(2))
		await fireEvent.input(field, { target: { value: 'star' } })
		await waitFor(() => expect(options()).toHaveLength(1))
		await fireEvent.keyDown(field, { key: 'Enter' })
		expect(onchange).toHaveBeenCalledWith({ type: 'icon', name: 'lucide:star' })
		await waitFor(() => expect(screen.queryByTestId('editable-icon-picker')).toBeNull())
	})

	it('Remove clears the icon', async () => {
		const onchange = vi.fn()
		render(EditableIcon, { value: { type: 'icon', name: 'lucide:house' }, onchange, sources: [shapes] })
		await fireEvent.click(screen.getByRole('button', { name: 'Change icon' }))
		await fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
		expect(onchange).toHaveBeenCalledWith(null)
	})

	it('keeps a press to itself, so the row under it isn’t picked', async () => {
		const outer = vi.fn()
		const { container } = render(EditableIcon, { value: '🚀', onchange: () => {}, sources: [shapes] })
		container.addEventListener('click', outer)
		await fireEvent.click(screen.getByRole('button', { name: 'Change icon' }))
		expect(outer).not.toHaveBeenCalled()
	})

	it('without onchange is the icon alone, and with no icon and no fallback draws no button', () => {
		const { unmount } = render(EditableIcon, { value: '🚀' })
		expect(screen.queryByRole('button')).toBeNull()
		expect(screen.getByText('🚀')).toBeInTheDocument()
		unmount()
		render(EditableIcon, { value: null, onchange: () => {} })
		expect(screen.queryByRole('button')).toBeNull()
	})
})
