// clickAway (design rule 89): while it is on an element, the first press outside only closes it
// (onAway) and goes no further (its click is taken too); the next press is ordinary. Presses
// inside, in another floating layer or on data-parasol-click-through are their own. Nested ones stack.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clickAway } from './click-away'

let cleanups: (() => void)[] = []

/** jsdom has no PointerEvent; a MouseEvent named pointerdown carries what clickAway reads (button, target). */
const pointerDown = (init: MouseEventInit = {}) => new MouseEvent('pointerdown', { bubbles: true, cancelable: true, ...init })

function on(el: HTMLElement, onAway: ((e: PointerEvent) => void) | false, options?: { through?: boolean }) {
	const off = clickAway(onAway, options)(el)
	if (typeof off === 'function') cleanups.push(off)
	return off
}

/** A whole press: pointerdown, mousedown, mouseup, click. Says which got through to the target. */
function press(target: Element, button = 0) {
	const reached: string[] = []
	const types = ['pointerdown', 'mousedown', 'mouseup', 'click'] as const
	const listen = (e: Event) => reached.push(e.type)
	for (const t of types) target.addEventListener(t, listen)
	target.dispatchEvent(pointerDown({ button }))
	for (const t of types.slice(1)) target.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, button }))
	for (const t of types) target.removeEventListener(t, listen)
	return reached
}

const add = (html: string) => {
	const host = document.createElement('div')
	host.innerHTML = html
	document.body.append(host)
	return host
}

let editor: HTMLElement
let row: HTMLElement
beforeEach(() => {
	add('<div id="editor"><input id="field" /></div><button id="row">Row</button>')
	editor = document.getElementById('editor')!
	row = document.getElementById('row')!
})
afterEach(() => {
	for (const off of cleanups) off()
	cleanups = []
	// A press after a test that left one taken starts clean.
	document.body.dispatchEvent(pointerDown())
	document.body.innerHTML = ''
})

describe('clickAway', () => {
	it('with through, keeps the edit and lets the press and its click go on to what it landed on', () => {
		const onAway = vi.fn()
		on(editor, onAway, { through: true })
		expect(press(row)).toEqual(['pointerdown', 'mousedown', 'mouseup', 'click'])
		expect(onAway).toHaveBeenCalledOnce()
		// A press inside is still the field's own.
		press(document.getElementById('field')!)
		expect(onAway).toHaveBeenCalledOnce()
	})

	it('with through, a press outside a popover the field sits in goes on to the popover, which takes it', () => {
		const popover = add('<div id="pop"></div>').firstElementChild as HTMLElement
		popover.append(editor)
		const closePopover = vi.fn()
		const keep = vi.fn()
		on(popover, closePopover)
		on(editor, keep, { through: true })
		expect(press(row)).toEqual([])
		expect([keep.mock.calls.length, closePopover.mock.calls.length]).toEqual([1, 1])
		// A press in the popover beside the field keeps the edit and is the popover's own.
		const other = document.createElement('button')
		popover.append(other)
		expect(press(other)).toEqual(['pointerdown', 'mousedown', 'mouseup', 'click'])
		expect(closePopover).toHaveBeenCalledOnce()
	})

	it('takes the first press outside: calls onAway, and the press and its click go no further', () => {
		const onAway = vi.fn()
		on(editor, onAway)
		expect(press(row)).toEqual([])
		expect(onAway).toHaveBeenCalledOnce()
		expect(onAway.mock.calls[0][0].type).toBe('pointerdown')
	})

	it('a press inside is the element’s own', () => {
		const onAway = vi.fn()
		on(editor, onAway)
		expect(press(document.getElementById('field')!)).toEqual(['pointerdown', 'mousedown', 'mouseup', 'click'])
		expect(onAway).not.toHaveBeenCalled()
	})

	it('once it is off, the next press is ordinary', () => {
		const onAway = vi.fn()
		const off = on(editor, onAway)
		press(row)
		;(off as () => void)()
		expect(press(row)).toEqual(['pointerdown', 'mousedown', 'mouseup', 'click'])
		expect(onAway).toHaveBeenCalledOnce()
	})

	it('a right press is taken too; a middle press is not', () => {
		const onAway = vi.fn()
		on(editor, onAway)
		expect(press(row, 1)).toContain('click')
		expect(onAway).not.toHaveBeenCalled()
		press(row, 2)
		expect(onAway).toHaveBeenCalledOnce()
	})

	it('a press in another floating layer or on data-parasol-click-through is that layer’s own', () => {
		const onAway = vi.fn()
		on(editor, onAway)
		add('<div data-bits-floating-content-wrapper><button id="menu-item">Item</button></div><button id="toast" data-parasol-click-through>Undo</button>')
		expect(press(document.getElementById('menu-item')!)).toContain('click')
		expect(press(document.getElementById('toast')!)).toContain('click')
		expect(onAway).not.toHaveBeenCalled()
	})

	it('a layer the element itself sits in does not shield it', () => {
		const layer = add('<div data-bits-floating-content-wrapper><div id="popup">Popup</div><button id="beside">Beside</button></div>')
		const onAway = vi.fn()
		on(layer.querySelector<HTMLElement>('#popup')!, onAway)
		expect(press(layer.querySelector('#beside')!)).toEqual([])
		expect(onAway).toHaveBeenCalledOnce()
	})

	it('stacks: only the newest takes the press, then the one under it', () => {
		const outer = vi.fn()
		const inner = vi.fn()
		on(editor, outer)
		const list = add('<div id="list">List</div>').firstElementChild as HTMLElement
		const offInner = on(list, inner)
		press(row)
		expect(inner).toHaveBeenCalledOnce()
		expect(outer).not.toHaveBeenCalled()
		;(offInner as () => void)()
		press(row)
		expect(outer).toHaveBeenCalledOnce()
	})

	it('skips one that has left the page or is closing', () => {
		const onAway = vi.fn()
		const closing = add('<div data-state="closed"><div id="old">Old</div></div>')
		on(editor, onAway)
		const stale = vi.fn()
		on(closing.querySelector<HTMLElement>('#old')!, stale)
		press(row)
		expect(stale).not.toHaveBeenCalled()
		expect(onAway).toHaveBeenCalledOnce()
	})

	it('does nothing with false', () => {
		expect(on(editor, false)).toBeUndefined()
		expect(press(row)).toEqual(['pointerdown', 'mousedown', 'mouseup', 'click'])
	})
})
