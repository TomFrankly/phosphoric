import { describe, expect, it } from 'vitest'
import { dragStep, dragTravel, fineStep, logDrag, logRound, onStep, roundStep, scaleOf } from './scrub'
import { cubicBezier, presetOf } from './components/curve-editor/bezier'

const keys = (k: Partial<{ shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }> = {}) => ({ shiftKey: false, altKey: false, metaKey: false, ctrlKey: false, ...k })

describe('scrub helpers', () => {
	it('counts a quarter of the travel made with Cmd or Ctrl held, so the value never jumps', () => {
		const travel = dragTravel(0, 0)
		expect(travel({ ...keys(), clientX: 40, clientY: 0 }).dx).toBe(40)
		expect(travel({ ...keys({ metaKey: true }), clientX: 80, clientY: 0 }).dx).toBe(50)
		expect(travel({ ...keys(), clientX: 90, clientY: 0 }).dx).toBe(60)
	})

	it('lands on steps without float noise', () => {
		expect(onStep(0.1 + 0.2, 0.1)).toBe(0.3)
		expect(onStep(0.57, 0.01)).toBe(0.57)
		expect(fineStep(5)).toBe(1)
		expect(fineStep(0.1)).toBe(0.1)
	})

	it('picks round steps with Shift and finer ones with Cmd/Ctrl', () => {
		expect(roundStep(100)).toBe(5)
		expect(dragStep(keys(), 5, 1)).toBe(5)
		expect(dragStep(keys({ ctrlKey: true }), 5, 1)).toBe(1)
		expect(dragStep(keys({ shiftKey: true }), 1, 1)).toBe(10)
	})

	it('spreads a log scale evenly by ratio', () => {
		const s = scaleOf(0.01, 10, true)
		expect(s.toShare(0.01)).toBe(0)
		expect(s.toShare(10)).toBe(1)
		expect(s.fromShare(1 / 3)).toBeCloseTo(0.1)
		expect(scaleOf(0, 10, true).toShare(5)).toBe(0.5) // no log below 0: even
		expect(logDrag(1, 300, 0.01, 10).at).toBeCloseTo(1000)
	})

	it('rounds log values to three significant figures', () => {
		expect(logRound(0.012345, 0.0001)).toBe(0.0123)
		expect(logRound(1234.5, 1)).toBe(1230)
		expect(logRound(5.678, 0.5)).toBe(5.5)
	})
})

describe('cubicBezier', () => {
	it('is linear for the linear preset and ends at 0 and 1', () => {
		const lin = cubicBezier([0, 0, 1, 1])
		expect(lin(0.3)).toBeCloseTo(0.3, 4)
		expect(lin(0)).toBe(0)
		expect(lin(1)).toBe(1)
	})
	it('matches known values of CSS ease-out and overshoots for back out', () => {
		expect(cubicBezier([0, 0, 0.58, 1])(0.5)).toBeCloseTo(0.6851, 3)
		const back = cubicBezier(presetOf([0.34, 1.56, 0.64, 1])!.value)
		expect(Math.max(...[0.5, 0.6, 0.7, 0.8].map(back))).toBeGreaterThan(1)
	})
})
