// ChatComposer's set heights: clamped between the text's own height and the pane's.
import { describe, expect, it } from 'vitest'
import { clampHeight, composerHeight, hostRoom, keyHeight } from './composer-height'

const h = { natural: 30, full: 500 }

describe('composer height', () => {
	it('is natural by default, full when expanded, else the chosen height clamped', () => {
		expect(composerHeight(h, { expanded: false, chosen: null })).toBe(30)
		expect(composerHeight(h, { expanded: true, chosen: 200 })).toBe(500)
		expect(composerHeight(h, { expanded: false, chosen: 200 })).toBe(200)
		expect(composerHeight(h, { expanded: false, chosen: 900 })).toBe(500)
		expect(clampHeight(5, h)).toBe(30)
	})

	it('never goes under the text, even in a pane shorter than it', () => {
		expect(composerHeight({ natural: 120, full: 80 }, { expanded: true, chosen: null })).toBe(120)
	})

	it('steps with the arrows (↑ taller), Home to the default and End to full', () => {
		expect(keyHeight('ArrowUp', false, 100, h)).toBe(116)
		expect(keyHeight('ArrowDown', true, 100, h)).toBe(52)
		expect(keyHeight('ArrowDown', true, 50, h)).toBe(30)
		expect(keyHeight('Home', false, 100, h)).toBe(30)
		expect(keyHeight('End', false, 100, h)).toBe(500)
		expect(keyHeight('ArrowLeft', false, 100, h)).toBeNull()
	})

	it('leaves the room under the composer above it too', () => {
		expect(hostRoom({ top: 0, bottom: 600 }, { bottom: 588 })).toBe(576)
		expect(hostRoom({ top: 100, bottom: 300 }, { bottom: 300 })).toBe(200)
	})
})
