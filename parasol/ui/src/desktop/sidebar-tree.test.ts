// sidebarTree: where a key moves focus, and where a drag over the rows lands.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sidebarTree, treeDropSpot, treeKeyTarget } from './sidebar-tree'

describe('treeKeyTarget', () => {
	const rows = ['a', 'b', 'c'].map((id) => Object.assign(document.createElement('button'), { id }))
	const to = (from: number, key: string) => treeKeyTarget(rows, rows[from], key)?.id ?? null
	it('walks the rows that show, stopping at the ends', () => {
		expect([to(0, 'ArrowDown'), to(2, 'ArrowDown'), to(1, 'ArrowUp'), to(0, 'ArrowUp')]).toEqual(['b', 'c', 'a', 'a'])
		expect([to(1, 'Home'), to(1, 'End')]).toEqual(['a', 'c'])
	})
	it('leaves other keys to the row', () => {
		expect([to(1, 'ArrowRight'), to(1, 'Enter')]).toEqual([null, null])
		expect(treeKeyTarget(rows, document.createElement('button'), 'ArrowDown')).toBeNull()
	})
})

describe('treeDropSpot', () => {
	const rows = [
		{ id: 'a', top: 0, bottom: 20, open: false },
		{ id: 'b', top: 20, bottom: 40, open: true, first: 'b1' },
		{ id: 'b1', top: 40, bottom: 60, open: false },
	]
	it('drops before on the top quarter, inside in the middle, after on the bottom quarter', () => {
		expect(treeDropSpot(rows, 2)).toEqual({ to: 'a', zone: 'before' })
		expect(treeDropSpot(rows, 10)).toEqual({ to: 'a', zone: 'inside' })
		expect(treeDropSpot(rows, 18)).toEqual({ to: 'a', zone: 'after' })
	})
	it('after an open row lands first among its rows', () => {
		expect(treeDropSpot(rows, 38)).toEqual({ to: 'b1', zone: 'before' })
	})
	it('above or below every row, the nearest one', () => {
		expect(treeDropSpot(rows, -50)).toEqual({ to: 'a', zone: 'before' })
		expect(treeDropSpot(rows, 500)).toEqual({ to: 'b1', zone: 'after' })
		expect(treeDropSpot([], 5)).toBeNull()
	})
})

describe('sidebarTree on a touch screen', () => {
	afterEach(() => {
		vi.useRealTimers()
		document.body.replaceChildren()
	})
	const touch = (type: string, y = 0) => Object.assign(new Event(type, { bubbles: true }), { clientX: 0, clientY: y, button: 0, pointerType: 'touch', pointerId: 1, isPrimary: true }) as PointerEvent
	const tree = (hold?: () => void) => {
		const box = document.body.appendChild(document.createElement('ul'))
		box.innerHTML = '<li><button data-tree-node="a">A</button></li><li><button data-tree-node="b">B</button></li>'
		const drop = vi.fn()
		sidebarTree({ drop, hold })(box)
		return { row: box.querySelector('button')!, drop }
	}
	it('a swipe over a row scrolls: it never lifts the row', () => {
		vi.useFakeTimers()
		const { row } = tree()
		row.dispatchEvent(touch('pointerdown'))
		window.dispatchEvent(touch('pointermove', 40))
		expect(document.querySelector('[data-testid="drag-ghost"]')).toBeNull()
		window.dispatchEvent(touch('pointerup', 40))
	})
	it('a row held still lifts, and runs the app’s hold', () => {
		vi.useFakeTimers()
		const hold = vi.fn()
		const { row } = tree(hold)
		row.dispatchEvent(touch('pointerdown'))
		vi.advanceTimersByTime(1000)
		expect(hold).toHaveBeenCalled()
		window.dispatchEvent(touch('pointermove', 40))
		expect(document.querySelector('[data-testid="drag-ghost"]')).not.toBeNull()
		window.dispatchEvent(touch('pointerup', 40))
	})
})

describe('sidebarTree → and ← on nested rows', () => {
	afterEach(() => document.body.replaceChildren())
	const key = (el: Element, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
	it('→ on an open row steps to its first row, ← on a row inside steps out to its parent', () => {
		const box = document.body.appendChild(document.createElement('ul'))
		box.innerHTML =
			'<li><button data-tree-node="a" aria-expanded="true">A</button><ul><li><button data-tree-node="a1" aria-expanded="false">A1</button></li></ul></li>' +
			'<li><button data-tree-node="b" aria-expanded="false">B</button></li>'
		sidebarTree({ drop: () => {} })(box)
		const [a, a1, b] = ['a', 'a1', 'b'].map((k) => box.querySelector<HTMLElement>(`[data-tree-node="${k}"]`)!)
		a.focus()
		key(a, 'ArrowRight')
		expect(document.activeElement).toBe(a1)
		key(a1, 'ArrowLeft')
		expect(document.activeElement).toBe(a)
		// A closed row at the top level: nowhere to step.
		b.focus()
		key(b, 'ArrowRight')
		key(b, 'ArrowLeft')
		expect(document.activeElement).toBe(b)
	})
})
