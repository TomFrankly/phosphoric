// Spinner timing: nothing before 300ms; once shown, at least 500ms.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BUSY_DELAY_MS, BUSY_MIN_VISIBLE_MS, DelayedBusy } from './delayed-busy.svelte'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('DelayedBusy', () => {
	it('shows nothing for a wait shorter than 300ms', () => {
		const changes: boolean[] = []
		const busy = new DelayedBusy((s) => changes.push(s))
		busy.set(true)
		vi.advanceTimersByTime(BUSY_DELAY_MS - 1)
		busy.set(false)
		vi.advanceTimersByTime(5000)
		expect(changes).toEqual([])
	})

	it('shows after 300ms and holds at least 500ms', () => {
		const changes: boolean[] = []
		const busy = new DelayedBusy((s) => changes.push(s))
		busy.set(true)
		vi.advanceTimersByTime(BUSY_DELAY_MS)
		expect(changes).toEqual([true])
		vi.advanceTimersByTime(100)
		busy.set(false)
		vi.advanceTimersByTime(BUSY_MIN_VISIBLE_MS - 101)
		expect(busy.shown).toBe(true)
		vi.advanceTimersByTime(1)
		expect(changes).toEqual([true, false])
	})

	it('hides at once when it has already shown long enough', () => {
		const busy = new DelayedBusy()
		busy.set(true)
		vi.advanceTimersByTime(2000)
		busy.set(false)
		expect(busy.shown).toBe(false)
	})

	it('a new wait during the hold keeps it shown, with no flicker', () => {
		const changes: boolean[] = []
		const busy = new DelayedBusy((s) => changes.push(s))
		busy.set(true)
		vi.advanceTimersByTime(BUSY_DELAY_MS)
		busy.set(false)
		vi.advanceTimersByTime(100)
		busy.set(true)
		vi.advanceTimersByTime(2000)
		expect(changes).toEqual([true])
	})

	it('settle runs at once when nothing showed, else when the loader goes', () => {
		const quick = new DelayedBusy()
		const a = vi.fn()
		quick.set(true)
		quick.settle(a)
		expect(a).toHaveBeenCalledOnce()

		const slow = new DelayedBusy()
		const b = vi.fn()
		slow.set(true)
		vi.advanceTimersByTime(BUSY_DELAY_MS + 50)
		slow.settle(b)
		expect(b).not.toHaveBeenCalled()
		vi.advanceTimersByTime(BUSY_MIN_VISIBLE_MS)
		expect(b).toHaveBeenCalledOnce()
	})
})
