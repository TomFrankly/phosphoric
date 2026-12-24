// The editor as an undo-router surface: colour a block, leave the editor (a theme picked),
// ⌘Z on the page undoes it and the caret goes back into the editor; a change that isn't an undo
// step doesn't count as used; a read-only or destroyed editor is never reached.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { EditorView } from 'prosemirror-view'
import { installUndoRouter, resetUndoRouter } from '@parasolui/ui/undo'
import { setBlockColor } from '../extensions/color'
import { doc, editorWith, p } from '../testing'
import { editorUndoSurface, type EditorUndoSurface } from './undo-surface'

let uninstall: () => void
beforeEach(() => {
	resetUndoRouter()
	uninstall = installUndoRouter(window, { mac: true })
})
afterEach(() => uninstall())

/** An editor wired as PageEditor wires it. */
function page(text = 'one<>') {
	let view: EditorView | undefined
	let surface: EditorUndoSurface | undefined
	surface = editorUndoSurface(() => view)
	view = editorWith(doc(p(text)), { editor: { ontransaction: (tr) => surface!.track(tr) } })
	return { view, surface }
}

const colorOf = (view: EditorView) => view.state.doc.child(0).attrs.color ?? null
const undoKey = { key: 'z', code: 'KeyZ', metaKey: true, bubbles: true, cancelable: true }
const pressOn = (el: EventTarget, init: KeyboardEventInit = undoKey) => {
	const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
	el.dispatchEvent(e)
	return e
}
const outside = () => {
	const button = document.body.appendChild(document.createElement('button'))
	button.textContent = 'Theme'
	button.focus()
	return button
}

describe('editor undo surface', () => {
	it('⌘Z on a button outside undoes the block color, and the caret goes back in', () => {
		const { view } = page()
		setBlockColor([0], 'red')(view.state, view.dispatch)
		expect(colorOf(view)).toBe('red')
		const button = outside()
		expect(pressOn(button).defaultPrevented).toBe(true)
		expect(colorOf(view)).toBe(null)
		expect(document.activeElement).toBe(view.dom)
		// ⇧⌘Z from outside again brings it back.
		button.focus()
		pressOn(button, { ...undoKey, shiftKey: true })
		expect(colorOf(view)).toBe('red')
		button.remove()
	})

	it('from inside a menu it undoes and focus stays in the menu', () => {
		const { view } = page()
		setBlockColor([0], 'red')(view.state, view.dispatch)
		const menu = document.body.appendChild(document.createElement('div'))
		menu.setAttribute('role', 'menu')
		const item = menu.appendChild(document.createElement('button'))
		item.focus()
		pressOn(item)
		expect(colorOf(view)).toBe(null)
		expect(document.activeElement).toBe(item)
		menu.remove()
	})

	it('the last edited of two editors is the one undone', () => {
		const a = page('a<>')
		const b = page('b<>')
		setBlockColor([0], 'red')(b.view.state, b.view.dispatch)
		setBlockColor([0], 'blue')(a.view.state, a.view.dispatch)
		const button = outside()
		pressOn(button)
		expect(colorOf(a.view)).toBe(null)
		expect(colorOf(b.view)).toBe('red')
		button.remove()
	})

	it('a change that is not an undo step does not make it the last used', () => {
		const { view } = page()
		view.dispatch(view.state.tr.insertText('x').setMeta('addToHistory', false))
		const button = outside()
		expect(pressOn(button).defaultPrevented).toBe(false)
		button.remove()
	})

	it('a read-only editor or one unregistered (destroyed) is never reached', () => {
		const { view, surface } = page()
		setBlockColor([0], 'red')(view.state, view.dispatch)
		view.setProps({ editable: () => false })
		const button = outside()
		expect(pressOn(button).defaultPrevented).toBe(false)
		view.setProps({ editable: () => true })
		surface.unregister()
		expect(pressOn(button).defaultPrevented).toBe(false)
		expect(colorOf(view)).toBe('red')
		button.remove()
	})
})
