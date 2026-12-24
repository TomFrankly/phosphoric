// TagPicker: a find-or-add list of options drawn as Tags. The find field has the keys; the part
// reports picks, new names and how the person finished, and its owner decides what to keep.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import TagPicker from './tag-picker.svelte'

afterEach(cleanup)

const options = [
	{ id: 'design', label: 'Design', hue: 'teal' as const },
	{ id: 'bug', label: 'Bug', hue: 'red' as const },
	{ id: 'docs', label: 'Docs', hue: 'blue' as const },
]
const names = () => screen.getAllByRole('option').map((o) => o.textContent?.replace(/\s+/g, ' ').trim())
const field = () => screen.getByRole('combobox', { name: 'Labels' })

describe('TagPicker', () => {
	it('lists the options, with the picked ones selected', () => {
		render(TagPicker, { options, value: ['bug'], label: 'Labels' })
		expect(names()).toEqual(['Design', 'Bug', 'Docs'])
		expect(screen.getAllByRole('option').map((o) => o.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false'])
	})

	it('typing filters the options', async () => {
		render(TagPicker, { options, label: 'Labels' })
		await fireEvent.input(field(), { target: { value: 'd' } })
		expect(names()).toEqual(['Design', 'Docs'])
		await fireEvent.input(field(), { target: { value: 'DOC' } })
		expect(names()).toEqual(['Docs'])
	})

	it('starts from its seed', () => {
		render(TagPicker, { options, label: 'Labels', seed: 'bu' })
		expect(names()).toEqual(['Bug'])
	})

	it('Enter picks the highlighted option', async () => {
		const onchange = vi.fn()
		render(TagPicker, { options, label: 'Labels', onchange })
		await fireEvent.keyDown(field(), { key: 'ArrowDown' })
		await fireEvent.keyDown(field(), { key: 'Enter' })
		expect(onchange).toHaveBeenCalledWith(['bug'])
	})

	it('names the highlighted option from the find field, a combobox over the list', async () => {
		render(TagPicker, { options, label: 'Labels' })
		const list = screen.getByRole('listbox', { name: 'Labels' })
		expect(field().getAttribute('aria-controls')).toBe(list.id)
		const active = () => document.getElementById(field().getAttribute('aria-activedescendant') ?? '')?.textContent?.trim()
		expect(active()).toBe('Design')
		await fireEvent.keyDown(field(), { key: 'ArrowDown' })
		expect(active()).toBe('Bug')
	})

	it('with several to pick, a pick toggles and clears the find field', async () => {
		const onchange = vi.fn()
		render(TagPicker, { options, value: ['bug'], multiple: true, label: 'Labels', onchange })
		await fireEvent.input(field(), { target: { value: 'des' } })
		await fireEvent.keyDown(field(), { key: 'Enter' })
		expect(onchange).toHaveBeenLastCalledWith(['bug', 'design'])
		expect((field() as HTMLInputElement).value).toBe('')
		await fireEvent.click(screen.getAllByRole('option')[1])
		expect(onchange).toHaveBeenLastCalledWith(['design'])
	})

	it('an unknown name offers Add and calls create', async () => {
		const oncreate = vi.fn()
		const onchange = vi.fn()
		render(TagPicker, { options, label: 'Labels', oncreate, onchange })
		await fireEvent.input(field(), { target: { value: ' Doc ' } })
		expect(names()).toEqual(['Docs', 'Add Doc'])
		await fireEvent.keyDown(field(), { key: 'ArrowDown' })
		await fireEvent.keyDown(field(), { key: 'Enter' })
		expect(oncreate).toHaveBeenCalledWith('Doc')
		expect(onchange).not.toHaveBeenCalled()
	})

	it('offers no Add for a name that is an option, or with no oncreate', async () => {
		const { unmount } = render(TagPicker, { options, label: 'Labels', oncreate: vi.fn() })
		await fireEvent.input(field(), { target: { value: 'docs' } })
		expect(names()).toEqual(['Docs'])
		unmount()
		render(TagPicker, { options, label: 'Labels' })
		await fireEvent.input(field(), { target: { value: 'zzz' } })
		expect(screen.queryAllByRole('option')).toEqual([])
	})

	it('Backspace on an empty field removes the last picked tag when several can be picked', async () => {
		const onchange = vi.fn()
		render(TagPicker, { options, value: ['design', 'bug'], multiple: true, label: 'Labels', onchange })
		await fireEvent.keyDown(field(), { key: 'Backspace' })
		expect(onchange).toHaveBeenCalledWith(['design'])
		expect(screen.getAllByRole('option').map((o) => o.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
	})

	it('Backspace leaves a single pick alone', async () => {
		const onchange = vi.fn()
		render(TagPicker, { options, value: ['design'], label: 'Labels', onchange })
		await fireEvent.keyDown(field(), { key: 'Backspace' })
		expect(onchange).not.toHaveBeenCalled()
	})

	it('says how the person finished', async () => {
		const onclose = vi.fn()
		render(TagPicker, { options, multiple: true, label: 'Labels', onclose })
		await fireEvent.keyDown(field(), { key: 'Enter' })
		await fireEvent.keyDown(field(), { key: 'Escape' })
		await fireEvent.keyDown(field(), { key: 'Tab' })
		await fireEvent.keyDown(field(), { key: 'Tab', shiftKey: true })
		await fireEvent.focusOut(field())
		expect(onclose.mock.calls.map((c) => c[0])).toEqual(['enter', 'escape', 'tab', 'shift-tab', 'blur'])
	})
})
