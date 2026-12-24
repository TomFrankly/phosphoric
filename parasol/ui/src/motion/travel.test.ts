// travelDuration (travel.ts), on the duration ladder (fast 100, base 150, slow 220, page 320): duration follows distance, exits are quicker, reduced motion is 0.
import { describe, expect, it } from 'vitest'
import { EXIT_FACTOR, TRAVEL_MS_PER_PX, bezier, travelDuration } from './travel'

describe('travelDuration', () => {
	it('clamps to slow for short moves and page for long ones', () => {
		expect(travelDuration(0)).toBe(220)
		expect(travelDuration(2000)).toBe(320)
	})
	it('grows with distance in between', () => {
		expect(travelDuration(600)).toBe(280)
	})
	it('runs exits at 70%, rounded', () => {
		expect(travelDuration(600, { out: true })).toBe(196)
		expect(travelDuration(0, { out: true })).toBe(Math.round(220 * EXIT_FACTOR))
	})
	it('honors min and max steps', () => {
		expect(travelDuration(0, { min: 'base', max: 'slow' })).toBe(150)
		expect(travelDuration(2000, { min: 'base', max: 'slow' })).toBe(220)
		expect(travelDuration(100, { min: 'base', max: 'slow' })).toBe(150)
	})
	it('is 0 under reduced motion', () => {
		expect(travelDuration(400, { reduced: true })).toBe(0)
		expect(travelDuration(400, { reduced: true, out: true })).toBe(0)
	})
	it('treats NaN and negative distances as 0', () => {
		expect(travelDuration(NaN)).toBe(220)
		expect(travelDuration(-500)).toBe(220)
		expect(travelDuration(Infinity)).toBe(220)
	})
	it('exports the constants', () => {
		expect(TRAVEL_MS_PER_PX).toBe(0.3)
		expect(EXIT_FACTOR).toBe(0.7)
	})
})

describe('bezier', () => {
	it('hits the ends and matches known points', () => {
		const e = bezier([0.32, 0.72, 0, 1])
		expect(e(0)).toBe(0)
		expect(e(1)).toBe(1)
		expect(bezier([0, 0, 1, 1])(0.3)).toBeCloseTo(0.3, 3)
	})
})
