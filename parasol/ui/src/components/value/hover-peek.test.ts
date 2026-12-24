// HoverPeek makes its card's popover the first time the pointer rests on its value, not when the
// value is drawn: a page can draw thousands of refs, and a popover each cost more than the chips.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import { trackPointer } from '../../pointer-intent'
import { made } from './PeekRootCount.test.svelte'
import PeekListFixture from './PeekListFixture.test.svelte'
import { PEEK_DELAY_MS } from './hover-peek.svelte'

vi.mock('../popover', async (orig) => {
	const real = (await orig()) as Record<string, unknown>
	const { default: Root } = await import('./PeekRootCount.test.svelte')
	return { ...real, Root }
})

trackPointer(window)
afterEach(() => {
	cleanup()
	vi.useRealTimers()
	made.count = 0
})

let spot = 5000
const move = (el: Element) => {
	spot += 300
	el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, screenX: spot, screenY: spot, clientX: spot, clientY: spot }))
}
const settle = async () => {
	for (let i = 0; i < 4; i++) await tick()
	flushSync()
}

describe('HoverPeek', () => {
	it('makes no popover for values the pointer never rests on', () => {
		render(PeekListFixture, { count: 200 })
		expect(document.querySelectorAll('.parasol-ref-chip')).toHaveLength(200)
		expect(made.count).toBe(0)
	})

	it('makes one popover when the pointer rests on a value, and shows its card', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
		render(PeekListFixture, { count: 50 })
		const chip = document.querySelectorAll('.parasol-ref-chip')[7]
		move(chip)
		vi.advanceTimersByTime(PEEK_DELAY_MS)
		await settle()
		expect(made.count).toBe(1)
		expect(document.querySelector('[data-testid="peek-card"]')?.textContent).toBe('Card 7')
	})
})
