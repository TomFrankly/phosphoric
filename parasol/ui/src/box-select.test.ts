// boxSelect (@parasolui/ui/list): a drag from empty space selects the items the box touches, live;
// ⇧ adds to the selection; a click without a drag clears it; presses on items and controls are left
// alone; an undrawn item between two taken ones is taken too.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { boxSelect, type BoxSelectOptions } from './box-select'

// jsdom has no PointerEvent: a MouseEvent with a pointer type stands in.
class FakePointer extends MouseEvent {
	pointerType: string
	constructor(type: string, init: PointerEventInit = {}) {
		super(type, init)
		this.pointerType = init.pointerType ?? 'mouse'
	}
}
const PE = (globalThis.PointerEvent ?? FakePointer) as typeof PointerEvent

/** A list of 40-px rows at x 0–200, `drawn` of them in the page. */
function setup(ids: string[], drawn: string[], selected: string[] = [], more: Partial<BoxSelectOptions> = {}) {
	const root = document.createElement('div')
	document.body.append(root)
	const top: Record<string, number> = {}
	ids.forEach((id, i) => (top[id] = i * 40))
	for (const id of drawn) {
		const el = document.createElement('div')
		el.dataset.itemId = id
		el.getBoundingClientRect = () => ({ left: 0, right: 200, top: top[id], bottom: top[id] + 40, width: 200, height: 40, x: 0, y: top[id], toJSON() {} }) as DOMRect
		root.append(el)
	}
	const pad = document.createElement('div')
	root.append(pad)
	let sel = [...selected]
	const select = vi.fn((next: string[]) => (sel = next))
	const clear = vi.fn(() => (sel = []))
	const stop = boxSelect({ items: () => ids, selected: () => sel, select, clear, ...more })(root)
	return { root, pad, select, clear, sel: () => sel, stop }
}
const press = (el: HTMLElement, x: number, y: number, init: PointerEventInit = {}) => el.dispatchEvent(new PE('pointerdown', { bubbles: true, button: 0, clientX: x, clientY: y, pointerType: 'mouse', ...init }))
const moveTo = (x: number, y: number) => dispatchEvent(new PE('pointermove', { clientX: x, clientY: y }))
const release = () => dispatchEvent(new PE('pointerup'))

afterEach(() => (document.body.innerHTML = ''))

describe('boxSelect', () => {
	it('selects the items the box touches as it grows', () => {
		const t = setup(['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd'])
		press(t.pad, 210, 5)
		moveTo(150, 50)
		expect(t.sel()).toEqual(['a', 'b'])
		moveTo(150, 130)
		expect(t.sel()).toEqual(['a', 'b', 'c', 'd'])
		expect(document.querySelector('[data-testid=marquee]')).not.toBeNull()
		release()
		expect(document.querySelector('[data-testid=marquee]')).toBeNull()
	})

	it('adds to the selection with ⇧, and clears it on a click without a drag', () => {
		const t = setup(['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd'], ['d'])
		press(t.pad, 210, 5, { shiftKey: true })
		moveTo(150, 10)
		expect(t.sel()).toEqual(['a', 'd'])
		release()
		press(t.pad, 210, 5)
		release()
		expect(t.clear).toHaveBeenCalledOnce()
		expect(t.sel()).toEqual([])
	})

	it('leaves presses on items and controls alone', () => {
		const t = setup(['a', 'b'], ['a', 'b'])
		const button = document.createElement('button')
		t.root.append(button)
		press(t.root.querySelector<HTMLElement>('[data-item-id=a]')!, 10, 10)
		press(button, 10, 10)
		moveTo(150, 70)
		release()
		expect(t.select).not.toHaveBeenCalled()
		expect(t.clear).not.toHaveBeenCalled()
	})

	it('takes the undrawn items between two taken ones', () => {
		// b and c aren't drawn (a long list draws only what's near the screen).
		const t = setup(['a', 'b', 'c', 'd'], ['a', 'd'])
		press(t.pad, 210, 5)
		moveTo(150, 130)
		expect(t.sel()).toEqual(['a', 'b', 'c', 'd'])
		release()
	})

	it('starts a box on an item with fromItems, but never on a control in it', () => {
		const t = setup(['a', 'b', 'c'], ['a', 'b', 'c'], [], { fromItems: true })
		const field = document.createElement('textarea')
		t.root.querySelector('[data-item-id=a]')!.append(field)
		press(field, 10, 10)
		moveTo(150, 90)
		release()
		expect(t.select).not.toHaveBeenCalled()
		press(t.root.querySelector<HTMLElement>('[data-item-id=a]')!, 10, 10)
		moveTo(150, 90)
		expect(t.sel()).toEqual(['a', 'b', 'c'])
		release()
	})
})
