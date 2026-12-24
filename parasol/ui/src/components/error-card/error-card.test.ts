// ErrorCard: says what failed, tries again on its own with a countdown that backs
// off, Retry tries now, Copy details copies the message with an error ID.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { ErrorCard } from './index'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
	cleanup()
	vi.useRealTimers()
})

const seconds = async (n: number) => {
	for (let i = 0; i < n; i++) {
		await vi.advanceTimersByTimeAsync(1000)
		await tick()
	}
}

describe('ErrorCard', () => {
	it('counts down, tries on its own, and backs off after another failure', async () => {
		const retry = vi.fn(async () => {
			throw new Error('Still down')
		})
		const { getByTestId } = render(ErrorCard, { title: 'Couldn’t load your flows', error: new Error('Network error'), retry, delays: [2, 4] })
		expect(getByTestId('error-card').textContent).toContain('Network error')
		expect(getByTestId('error-countdown').textContent).toBe('Trying again in 2s')
		await seconds(2)
		expect(retry).toHaveBeenCalledOnce()
		expect(getByTestId('error-card').textContent).toContain('Still down')
		expect(getByTestId('error-countdown').textContent).toBe('Trying again in 4s')
		await seconds(4)
		expect(retry).toHaveBeenCalledTimes(2)
		// Out of delays: it stops trying on its own and keeps Retry.
		await seconds(10)
		expect(retry).toHaveBeenCalledTimes(2)
		expect(getByTestId('error-retry').textContent?.trim()).toBe('Retry')
	})

	it('Retry tries now, and onrecover says it worked', async () => {
		const retry = vi.fn(async () => {})
		const onrecover = vi.fn()
		const { getByTestId } = render(ErrorCard, { retry, onrecover })
		expect(getByTestId('error-retry').textContent?.trim()).toBe('Retry now')
		await fireEvent.click(getByTestId('error-retry'))
		await tick()
		expect(retry).toHaveBeenCalledOnce()
		expect(onrecover).toHaveBeenCalledOnce()
	})

	it('copies the details with the error ID', async () => {
		const writeText = vi.fn(async (_: string) => {})
		Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
		const { getByTestId } = render(ErrorCard, { title: 'Couldn’t save', error: new Error('Quota exceeded'), id: 'E-TEST01' })
		await fireEvent.click(getByTestId('error-copy'))
		await tick()
		const text = writeText.mock.calls[0][0] as string
		expect(text).toContain('Couldn’t save')
		expect(text).toContain('Error ID: E-TEST01')
		expect(text).toContain('Message: Quota exceeded')
		expect(getByTestId('error-copy').textContent?.trim()).toBe('Copied')
	})

	it('without retry, offers only Copy details', () => {
		const { queryByTestId } = render(ErrorCard, { error: 'Bad file' })
		expect(queryByTestId('error-retry')).toBeNull()
		expect(queryByTestId('error-countdown')).toBeNull()
	})
})
