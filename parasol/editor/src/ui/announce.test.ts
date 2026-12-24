// What a screen reader hears: moves, duplicates, Turn into, to-dos checked and blocks
// selected are said through the kit's live region; typing and undo say nothing here. A to-do's
// box is a checkbox with its state, and a screen reader's press on it checks the to-do.
import { describe, expect, it } from 'vitest'
import { doc, editorWith, p, press, todo } from '../testing'

/** What the kit's polite live region says after `act` (it fills a moment after the change). */
async function heard(act: () => void): Promise<string | null> {
	act()
	await new Promise((r) => setTimeout(r, 90))
	return document.querySelector('[data-parasol-announcer="polite"]')?.textContent || null
}

describe('announcements', () => {
	it('says where a block moved', async () => {
		const v = editorWith(doc(p('one<>'), p('two'), p('three')))
		expect(await heard(() => press(v, 'Alt-Shift-ArrowDown'))).toBe('Moved to block 2 of 3')
	})
	it('says a block turned into another kind', async () => {
		const v = editorWith(doc(p('one<>')))
		expect(await heard(() => press(v, 'Mod-Alt-1'))).toBe('Heading 1')
	})
	it('says a to-do was checked from the keyboard', async () => {
		const v = editorWith(doc(todo('milk<>')))
		expect(await heard(() => press(v, 'Mod-Enter'))).toBe('Checked')
		expect(await heard(() => press(v, 'Mod-Enter'))).toBe('Unchecked')
	})
	it('says how many blocks are selected', async () => {
		const v = editorWith(doc(p('one<>'), p('two')))
		expect(await heard(() => press(v, 'Escape'))).toBe('Block selected')
		expect(await heard(() => press(v, 'Shift-ArrowDown'))).toBe('2 blocks selected')
	})
})

describe('the to-do box', () => {
	it('is a checkbox with its state', () => {
		const v = editorWith(doc(todo('milk'), todo(0, true, 'eggs')))
		const boxes = [...v.dom.querySelectorAll('[role="checkbox"]')]
		expect(boxes.map((b) => b.getAttribute('aria-checked'))).toEqual(['false', 'true'])
		expect(boxes[0].getAttribute('aria-label')).toBe('Done')
	})
	it('checks its to-do when a screen reader presses it', () => {
		const v = editorWith(doc(todo('milk')))
		v.dom.querySelector<HTMLElement>('[role="checkbox"]')!.click()
		expect(v.state.doc.child(0).attrs.checked).toBe(true)
		expect(v.dom.querySelector('[role="checkbox"]')!.getAttribute('aria-checked')).toBe('true')
	})
	it('leaves the text and the caret alone', () => {
		const v = editorWith(doc(todo('milk<>')))
		expect(v.state.doc.child(0).textContent).toBe('milk')
		expect(v.dom.querySelector('.flat-list-item')!.textContent).toBe('milk')
	})
})

describe('undo step names', () => {
	it('names block changes for the undo list and "Undo: …"', async () => {
		const { EditorHistory } = await import('./history.svelte')
		let view: import('prosemirror-view').EditorView | undefined
		const history = new EditorHistory(() => view)
		view = editorWith(doc(p('one<>'), todo('two')), { editor: { ontransaction: (tr, before, after) => history.track(tr, before, after) } })
		press(view, 'Alt-Shift-ArrowDown')
		press(view, 'Mod-Alt-1')
		expect(history.steps.map((s) => s.summary)).toEqual(['Move block', 'Turn into Heading 1'])
	})
})
