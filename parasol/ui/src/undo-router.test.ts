// The undo router: ⌘Z outside any field reaches the last used surface; a field keeps its
// own undo; focus inside a surface picks it; a gone surface is never reached.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installUndoRouter, registerUndo, resetUndoRouter, routeUndo, undoKeyOf, undoRouterInstalled, type UndoOptions, type UndoRegistration } from './undo-router'

/** A surface with a counter stack: `done` steps, undo takes one back. */
function stack(label: string, done = 0, root?: () => Element | null) {
	const calls: { did: 'undo' | 'redo'; options: UndoOptions }[] = []
	const s: { done: number; undone: number; calls: typeof calls; reg: UndoRegistration } = {
		done,
		undone: 0,
		calls,
		reg: registerUndo({
			label,
			root,
			canUndo: () => s.done > 0,
			canRedo: () => s.undone > 0,
			undo: (options) => (calls.push({ did: 'undo', options }), s.done--, s.undone++),
			redo: (options) => (calls.push({ did: 'redo', options }), s.done++, s.undone--),
		}),
	}
	return s
}

const press = (target: EventTarget, init: KeyboardEventInit) => {
	const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
	target.dispatchEvent(e)
	return e
}
const undoKey = { key: 'z', code: 'KeyZ', metaKey: true }
const redoKey = { key: 'z', code: 'KeyZ', metaKey: true, shiftKey: true }

let uninstall: () => void
beforeEach(() => {
	resetUndoRouter()
	document.body.innerHTML = ''
	uninstall = installUndoRouter(window, { mac: true })
})
afterEach(() => uninstall())

describe('undoKeyOf', () => {
	it('reads ⌘Z, ⇧⌘Z and ⌘Y on a Mac, Ctrl elsewhere', () => {
		const k = (init: KeyboardEventInit, mac = true) => undoKeyOf(new KeyboardEvent('keydown', init), mac)
		expect(k(undoKey)).toBe('undo')
		expect(k(redoKey)).toBe('redo')
		expect(k({ key: 'y', metaKey: true })).toBe('redo')
		expect(k({ key: 'z', ctrlKey: true })).toBe(null)
		expect(k({ key: 'z', ctrlKey: true }, false)).toBe('undo')
		expect(k({ key: 'y', ctrlKey: true }, false)).toBe('redo')
		expect(k({ key: 'z', metaKey: true, altKey: true })).toBe(null)
		expect(k({ key: 'x', metaKey: true })).toBe(null)
	})
})

describe('routing', () => {
	it('sends ⌘Z on the body to the last used surface', () => {
		const a = stack('a', 2)
		const b = stack('b', 2)
		a.reg.used()
		b.reg.used()
		const e = press(document.body, undoKey)
		expect(e.defaultPrevented).toBe(true)
		expect(b.done).toBe(1)
		expect(a.done).toBe(2)
		a.reg.used()
		press(document.body, undoKey)
		expect(a.done).toBe(1)
	})

	it('sends ⇧⌘Z and ⌘Y to redo', () => {
		const a = stack('a', 1)
		a.reg.used()
		press(document.body, undoKey)
		expect(a.done).toBe(0)
		press(document.body, redoKey)
		expect(a.done).toBe(1)
		press(document.body, undoKey)
		press(document.body, { key: 'y', code: 'KeyY', metaKey: true })
		expect(a.done).toBe(1)
	})

	it('from a button (the theme switcher) too, and lets the surface take focus', () => {
		const a = stack('a', 1)
		a.reg.used()
		const button = document.body.appendChild(document.createElement('button'))
		press(button, undoKey)
		expect(a.calls).toEqual([{ did: 'undo', options: { focus: true } }])
	})

	it('inside a menu or dialog it undoes but keeps focus there', () => {
		const a = stack('a', 1)
		a.reg.used()
		const menu = document.body.appendChild(document.createElement('div'))
		menu.setAttribute('role', 'menu')
		const item = menu.appendChild(document.createElement('button'))
		press(item, undoKey)
		expect(a.calls[0].options.focus).toBe(false)
	})

	it('skips a surface with nothing to undo for the next most recent', () => {
		const a = stack('a', 1)
		const b = stack('b', 0)
		a.reg.used()
		b.reg.used()
		press(document.body, undoKey)
		expect(a.done).toBe(0)
		// Nothing anywhere: the key is left alone.
		expect(press(document.body, undoKey).defaultPrevented).toBe(false)
	})

	it('never reaches a surface that was never used', () => {
		const a = stack('a', 3)
		expect(press(document.body, undoKey).defaultPrevented).toBe(false)
		expect(a.done).toBe(3)
	})

	it('the surface an undo went to counts as used, so redo goes back to it', () => {
		const a = stack('a', 1)
		const b = stack('b', 1)
		b.reg.used()
		a.reg.used()
		press(document.body, undoKey) // a
		b.reg.used()
		press(document.body, undoKey) // b
		press(document.body, redoKey)
		expect(b.done).toBe(1)
		expect(a.done).toBe(0)
	})
})

describe('focus', () => {
	it('leaves a text field, textarea or contenteditable its own undo', () => {
		const a = stack('a', 3)
		a.reg.used()
		for (const tag of ['input', 'textarea']) {
			const field = document.body.appendChild(document.createElement(tag))
			expect(press(field, undoKey).defaultPrevented).toBe(false)
		}
		const editable = document.body.appendChild(document.createElement('div'))
		editable.setAttribute('contenteditable', 'true')
		const inner = editable.appendChild(document.createElement('p'))
		expect(press(inner, undoKey).defaultPrevented).toBe(false)
		expect(a.done).toBe(3)
	})

	it('a key something already handled is left alone', () => {
		const a = stack('a', 1)
		a.reg.used()
		const el = document.body.appendChild(document.createElement('div'))
		el.addEventListener('keydown', (e) => e.preventDefault())
		press(el, undoKey)
		expect(a.done).toBe(1)
	})

	it('focus inside a surface picks it over the last used one', () => {
		const outer = document.body.appendChild(document.createElement('section'))
		const inner = outer.appendChild(document.createElement('div'))
		const button = inner.appendChild(document.createElement('button'))
		const view = stack('view', 1, () => outer)
		const nested = stack('nested', 1, () => inner)
		const recent = stack('recent', 1)
		recent.reg.used()
		press(button, undoKey)
		expect(nested.done).toBe(0)
		expect(view.done).toBe(1)
		expect(recent.done).toBe(1)
		// Nothing left in it: on to the last used.
		press(button, undoKey)
		expect(recent.done).toBe(0)
	})
})

describe('lifetime', () => {
	it('an unregistered surface is never reached', () => {
		const a = stack('a', 1)
		const b = stack('b', 1)
		a.reg.used()
		b.reg.used()
		b.reg.unregister()
		b.reg.used()
		press(document.body, undoKey)
		expect(b.done).toBe(1)
		expect(a.done).toBe(0)
	})

	it('routes nothing once uninstalled; routeUndo still works for a menu item', () => {
		const a = stack('a', 2)
		a.reg.used()
		expect(undoRouterInstalled()).toBe(true)
		uninstall()
		expect(undoRouterInstalled()).toBe(false)
		press(document.body, undoKey)
		expect(a.done).toBe(2)
		expect(routeUndo('undo', document.body)).toBe(true)
		expect(a.done).toBe(1)
		uninstall = installUndoRouter(window, { mac: true })
	})
})
