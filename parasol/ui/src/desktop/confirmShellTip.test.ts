/** confirmShellTip: a copy's "Copied" shows on what was copied at once, then goes. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { confirmShellTip, shellTooltipState } from './shellTooltip.svelte'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
	shellTooltipState.current = null
	vi.useRealTimers()
})

it('shows the text on the element at once and takes it away after its time', () => {
	const code = document.createElement('code')
	document.body.append(code)
	confirmShellTip(code, 'Copied', 1200)
	expect(shellTooltipState.current).toEqual({ tip: { text: 'Copied' }, anchor: code })
	vi.advanceTimersByTime(1199)
	expect(shellTooltipState.current?.anchor).toBe(code)
	vi.advanceTimersByTime(1)
	expect(shellTooltipState.current).toBeNull()
	code.remove()
})

it('leaves a tip that has taken over since alone', () => {
	const a = document.createElement('code')
	const b = document.createElement('button')
	confirmShellTip(a, 'Copied')
	shellTooltipState.current = { tip: { text: 'Other' }, anchor: b }
	vi.advanceTimersByTime(1500)
	expect(shellTooltipState.current?.anchor).toBe(b)
})
