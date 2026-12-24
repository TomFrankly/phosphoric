import { describe, expect, it } from 'vitest'
import { openOffset, pageRows, revealOffset, revealSpan, windowOf, windowOfTops, WINDOW_FROM } from './virtual'

describe('windowOf', () => {
	it('renders every row of a short list', () => {
		expect(windowOf(500, 400, 50, WINDOW_FROM)).toEqual({ start: 0, end: WINDOW_FROM })
	})
	it('renders the rows in view plus the overscan', () => {
		// 1000 / 50 = row 20 at the top, 400 / 50 + 1 = 9 rows in view.
		expect(windowOf(1000, 400, 50, 1500, 8)).toEqual({ start: 12, end: 37 })
	})
	it('before the row height is measured, renders a first screenful, never the whole list', () => {
		expect(windowOf(0, 0, 0, 500_000)).toEqual({ start: 0, end: WINDOW_FROM })
		expect(windowOf(0, 400, 0, 500_000)).toEqual({ start: 0, end: WINDOW_FROM })
	})
	it('stops at the ends', () => {
		expect(windowOf(0, 400, 50, 1500, 8)).toEqual({ start: 0, end: 17 })
		expect(windowOf(1500 * 50, 400, 50, 1500, 8).end).toBe(1500)
	})
})

describe('revealOffset', () => {
	const list = { viewport: 400, rowHeight: 50, count: 1500 }
	it('leaves a row that shows with its neighbors where it is', () => {
		expect(revealOffset(4, { ...list, scrollTop: 0 })).toBeNull()
	})
	it('scrolls down so the next row peeks', () => {
		// Row 7 ends at 400, exactly the bottom edge: the row after it must peek.
		const top = revealOffset(7, { ...list, scrollTop: 0 })!
		expect(top).toBeGreaterThan(0)
		expect(top + 400).toBeGreaterThanOrEqual(8 * 50 + 25)
	})
	it('scrolls up so the previous row peeks', () => {
		const top = revealOffset(10, { ...list, scrollTop: 520 })!
		expect(top).toBeLessThanOrEqual(10 * 50 - 25)
	})
	it('puts the first row at the very top and the last at the very end', () => {
		expect(revealOffset(0, { ...list, scrollTop: 300 })).toBe(0)
		expect(revealOffset(1499, { ...list, scrollTop: 0 })).toBe(1500 * 50 - 400)
	})
	it('counts the padding before the first row and after the last', () => {
		const edge = 3
		expect(revealOffset(1499, { ...list, scrollTop: 0, edge })).toBe(1500 * 50 + 2 * edge - 400)
		expect(revealOffset(0, { ...list, scrollTop: 300, edge })).toBe(0)
		// Row 7 starts 3px lower: its next row must still peek.
		const top = revealOffset(7, { ...list, scrollTop: 0, edge })!
		expect(top + 400).toBeGreaterThanOrEqual(edge + 8 * 50 + 25)
	})
	it('jumps far away rows into view', () => {
		const top = revealOffset(900, { ...list, scrollTop: 0 })!
		expect(top).toBeLessThanOrEqual(900 * 50)
		expect(top + 400).toBeGreaterThanOrEqual(901 * 50)
	})
})

it('pages by a viewport less one row', () => {
	expect(pageRows(400, 50)).toBe(7)
})

describe('windowOfTops', () => {
	// Every tenth row a 20px header, the rest 30px rows.
	const tops = [0]
	for (let i = 0; i < 1000; i++) tops.push(tops[i] + (i % 10 ? 30 : 20))
	it('renders every row of a short list', () => {
		expect(windowOfTops(500, 300, tops.slice(0, WINDOW_FROM + 1))).toEqual({ start: 0, end: WINDOW_FROM })
	})
	it('renders the rows in view plus overscan', () => {
		const w = windowOfTops(tops[400], 300, tops, 2)
		expect(w.start).toBe(398)
		// 300px from row 400's top reaches into row 410 (rows 400..409 are 20 + 9 × 30 = 290px).
		expect(w.end).toBe(410 + 1 + 2)
	})
	it('clamps at both ends', () => {
		expect(windowOfTops(0, 300, tops).start).toBe(0)
		expect(windowOfTops(tops[1000], 300, tops).end).toBe(1000)
	})
})

describe('revealSpan', () => {
	const view = { viewport: 300, fade: 20 }
	// Rows 30px tall; a 24px heading sits between the row at 270 and the one at 324.
	const lead = 20 + 30
	it('moving down, keeps the row before a heading and the row after it the same lead from the bottom', () => {
		const before = revealSpan({ top: 270, bottom: 300, scrollTop: 0, ...view })!
		expect(300 + lead - before).toBe(300)
		const after = revealSpan({ top: 324, bottom: 354, scrollTop: before, ...view })!
		expect(354 + lead - after).toBe(300)
	})
	it('moving up, keeps the row after a heading and the row before it the same lead from the top', () => {
		const after = revealSpan({ top: 324, bottom: 354, scrollTop: 400, ...view })!
		expect(324 - after).toBe(lead)
		const before = revealSpan({ top: 270, bottom: 300, scrollTop: after, ...view })!
		expect(270 - before).toBe(lead)
	})
	it('stops at the ends of the list, where the row goes on toward the edge', () => {
		expect(revealSpan({ top: 900, bottom: 930, scrollTop: 600, max: 640, ...view })).toBe(640)
		expect(revealSpan({ top: 30, bottom: 60, scrollTop: 40, ...view })).toBe(0)
	})
	it('a short list centers the row: no more lead than fits on both sides', () => {
		expect(revealSpan({ top: 100, bottom: 160, scrollTop: 0, viewport: 120, fade: 32 })).toBe(70)
	})
	it('leaves a row that shows with its lead', () => {
		expect(revealSpan({ top: 100, bottom: 130, scrollTop: 0, ...view })).toBeNull()
	})
})

describe('openOffset', () => {
	// Rows 40 tall from 4, a heading of 24 after row 2: tops 4, 44, 84, 108, 148, … and the end.
	const tops = [4, 44, 84, 108, 148, 188, 228, 268, 308, 348, 388]
	const height = 392
	it('stays at the top while the chosen row shows clear of the bottom fade', () => {
		expect(openOffset({ tops, row: 0, viewport: 200, height })).toBe(0)
		expect(openOffset({ tops, row: 3, viewport: 200, height })).toBe(0)
	})
	it('opens with one whole row above the chosen one, starting on the top edge', () => {
		const at = openOffset({ tops, row: 5, viewport: 200, height })
		expect(at).toBe(tops[4])
		expect(tops).toContain(at)
	})
	it('near the end, stops on the last row top that still fills the view', () => {
		// max = 392 - 200 = 192: row 9's context row (348) is past it, so 188.
		expect(openOffset({ tops, row: 9, viewport: 200, height })).toBe(188)
	})
	it('a heading above the chosen row is the context row', () => {
		expect(openOffset({ tops, row: 4, viewport: 120, height })).toBe(tops[3])
	})
})
