/** DetailFields edited in place: the value as a button, the caller's editor in its place, and Edit beside a live value. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import DetailFields from './DetailFields.svelte'
import Fixture from './DetailFieldsFixture.test.svelte'
import { resetKitHost, setKitHost } from '../host'
import { shellTipOf } from './shellTooltip.svelte'

afterEach(cleanup)

const dd = (key: string) => document.querySelector<HTMLElement>(`dd[data-field="${key}"]`)!

describe('DetailFields', () => {
	it('stays a plain list when nothing is editable', () => {
		render(DetailFields, { fields: [{ label: 'Kind', value: 'special-attack', slug: true }, { label: 'Due' }] })
		// Its only buttons are the copy buttons.
		expect(document.querySelector('button:not([data-copy-button])')).toBeNull()
		expect([...document.querySelectorAll('dd')].map((d) => d.textContent?.trim())).toEqual(['Special Attack', '—'])
	})

	it('draws an editable value as a button that asks to edit', async () => {
		const onedit = vi.fn()
		render(Fixture, { onedit })
		const button = screen.getByTestId('edit-name')
		expect(button.tagName).toBe('BUTTON')
		expect(button.textContent).toContain('Mocha')
		expect(dd('name').contains(button)).toBe(true)
		await fireEvent.click(button)
		expect(onedit).toHaveBeenCalledWith(expect.objectContaining({ key: 'name' }))
	})

	it('puts the editor snippet in place of the value while editing', async () => {
		render(Fixture)
		expect(screen.queryByTestId('editor')).toBeNull()
		await fireEvent.click(screen.getByTestId('edit-name'))
		await tick()
		const editor = screen.getByTestId('editor')
		expect(dd('name').contains(editor)).toBe(true)
		expect(editor.parentElement?.className).toContain('parasol-fields-edit')
		expect(screen.queryByTestId('edit-name')).toBeNull()
		// Only the field being edited changes.
		expect(screen.getByTestId('edit-site')).toBeTruthy()
	})

	const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()))
	async function edit(testid: string) {
		await fireEvent.click(screen.getByTestId(testid))
		await tick()
		const editor = screen.getByTestId('editor')
		editor.focus()
		return editor
	}

	it("gives focus back to the field's button when Esc closes its editor", async () => {
		render(Fixture)
		const editor = await edit('edit-name')
		await fireEvent.keyDown(editor, { key: 'Escape' })
		await tick()
		// At once, before a dialog's focus trap would pick a control of its own.
		expect(document.activeElement).toBe(screen.getByTestId('edit-name'))
		await frame()
		expect(document.activeElement).toBe(screen.getByTestId('edit-name'))
	})

	it("gives it to a live field's Edit button too", async () => {
		render(Fixture)
		const editor = await edit('edit-site')
		await fireEvent.keyDown(editor, { key: 'Escape' })
		await tick()
		await frame()
		expect(document.activeElement).toBe(screen.getByTestId('edit-site'))
	})

	it('a click into another field keeps its focus', async () => {
		render(Fixture)
		const editor = await edit('edit-name')
		// A real press: the pointer goes down on the other field, the editor loses focus and closes,
		// and the browser has focus on the page's body until the press lands.
		const other = screen.getByTestId('edit-site')
		await fireEvent.pointerDown(other)
		editor.blur()
		await tick()
		expect(screen.queryByTestId('editor')).toBeNull()
		expect(document.activeElement).toBe(document.body)
		other.focus()
		await frame()
		expect(document.activeElement).toBe(other)
		// And a browser that leaves focus on the body after a press (Safari, on a button) keeps that.
		await fireEvent.click(screen.getByTestId('edit-name'))
		await tick()
		screen.getByTestId('editor').focus()
		await fireEvent.pointerDown(document.body)
		screen.getByTestId('editor').blur()
		await tick()
		await frame()
		expect(document.activeElement).toBe(document.body)
	})

	it('going from one field straight to another moves no focus', async () => {
		const { rerender } = render(DetailFields, { fields: [{ key: 'a', label: 'A', value: '1', editable: true }, { key: 'b', label: 'B', value: '2', editable: true }], editing: 'a' })
		await fireEvent.keyDown(document.body, { key: 'Tab' })
		await rerender({ editing: 'b' })
		await frame()
		expect(document.activeElement).toBe(document.body)
	})

	it('keeps a live value out of a button, with Edit beside it', async () => {
		const onedit = vi.fn()
		render(Fixture, { onedit })
		const link = dd('site').querySelector('a')!
		expect(link.closest('button')).toBeNull()
		const edit = screen.getByTestId('edit-site')
		expect(edit.getAttribute('aria-label')).toBe('Edit Site')
		expect(edit.contains(link)).toBe(false)
		await fireEvent.click(edit)
		expect(onedit).toHaveBeenCalledWith(expect.objectContaining({ key: 'site' }))
		// A live value that isn't editable (a tick box is its own editor) gets no Edit button.
		expect(dd('done').querySelector('button')).toBeNull()
		expect(dd('done').querySelector('input[type="checkbox"]')).not.toBeNull()
	})

	it('shows Empty for a value that is missing, and marks one that differs from its default', () => {
		render(Fixture)
		expect(dd('due').textContent?.trim()).toBe('Empty')
		expect(dd('due').classList.contains('marked')).toBe(true)
		expect(dd('name').classList.contains('marked')).toBe(false)
	})
})

describe('DetailFields copy buttons', () => {
	let copied: string[]
	beforeEach(() => {
		copied = []
		Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t: string): Promise<void> => (copied.push(t), Promise.resolve()) } })
	})
	afterEach(() => resetKitHost())
	const copy = (key: string) => dd(key).querySelector<HTMLElement>('[data-copy-button]')

	it('gives a value with text a copy button, named for the field, with the tooltip "Copy"', () => {
		render(Fixture)
		const button = copy('name')!
		expect(button.getAttribute('aria-label')).toBe('Copy Name')
		expect(shellTipOf(button)?.text).toBe('Copy')
		// A slug copies as it reads; a live value's copy button is one of its controls, before Edit.
		expect(copy('kind')).not.toBeNull()
		expect(copy('site')?.closest('.parasol-fields-live')).not.toBeNull()
		expect(copy('site')?.closest('.parasol-fields-copy')?.nextElementSibling).toBe(screen.getByTestId('edit-site'))
	})

	it('leaves it off an empty value, a value with no text, and a field that says copy: ""', () => {
		render(DetailFields, { fields: [{ key: 'a', label: 'A', empty: true, value: 'x' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C', value: 'x', copy: '' }] })
		expect(document.querySelector('[data-copy-button]')).toBeNull()
	})

	it('copies the value as plain text, or its own copy text', async () => {
		render(DetailFields, {
			fields: [
				{ key: 'kind', label: 'Kind', value: 'special-attack', slug: true },
				{ key: 'tags', label: 'Tags', copy: 'Alpha, Beta' },
			],
		})
		await fireEvent.click(copy('kind')!)
		await fireEvent.click(copy('tags')!)
		await tick()
		expect(copied).toEqual(['Special Attack', 'Alpha, Beta'])
	})

	it("keeps an editable row to one Tab stop: ⌘C on its value copies, a read-only row's button is its stop", async () => {
		render(Fixture)
		expect(copy('name')?.tabIndex).toBe(-1)
		expect(copy('kind')?.tabIndex).toBe(0)
		const value = screen.getByTestId('edit-name')
		value.focus()
		await fireEvent.keyDown(value, { key: 'c', metaKey: true })
		await tick()
		expect(copied).toEqual(['Mocha'])
		// Ctrl+C too; a key without the modifier, or with text selected, is left alone.
		await fireEvent.keyDown(value, { key: 'c', ctrlKey: true })
		await fireEvent.keyDown(value, { key: 'c' })
		await tick()
		expect(copied).toEqual(['Mocha', 'Mocha'])
	})

	it('draws none while the field is being edited, and none with copyButtons off or the kit host saying so', async () => {
		const { unmount } = render(Fixture)
		await fireEvent.click(screen.getByTestId('edit-name'))
		await tick()
		expect(copy('name')).toBeNull()
		unmount()
		const one = render(DetailFields, { fields: [{ key: 'a', label: 'A', value: 'x' }], copyButtons: false })
		expect(document.querySelector('[data-copy-button]')).toBeNull()
		one.unmount()
		setKitHost({ copyButtons: () => false })
		render(DetailFields, { fields: [{ key: 'a', label: 'A', value: 'x' }] })
		expect(document.querySelector('[data-copy-button]')).toBeNull()
	})
})
