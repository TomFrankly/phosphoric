// whenIdle's later parts come before what the kit loads after the first content (ui's
// whenFirstContent, the theme picker): that waits until they're in, or failed, or cancelled.
import { describe, expect, it, vi } from 'vitest'
import { whenFirstContent } from '@parasolui/ui/host'
import { lazy, whenIdle } from './lazy.svelte'

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
function held(name: string) {
	let settle = { resolve: (_: unknown) => {}, reject: (_: unknown) => {} }
	const code = lazy(() => new Promise((resolve, reject) => (settle = { resolve, reject })), name)
	return { code, arrive: () => settle.resolve({}), fail: () => settle.reject(new Error('offline')) }
}

describe('whenIdle', () => {
	it('loads its parts first: what waits for the first content runs once they are in', async () => {
		const menus = held('Menus')
		const pages = held('Pages')
		const after = vi.fn()
		whenIdle(menus.code, pages.code)
		whenFirstContent(after)
		// Past the idle moment (a frame and 200ms here, without requestIdleCallback): both are on their way.
		await pause(400)
		expect(after).not.toHaveBeenCalled()
		menus.arrive()
		await pause(50)
		expect(after).not.toHaveBeenCalled()
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		pages.fail()
		await vi.waitFor(() => expect(after).toHaveBeenCalledTimes(1))
		expect(log).toHaveBeenCalledWith("Pages didn't load", expect.any(Error))
		log.mockRestore()
	})

	it('cancelled, it holds nothing', async () => {
		const menus = held('Menus')
		const after = vi.fn()
		whenIdle(menus.code)()
		whenFirstContent(after)
		await vi.waitFor(() => expect(after).toHaveBeenCalledTimes(1))
	})
})
