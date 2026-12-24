// The moments PageEditor saves typing not yet handed back: pagehide, beforeunload, a hidden tab.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { onPageLeave } from './page-leave'

afterEach(() => vi.restoreAllMocks())

describe('onPageLeave', () => {
	it('runs on pagehide, beforeunload and the tab hidden, not on the tab shown; stops when let go', () => {
		const leave = vi.fn()
		const stop = onPageLeave(leave)
		window.dispatchEvent(new Event('pagehide'))
		window.dispatchEvent(new Event('beforeunload'))
		const state = vi.spyOn(document, 'visibilityState', 'get')
		state.mockReturnValue('visible')
		document.dispatchEvent(new Event('visibilitychange'))
		expect(leave).toHaveBeenCalledTimes(2)
		state.mockReturnValue('hidden')
		document.dispatchEvent(new Event('visibilitychange'))
		expect(leave).toHaveBeenCalledTimes(3)
		stop()
		window.dispatchEvent(new Event('pagehide'))
		document.dispatchEvent(new Event('visibilitychange'))
		expect(leave).toHaveBeenCalledTimes(3)
	})

	it("says which: 'closing' for pagehide and beforeunload, 'hidden' for a hidden tab", () => {
		const leave = vi.fn()
		const stop = onPageLeave(leave)
		window.dispatchEvent(new Event('pagehide'))
		window.dispatchEvent(new Event('beforeunload'))
		vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
		document.dispatchEvent(new Event('visibilitychange'))
		expect(leave.mock.calls).toEqual([['closing'], ['closing'], ['hidden']])
		stop()
	})

	it('first: hears it before a listener added earlier, so typing is handed back before what saves it looks', () => {
		const heard: string[] = []
		const stops = [onPageLeave(() => heard.push('saves')), onPageLeave(() => heard.push('hands back'), window, true)]
		window.dispatchEvent(new Event('pagehide'))
		vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
		document.dispatchEvent(new Event('visibilitychange'))
		expect(heard).toEqual(['hands back', 'saves', 'hands back', 'saves'])
		for (const stop of stops) stop()
	})
})
