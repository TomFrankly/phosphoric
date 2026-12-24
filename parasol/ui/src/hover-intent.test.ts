// Hover intent and prefetchIntent (flourish 134): act once the pointer rests, on press or on
// a keyboard focus, never on a pointer passing over or a row moving under a still pointer.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { hoverIntent, PREFETCH_DELAY_MS, prefetchIntent } from './hover-intent'
import { trackPointer } from './pointer-intent'
import SidebarItem from './desktop/SidebarItem.svelte'

trackPointer(window)

let spot = 5000
function move(target: Element, still = false) {
	if (!still) spot += 300
	const init = { bubbles: true, cancelable: true, screenX: spot, screenY: spot, clientX: spot, clientY: spot }
	target.dispatchEvent(new MouseEvent('pointermove', init))
}
const leave = (target: Element) => target.dispatchEvent(new MouseEvent('pointerleave'))

function el(tag = 'a') {
	const node = document.createElement(tag)
	if (tag === 'a') node.setAttribute('href', '/next')
	document.body.append(node)
	return node
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
	vi.useRealTimers()
	cleanup()
	document.body.innerHTML = ''
})

describe('hoverIntent', () => {
	it('waits for the pointer to rest, and a pass across does nothing', () => {
		const node = el('div')
		const onenter = vi.fn()
		const onleave = vi.fn()
		hoverIntent({ delay: 300, onenter, onleave })(node)
		move(node)
		vi.advanceTimersByTime(200)
		leave(node)
		vi.advanceTimersByTime(500)
		expect(onenter).not.toHaveBeenCalled()
		expect(onleave).not.toHaveBeenCalled()
		move(node)
		vi.advanceTimersByTime(300)
		expect(onenter).toHaveBeenCalledOnce()
		leave(node)
		expect(onleave).toHaveBeenCalledOnce()
	})

	it('ignores a move that didn’t move (a list scrolling under a still pointer)', () => {
		const node = el('div')
		const onenter = vi.fn()
		move(document.body)
		hoverIntent({ delay: 100, onenter })(node)
		move(node, true)
		vi.advanceTimersByTime(200)
		expect(onenter).not.toHaveBeenCalled()
	})
})

describe('prefetchIntent', () => {
	it('loads after a short rest, once per visit', () => {
		const node = el()
		const load = vi.fn()
		prefetchIntent(load)(node)
		move(node)
		vi.advanceTimersByTime(PREFETCH_DELAY_MS)
		move(node)
		vi.advanceTimersByTime(PREFETCH_DELAY_MS)
		expect(load).toHaveBeenCalledOnce()
		leave(node)
		move(node)
		vi.advanceTimersByTime(PREFETCH_DELAY_MS)
		expect(load).toHaveBeenCalledTimes(2)
	})

	it('loads at once on press', () => {
		const node = el()
		const load = vi.fn()
		prefetchIntent(load)(node)
		node.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
		expect(load).toHaveBeenCalledOnce()
	})

	it('a SidebarItem’s prefetch runs when the pointer rests on it', () => {
		const prefetch = vi.fn()
		const { container } = render(SidebarItem, { label: 'Inbox', href: '#/inbox', prefetch })
		const row = container.querySelector('.parasol-sidebar-item')!
		move(row)
		vi.advanceTimersByTime(PREFETCH_DELAY_MS)
		expect(prefetch).toHaveBeenCalledOnce()
	})
})
