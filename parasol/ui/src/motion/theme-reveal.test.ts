// revealTheme (theme-reveal.ts, flourish 39): a theme change crossfades by default; with circle it
// grows out in a circle from the control that chose it; a crossfade under reduced motion; just the update without view transitions.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { REVEAL_CLASS, revealOrigin, revealRadius, revealTheme } from './theme-reveal'
import { setMotion } from './reduced'

const view = { innerWidth: 1000, innerHeight: 600 }

afterEach(() => {
	setMotion('full')
	delete (document as any).startViewTransition
	delete (HTMLElement.prototype as any).animate
	vi.restoreAllMocks()
	document.body.innerHTML = ''
})

/** A fake view transition that runs the update and settles at once. */
function fakeTransitions() {
	const calls: string[] = []
	;(document as any).startViewTransition = (update: () => void) => {
		calls.push([...document.documentElement.classList].join(' '))
		const done = Promise.resolve(update())
		return { ready: done, finished: done, updateCallbackDone: done }
	}
	const animate = vi.fn()
	;(HTMLElement.prototype as any).animate = animate
	return { calls, animate }
}

describe('revealOrigin and revealRadius', () => {
	it('grows from a click point, an element center, or the window center', () => {
		expect(revealOrigin({ x: 10, y: 20 }, view)).toEqual({ x: 10, y: 20 })
		expect(revealOrigin(new MouseEvent('click', { clientX: 30, clientY: 40 }), view)).toEqual({ x: 30, y: 40 })
		const el = document.createElement('button')
		vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 50, width: 40, height: 20 } as DOMRect)
		expect(revealOrigin(el, view)).toEqual({ x: 120, y: 60 })
		// A key press has no point: the control it was on.
		const key = new KeyboardEvent('keydown')
		Object.defineProperty(key, 'target', { value: el })
		expect(revealOrigin(key, view)).toEqual({ x: 120, y: 60 })
		expect(revealOrigin(null, view)).toEqual({ x: 500, y: 300 })
	})

	it('reaches the farthest corner', () => {
		expect(revealRadius({ x: 0, y: 0 }, view)).toBeCloseTo(Math.hypot(1000, 600))
		expect(revealRadius({ x: 500, y: 300 }, view)).toBeCloseTo(Math.hypot(500, 300))
	})
})

describe('revealTheme', () => {
	it('just runs the update without view transitions (jsdom) or with reduced', async () => {
		const update = vi.fn()
		await revealTheme(update)
		expect(update).toHaveBeenCalledTimes(1)
		const { calls } = fakeTransitions()
		await revealTheme(update, { reduced: true })
		expect(update).toHaveBeenCalledTimes(2)
		expect(calls).toHaveLength(0)
	})

	it('crossfades by default: no circle', async () => {
		const { calls, animate } = fakeTransitions()
		await revealTheme(vi.fn(), { from: { x: 0, y: 0 } })
		await Promise.resolve()
		expect(calls[0]).toContain('parasol-theme-reveal-fade')
		expect(animate).not.toHaveBeenCalled()
	})

	it('with circle, clips the new snapshot to a circle growing from the click', async () => {
		const { calls, animate } = fakeTransitions()
		const update = vi.fn()
		await revealTheme(update, { from: { x: 0, y: 0 }, circle: true })
		await Promise.resolve()
		expect(update).toHaveBeenCalledTimes(1)
		expect(calls[0]).toContain(REVEAL_CLASS)
		const [frames, opts] = animate.mock.calls[0] as [{ clipPath: string[] }, KeyframeAnimationOptions]
		expect(frames.clipPath[0]).toBe('circle(0px at 0px 0px)')
		expect(frames.clipPath[1]).toMatch(/^circle\(\d+px at 0px 0px\)$/)
		expect(opts.pseudoElement).toBe('::view-transition-new(root)')
		expect(opts.duration).toBeGreaterThan(0)
		await Promise.resolve()
		expect(document.documentElement.classList.contains(REVEAL_CLASS)).toBe(false)
	})

	it('crossfades under reduced motion: no circle', async () => {
		setMotion('reduced')
		const { calls, animate } = fakeTransitions()
		await revealTheme(vi.fn(), { from: { x: 0, y: 0 }, circle: true })
		await Promise.resolve()
		expect(calls[0]).toContain('parasol-theme-reveal-fade')
		expect(animate).not.toHaveBeenCalled()
	})
})
