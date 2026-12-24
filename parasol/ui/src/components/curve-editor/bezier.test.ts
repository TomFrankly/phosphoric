import { describe, expect, it } from 'vitest'
import { curveView } from './bezier'

describe('curveView', () => {
	it('shows the 0–1 square with half a square of headroom above and below', () => {
		expect(curveView([0.25, 0.1, 0.25, 1])).toEqual({ lo: -0.5, hi: 1.5 })
	})
	it('keeps that view for a handle inside the headroom (a back ease)', () => {
		expect(curveView([0.34, 1.5, 0.64, 1])).toEqual({ lo: -0.5, hi: 1.5 })
		expect(curveView([0.36, 0, 0.66, -0.5])).toEqual({ lo: -0.5, hi: 1.5 })
	})
	it('grows only past the headroom, with a little room round the handle', () => {
		const v = curveView([0.68, -0.8, 0.32, 1.9])
		expect(v.lo).toBeCloseTo(-0.9)
		expect(v.hi).toBeCloseTo(2)
	})
	it('takes another headroom', () => {
		expect(curveView([0, 0, 1, 1], 0.25)).toEqual({ lo: -0.25, hi: 1.25 })
	})
})
