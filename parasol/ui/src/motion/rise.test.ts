// sheetRise (rise.ts): the sheet that covers the card rises 40% of its height with a fade.
import { describe, expect, it } from 'vitest'
import { RISE_FROM, riseDuration, sheetRise } from './rise'
import { EXIT_FACTOR, bezier } from './travel'

const node = {} as Element

describe('riseDuration', () => {
	it('is the page step in, 70% of it out, 0 reduced', () => {
		expect(riseDuration()).toBe(320)
		expect(riseDuration({ out: true })).toBe(Math.round(320 * EXIT_FACTOR))
		expect(riseDuration({ reduced: true })).toBe(0)
		expect(riseDuration({ out: true, reduced: true })).toBe(0)
	})
})

describe('sheetRise', () => {
	it('starts 40% of its own height down and transparent, ends in place', () => {
		expect(RISE_FROM).toBe(0.4)
		const { css } = sheetRise(node)
		expect(css(0)).toBe('transform: translateY(40%); opacity: 0')
		expect(css(1)).toBe('transform: translateY(0%); opacity: 1')
		expect(css(0.5)).toBe('transform: translateY(20%); opacity: 0.5')
	})
	it('arrives on the sheet ease and leaves on exit', () => {
		const inn = sheetRise(node)
		const out = sheetRise(node, { out: true })
		expect(inn.easing(0.5)).toBeCloseTo(bezier([0.32, 0.72, 0, 1])(0.5), 5)
		expect(out.easing(0.5)).toBeCloseTo(bezier([0.4, 0, 1, 1])(0.5), 5)
		expect(inn.duration).toBe(320)
		expect(out.duration).toBe(224)
	})
	it('is instant when animations are off', () => {
		expect(sheetRise(node, { disabled: true }).duration).toBe(0)
		expect(sheetRise(node, { out: true, disabled: true }).duration).toBe(0)
	})
})
