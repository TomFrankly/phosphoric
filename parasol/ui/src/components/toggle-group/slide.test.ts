import { describe, expect, it } from 'vitest'
import { slideClip } from './slide'

// The pill's clip mid-slide (QA 2026-11-19: its ends were square and clipped while it moved).
describe('slideClip', () => {
	const u = { w: 200, h: 28 }
	const fixed = [true, false, true, false]

	it('rounds a moving end with the pill radius and keeps room for the shadow', () => {
		const clip = slideClip([0, 100, 0, 20], fixed, u, 6, 16)
		expect(clip).toMatch(/^path\('M 26 -16 /)
		expect(clip).toContain('A 6 6 0 0 1 100 6')
		expect(clip).toContain('A 6 6 0 0 1 20 22')
		expect(clip).toContain('44')
	})

	it('has the same commands at the start and end, so it animates', () => {
		const cmds = (c: string) => c.replace(/-?[\d.]+/g, '#')
		expect(cmds(slideClip([0, 100, 0, 0], fixed, u, 6, 16))).toBe(cmds(slideClip([0, 0, 0, 100], fixed, u, 6, 16)))
	})

	it('runs a fixed end straight out past the pill for its shadow', () => {
		const clip = slideClip([0, 50, 0, 0], [true, false, true, true], u, 6, 16)
		expect(clip).toMatch(/^path\('M -16 -16 /)
	})
})
