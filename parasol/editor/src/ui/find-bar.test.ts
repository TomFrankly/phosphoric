// The find bar in a real PageEditor (`find`): ⌘F opens it on the selection with the caret in its
// field, the search waits 80 ms after typing, ⌘G steps from anywhere, the buttons keep the focus
// where it was, Replace All is one undo step, and Escape gives the page back its focus with the
// match selected. Without `find`, ⌘F is left to the browser.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { undo } from 'prosemirror-history'
import { TextSelection } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import PageEditor from './PageEditor.svelte'
import type { PageEditorHandle } from './history.svelte'
import { findState } from '../extensions/find'
import { writeMarkdown } from '../markdown'
import { keyEvent } from '../testing'

afterEach(cleanup)

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
const bar = () => document.querySelector<HTMLElement>('[data-testid=find-bar]')
const field = () => document.querySelector<HTMLInputElement>('[data-testid=find-input]')!
const count = () => document.querySelector('[data-testid=find-count]')!.textContent!.trim()
const selected = (view: EditorView) => view.state.doc.textBetween(view.state.selection.from, view.state.selection.to)

async function editor(find = true) {
	let handle: PageEditorHandle | undefined
	render(PageEditor, { props: { doc: { type: 'doc', content: [p('The cat sat. The cat ran.'), p('No cat here? A cat!')] }, onchange: () => {}, find, onready: (h: PageEditorHandle) => (handle = h) } })
	await tick()
	const view = handle!.view
	view.focus()
	return view
}
/** A key pressed in the page, through ProseMirror's own key handling. */
const keyInPage = (view: EditorView, name: string) => {
	const event = keyEvent(name)
	view.dom.dispatchEvent(event)
	return event
}
const selectWord = (view: EditorView, from: number, to: number) => view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)))

describe('the find bar', () => {
	it('is not there without `find`: ⌘F is left to the browser', async () => {
		const view = await editor(false)
		expect(keyInPage(view, 'Mod-f').defaultPrevented).toBe(false)
		await tick()
		expect(bar()).toBeNull()
	})

	it('opens on ⌘F with the selected text, the caret in its field, and counts the matches', async () => {
		const view = await editor()
		selectWord(view, 5, 8)
		expect(keyInPage(view, 'Mod-f').defaultPrevented).toBe(true)
		await tick()
		await tick()
		expect(bar()).not.toBeNull()
		expect(field().value).toBe('cat')
		expect(document.activeElement).toBe(field())
		expect(count()).toBe('1 of 4')
	})

	it('searches 80 ms after the last key', async () => {
		const view = await editor()
		keyInPage(view, 'Mod-f')
		await tick()
		await tick()
		await fireEvent.input(field(), { target: { value: 'the' } })
		await wait(30)
		expect(findState(view.state).query).toBe('')
		await wait(80)
		await tick()
		expect(findState(view.state).query).toBe('the')
		expect(count()).toBe('1 of 2')
	})

	it('steps with Enter in the field and with ⌘G from anywhere, the buttons leaving the focus put', async () => {
		const view = await editor()
		selectWord(view, 5, 8)
		keyInPage(view, 'Mod-f')
		await tick()
		await tick()
		await fireEvent.keyDown(field(), { key: 'Enter' })
		await tick()
		expect(count()).toBe('2 of 4')
		// Focus has left the field (on the page's body): ⌘G still steps.
		field().blur()
		document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'g', metaKey: true, ctrlKey: true, bubbles: true, cancelable: true }))
		await tick()
		expect(count()).toBe('3 of 4')
		field().focus()
		const next = document.querySelector<HTMLElement>('[data-testid=find-next]')!
		const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
		next.dispatchEvent(press)
		expect(press.defaultPrevented).toBe(true)
		await fireEvent.click(next)
		expect(count()).toBe('4 of 4')
		expect(document.activeElement).toBe(field())
	})

	it('steps with ⌘G in the page too, selecting the match there', async () => {
		const view = await editor()
		selectWord(view, 5, 8)
		keyInPage(view, 'Mod-f')
		await tick()
		await tick()
		view.focus()
		expect(keyInPage(view, 'Mod-g').defaultPrevented).toBe(true)
		await tick()
		expect(count()).toBe('2 of 4')
		expect(selected(view)).toBe('cat')
		expect(view.state.selection.from).toBe(18)
	})

	it('replaces all as one undo step', async () => {
		const view = await editor()
		selectWord(view, 5, 8)
		keyInPage(view, 'Mod-f')
		await tick()
		await tick()
		await fireEvent.click(document.querySelector<HTMLElement>('[data-testid=find-toggle-replace]')!)
		const replace = document.querySelector<HTMLInputElement>('[data-testid=replace-input]')!
		await fireEvent.input(replace, { target: { value: 'dog' } })
		await fireEvent.click(document.querySelector<HTMLElement>('[data-testid=replace-all]')!)
		expect(writeMarkdown(view.state.doc).trim()).toBe('The dog sat. The dog ran.\n\nNo dog here? A dog!')
		undo(view.state, view.dispatch)
		expect(writeMarkdown(view.state.doc).trim()).toBe('The cat sat. The cat ran.\n\nNo cat here? A cat!')
	})

	it('closes on Escape, the page focused with the current match selected', async () => {
		const view = await editor()
		selectWord(view, 5, 8)
		keyInPage(view, 'Mod-f')
		await tick()
		await tick()
		await fireEvent.keyDown(field(), { key: 'Enter' })
		await fireEvent.keyDown(field(), { key: 'Escape' })
		await tick()
		expect(bar()).toBeNull()
		expect(findState(view.state).matches).toEqual([])
		expect(view.hasFocus()).toBe(true)
		expect(selected(view)).toBe('cat')
		expect(view.state.selection.from).toBe(18)
	})

	it('keeps Show Replace and the replacement when closed and opened again', async () => {
		const view = await editor()
		keyInPage(view, 'Mod-f')
		await tick()
		await tick()
		await fireEvent.click(document.querySelector('[data-testid=find-toggle-replace]')!)
		await tick()
		const replace = () => document.querySelector<HTMLInputElement>('[data-testid=replace-input]')
		await fireEvent.input(replace()!, { target: { value: 'dog' } })
		await fireEvent.keyDown(field(), { key: 'Escape' })
		await tick()
		expect(bar()).toBeNull()
		keyInPage(view, 'Mod-f')
		await tick()
		await tick()
		expect(replace()?.value).toBe('dog')
	})
})
