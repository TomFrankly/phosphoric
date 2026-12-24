/** Selected blocks in the page editor: keys, undo and redo, and deleting with sub-rows. */
import { redo, undo } from 'prosemirror-history'
import { TextSelection } from 'prosemirror-state'
import { afterEach, describe, expect, it } from 'vitest'
import type { EditorView } from 'prosemirror-view'
import { hasBlockSelection, selectBlocks, selectedBlocks } from './index'
import { createEditor } from '../../presets/page-editor'
import { docFrom } from '../../presets/page'

const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
const row = (text: string, depth = 0) => ({ type: 'flat_list_item', attrs: { kind: 'bullet', depth }, content: [{ type: 'text', text }] })

// jsdom draws nothing: undo scrolls the caret into view, which measures text.
const none = (): DOMRectList => Object.assign([], { item: (): DOMRect | null => null }) as unknown as DOMRectList
Range.prototype.getClientRects ??= none
Range.prototype.getBoundingClientRect ??= () => new DOMRect()
Element.prototype.getClientRects = none

let view: EditorView | undefined
afterEach(() => view?.destroy())

function open(content: unknown[]) {
	const mount = document.createElement('div')
	document.body.append(mount)
	view = createEditor(mount, { doc: docFrom({ type: 'doc', content }), placeholder: '', onchange: () => {}, onmenus: () => {}, onslashkey: () => false, onerror: () => {} })
	return view
}
const texts = (v: EditorView) => {
	const out: string[] = []
	v.state.doc.forEach((n) => out.push(n.textContent))
	return out
}
const starts = (v: EditorView) => {
	const out: number[] = []
	v.state.doc.forEach((_n, pos) => out.push(pos))
	return out
}
const key = (v: EditorView, k: string, init: KeyboardEventInit = {}) => v.dom.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))

describe('box selection in the page editor', () => {
	it('takes a list row’s sub-rows along', () => {
		const v = open([p('Intro'), row('Parent'), row('Child', 1), row('Grandchild', 2), row('Next')])
		const at = starts(v)
		selectBlocks(v, [at[1]])
		expect(selectedBlocks(v.state)).toEqual([at[1], at[2], at[3]])
	})

	it('Backspace removes the blocks, and undo brings them back selected', () => {
		const v = open([p('One'), p('Two'), p('Three'), p('Four')])
		const at = starts(v)
		selectBlocks(v, [at[1], at[2]])
		key(v, 'Backspace')
		expect(texts(v)).toEqual(['One', 'Four'])
		expect(hasBlockSelection(v.state)).toBe(false)
		undo(v.state, v.dispatch)
		expect(texts(v)).toEqual(['One', 'Two', 'Three', 'Four'])
		expect(selectedBlocks(v.state)).toEqual([at[1], at[2]])
	})

	it('undo selects the blocks a command changed again, wherever the caret went since; redo too', () => {
		const v = open([p('One'), p('Two'), p('Three')])
		const at = starts(v)
		selectBlocks(v, [at[1]])
		key(v, 'ArrowDown', { ctrlKey: true, shiftKey: true })
		expect(texts(v)).toEqual(['One', 'Three', 'Two'])
		const moved = starts(v)[2]
		// Let go, and put the caret in the first block.
		selectBlocks(v, [])
		v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 1)))
		undo(v.state, v.dispatch)
		expect(texts(v)).toEqual(['One', 'Two', 'Three'])
		expect(selectedBlocks(v.state)).toEqual([at[1]])
		redo(v.state, v.dispatch)
		expect(selectedBlocks(v.state)).toEqual([moved])
	})

	it('undo of a step made with no blocks selected lets a block selection go', () => {
		const v = open([p('One'), p('Two')])
		v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, 4)).insertText('!'))
		selectBlocks(v, [0])
		undo(v.state, v.dispatch)
		expect(texts(v)).toEqual(['One', 'Two'])
		expect(hasBlockSelection(v.state)).toBe(false)
	})

	it('undo brings back a block without an id after text above it was taken out elsewhere', () => {
		const v = open([p('One'), p('A long line that another tab takes out'), { type: 'from_a_newer_version' }, p('Last')])
		const block = v.state.doc.child(2)
		expect('id' in block.attrs).toBe(false)
		v.dispatch(v.state.tr.insertText('Typed first. ', 1))
		selectBlocks(v, [starts(v)[2]])
		key(v, 'Backspace')
		const long = starts(v)[1]
		v.dispatch(v.state.tr.delete(long, long + v.state.doc.child(1).nodeSize).setMeta('addToHistory', false))
		expect(texts(v)).toEqual(['Typed first. One', 'Last'])
		undo(v.state, v.dispatch)
		expect(v.state.doc.childCount).toBe(3)
		expect(v.state.doc.child(1).type).toBe(block.type)
		undo(v.state, v.dispatch)
		expect(texts(v)[0]).toBe('One')
	})

	it('deleting a list row deletes its sub-rows with it', () => {
		const v = open([row('Parent'), row('Child', 1), row('Sibling')])
		selectBlocks(v, [0])
		key(v, 'Delete')
		expect(texts(v)).toEqual(['Sibling'])
	})

	it('↑ ↓ move the selection, ⇧ grows it, Escape lets go', () => {
		const v = open([p('One'), p('Two'), p('Three')])
		const at = starts(v)
		selectBlocks(v, [at[1]])
		key(v, 'ArrowDown')
		expect(selectedBlocks(v.state)).toEqual([at[2]])
		key(v, 'ArrowUp', { shiftKey: true })
		expect(selectedBlocks(v.state)).toEqual([at[1], at[2]])
		key(v, 'Escape')
		expect(hasBlockSelection(v.state)).toBe(false)
	})

	it('Enter goes back to typing at the end of the last block', () => {
		const v = open([p('One'), p('Two')])
		const at = starts(v)
		selectBlocks(v, [at[0]])
		key(v, 'Enter')
		expect(hasBlockSelection(v.state)).toBe(false)
		expect(v.state.selection.from).toBe(at[0] + 1 + 'One'.length)
	})

	it('emptying the page leaves one empty paragraph to type in', () => {
		const v = open([p('Only')])
		selectBlocks(v, [0])
		key(v, 'Backspace')
		expect(v.state.doc.childCount).toBe(1)
		expect(v.state.doc.firstChild?.type.name).toBe('paragraph')
		expect(v.state.doc.textContent).toBe('')
	})
})
