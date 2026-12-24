// What waits for the app's first content runs once nothing holds it (after a frame and an idle
// moment), each task once; a hold that's never let go stops holding after HOLD_MAX_MS.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HOLD_MAX_MS, holdFirstContent, whenFirstContent } from './first-content'

const settle = () => vi.advanceTimersByTimeAsync(100)

describe('whenFirstContent', () => {
	afterEach(() => vi.useRealTimers())

	it('runs once nothing holds the first content, each task once', async () => {
		vi.useFakeTimers()
		const first = holdFirstContent()
		const second = holdFirstContent()
		const task = vi.fn()
		whenFirstContent(task)
		await settle()
		first()
		first()
		await settle()
		expect(task).not.toHaveBeenCalled()
		second()
		await settle()
		expect(task).toHaveBeenCalledTimes(1)
		await settle()
		expect(task).toHaveBeenCalledTimes(1)
	})

	it('waits again for a hold that starts before its idle moment', async () => {
		vi.useFakeTimers()
		const task = vi.fn()
		whenFirstContent(task)
		const release = holdFirstContent()
		await settle()
		expect(task).not.toHaveBeenCalled()
		release()
		await settle()
		expect(task).toHaveBeenCalledTimes(1)
	})

	it('is cancelled by what it returns', async () => {
		vi.useFakeTimers()
		const task = vi.fn()
		whenFirstContent(task)()
		await settle()
		expect(task).not.toHaveBeenCalled()
	})

	it('keeps the same task registered twice apart: cancelling one leaves the other', async () => {
		vi.useFakeTimers()
		const task = vi.fn()
		const cancelFirst = whenFirstContent(task)
		whenFirstContent(task)
		cancelFirst()
		await settle()
		expect(task).toHaveBeenCalledTimes(1)
	})

	it('stops waiting for a hold after HOLD_MAX_MS', async () => {
		vi.useFakeTimers()
		holdFirstContent()
		const task = vi.fn()
		whenFirstContent(task)
		await vi.advanceTimersByTimeAsync(HOLD_MAX_MS - 100)
		expect(task).not.toHaveBeenCalled()
		await vi.advanceTimersByTimeAsync(200)
		expect(task).toHaveBeenCalledTimes(1)
	})
})
