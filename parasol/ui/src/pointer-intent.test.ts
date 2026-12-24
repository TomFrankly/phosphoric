// Pointer intent (design rule 21): a list only takes its active row from a pointer that moved.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isRealPointerMove, POINTER_IDLE_ATTR, POINTER_IDLE_SCROLL, trackPointer, watchPointerIntent } from './pointer-intent'

trackPointer(window)

let x = 1000
let y = 1000

/** A fresh spot far from the last one, so tests don't share a baseline. */
function freshSpot() {
	x += 500
	y += 500
	return { x, y }
}

function move(target: Element, at: { x: number; y: number }) {
	// pointermove then mousemove, as a browser fires for one move.
	const init = { bubbles: true, cancelable: true, screenX: at.x, screenY: at.y, clientX: at.x, clientY: at.y }
	const pointer = new MouseEvent('pointermove', init)
	const mouse = new MouseEvent('mousemove', init)
	target.dispatchEvent(pointer)
	target.dispatchEvent(mouse)
	return { pointer, mouse }
}

function list(count = 3) {
	const el = document.createElement('div')
	el.setAttribute('role', 'listbox')
	for (let i = 0; i < count; i++) {
		const row = document.createElement('div')
		row.setAttribute('role', 'option')
		row.dataset.index = String(i)
		row.textContent = `Row ${i}`
		el.append(row)
	}
	document.body.append(el)
	return { el, rows: [...el.children] as HTMLElement[] }
}

afterEach(() => {
	document.body.innerHTML = ''
})

describe('isRealPointerMove', () => {
	it('a changed position is real, the same spot is not', () => {
		const target = document.createElement('div')
		document.body.append(target)
		const spot = freshSpot()
		move(target, spot)
		const same = move(target, spot)
		const moved = move(target, { x: spot.x + 3, y: spot.y })
		expect(isRealPointerMove(same.pointer)).toBe(false)
		expect(isRealPointerMove(same.mouse)).toBe(false)
		expect(isRealPointerMove(moved.pointer)).toBe(true)
		expect(isRealPointerMove(moved.mouse)).toBe(true)
	})

	it('a move with no earlier position (the pointer just came in) counts as real', () => {
		const target = document.createElement('div')
		document.body.append(target)
		document.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: null }))
		const came = move(target, freshSpot())
		expect(isRealPointerMove(came.pointer)).toBe(true)
	})
})

describe('watchPointerIntent', () => {
	it('ignores a move with no earlier position (a still pointer the list appeared under), however late it comes', () => {
		document.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: null }))
		const { el, rows } = list()
		const onhover = vi.fn()
		const handle = watchPointerIntent(el, { onhover })
		const later = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 10_000)
		const spot = freshSpot()
		move(rows[1], spot)
		later.mockRestore()
		expect(handle.idle).toBe(true)
		expect(onhover).not.toHaveBeenCalled()
		// The pointer then moves: now it has the list.
		move(rows[1], { x: spot.x + 2, y: spot.y })
		expect(handle.idle).toBe(false)
		expect(onhover.mock.calls[0][0]).toBe(rows[1])
		handle.destroy()
	})
})

describe('isRealPointerMove (screen coordinates)', () => {
	it('uses screen coordinates: content moving under a still pointer is not a move', () => {
		const target = document.createElement('div')
		document.body.append(target)
		const spot = freshSpot()
		move(target, spot)
		const scrolled = new MouseEvent('pointermove', {
			bubbles: true,
			screenX: spot.x,
			screenY: spot.y,
			clientX: spot.x - 40,
			clientY: spot.y - 40,
		})
		target.dispatchEvent(scrolled)
		expect(isRealPointerMove(scrolled)).toBe(false)
	})
})

describe('watchPointerIntent', () => {
	it('opens idle and swallows moves that did not move', () => {
		const { el, rows } = list()
		const rowMove = vi.fn()
		rows[2].addEventListener('pointermove', rowMove)
		rows[2].addEventListener('mousemove', rowMove)
		const onhover = vi.fn()
		const spot = freshSpot()
		move(document.body, spot) // where the pointer was parked before the list opened
		const handle = watchPointerIntent(el, { onhover })
		expect(el.hasAttribute(POINTER_IDLE_ATTR)).toBe(true)

		// The list opened under the still pointer: the browser re-fires a move at the same spot.
		move(rows[2], spot)
		expect(rowMove).not.toHaveBeenCalled()
		expect(onhover).not.toHaveBeenCalled()
		expect(handle.idle).toBe(true)

		// A real move hands control to the pointer.
		move(rows[2], { x: spot.x + 4, y: spot.y })
		expect(handle.idle).toBe(false)
		expect(el.hasAttribute(POINTER_IDLE_ATTR)).toBe(false)
		expect(onhover).toHaveBeenCalledTimes(1)
		expect(onhover.mock.calls[0][0]).toBe(rows[2])
		expect(rowMove).toHaveBeenCalledTimes(2)
		handle.destroy()
	})

	it('reports each row once, and again after a key hands control back', () => {
		const { el, rows } = list()
		const onhover = vi.fn()
		const onidle = vi.fn()
		const spot = freshSpot()
		move(document.body, spot)
		const handle = watchPointerIntent(el, { onhover, onidle })
		move(rows[1], { x: spot.x + 1, y: spot.y })
		move(rows[1], { x: spot.x + 2, y: spot.y })
		expect(onhover).toHaveBeenCalledTimes(1)
		expect(onidle).toHaveBeenLastCalledWith(false)

		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }))
		expect(handle.idle).toBe(false)
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
		expect(handle.idle).toBe(true)
		expect(el.hasAttribute(POINTER_IDLE_ATTR)).toBe(true)
		expect(onidle).toHaveBeenLastCalledWith(true)

		move(rows[1], { x: spot.x + 3, y: spot.y })
		expect(onhover).toHaveBeenCalledTimes(2)
		expect(onhover.mock.calls[1][0]).toBe(rows[1])
		handle.destroy()
	})

	it('goes idle when the list scrolls, and on setIdle', () => {
		const { el, rows } = list()
		const spot = freshSpot()
		move(document.body, spot)
		const handle = watchPointerIntent(el)
		move(rows[0], { x: spot.x + 1, y: spot.y })
		expect(handle.idle).toBe(false)
		el.dispatchEvent(new Event('scroll'))
		expect(handle.idle).toBe(true)
		// The wheel, not a key: hover is off but the active row gets no ring.
		expect(el.getAttribute(POINTER_IDLE_ATTR)).toBe(POINTER_IDLE_SCROLL)
		move(rows[0], { x: spot.x + 2, y: spot.y })
		expect(handle.idle).toBe(false)
		handle.setIdle()
		expect(handle.idle).toBe(true)
		expect(el.getAttribute(POINTER_IDLE_ATTR)).toBe('')
		// A key, then the list scrolls to reveal its row: still the keyboard's.
		el.dispatchEvent(new Event('scroll'))
		expect(el.getAttribute(POINTER_IDLE_ATTR)).toBe('')
		handle.destroy()
		expect(el.hasAttribute(POINTER_IDLE_ATTR)).toBe(false)
	})

	it('a click without a move still lands, and gives the pointer control', () => {
		const { el, rows } = list()
		const click = vi.fn()
		rows[0].addEventListener('click', click)
		const handle = watchPointerIntent(el)
		rows[0].dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
		rows[0].click()
		expect(click).toHaveBeenCalledTimes(1)
		expect(handle.idle).toBe(false)
		handle.destroy()
	})
})
