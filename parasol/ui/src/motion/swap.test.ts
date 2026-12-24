// swapLayout (swap.ts): a layout swap runs as a view transition, or just runs.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SWAP_CLASS, swapLayout } from './swap'
import { travelDuration } from './travel'

const doc = document as unknown as { startViewTransition?: unknown }

function fakeViewTransitions() {
	let finish!: () => void
	const finished = new Promise<void>((r) => (finish = r))
	const seen: { classDuringUpdate?: boolean } = {}
	doc.startViewTransition = vi.fn((update: () => Promise<void>) => {
		const updateCallbackDone = (async () => {
			seen.classDuringUpdate = document.documentElement.classList.contains(SWAP_CLASS)
			await update()
		})()
		return { finished, updateCallbackDone, ready: Promise.resolve(), skipTransition() {} }
	})
	return { finish, finished, seen }
}

afterEach(() => {
	delete doc.startViewTransition
	document.documentElement.className = ''
	document.documentElement.removeAttribute('style')
	vi.restoreAllMocks()
})

describe('swapLayout', () => {
	it('just runs the update without view transitions (jsdom) or when reduced', async () => {
		const update = vi.fn()
		await swapLayout(update)
		expect(update).toHaveBeenCalledTimes(1)
		const vt = fakeViewTransitions()
		await swapLayout(update, { reduced: true })
		expect(update).toHaveBeenCalledTimes(2)
		expect(doc.startViewTransition).not.toHaveBeenCalled()
		vt.finish()
	})

	it('names parts only during the swap and times it by the distance moved', async () => {
		vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: false }) as MediaQueryList)
		const vt = fakeViewTransitions()
		let width = 700
		await swapLayout(() => void (width = 400), { distance: () => width })
		expect(vt.seen.classDuringUpdate).toBe(true)
		expect(document.documentElement.style.getPropertyValue('--parasol-swap-ms')).toBe(`${travelDuration(300)}ms`)
		vt.finish()
		await vt.finished
		await Promise.resolve()
		expect(document.documentElement.classList.contains(SWAP_CLASS)).toBe(false)
		expect(document.documentElement.style.getPropertyValue('--parasol-swap-ms')).toBe('')
	})

	it('crossfades with no traveling parts under reduced motion', async () => {
		vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: true }) as MediaQueryList)
		const vt = fakeViewTransitions()
		await swapLayout(() => {})
		expect(vt.seen.classDuringUpdate).toBe(false)
		expect(document.documentElement.classList.contains('parasol-layout-swap-fade')).toBe(true)
		vt.finish()
	})

	it('calls onfinish once the motion ends, or at once when there is none', async () => {
		const onfinish = vi.fn()
		await swapLayout(() => {}, { onfinish })
		expect(onfinish).toHaveBeenCalledTimes(1)
		vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: false }) as MediaQueryList)
		const vt = fakeViewTransitions()
		await swapLayout(() => {}, { onfinish })
		expect(onfinish).toHaveBeenCalledTimes(1)
		vt.finish()
		await vt.finished
		await Promise.resolve()
		expect(onfinish).toHaveBeenCalledTimes(2)
	})
})
