import { describe, expect, it } from 'vitest'
import { layoutDocks, type DockWant } from './dockLayout'

const dock = (key: number, o: Partial<DockWant> = {}): DockWant => ({ key, open: true, want: 320, min: 200, max: 1000, room: 360, float: false, stamp: key, ...o })
const widths = (row: number, docks: DockWant[]) => Object.fromEntries([...layoutDocks(row, docks)].map(([k, p]) => [k, p]))

describe('layoutDocks', () => {
	it('gives each pane what it asks for when the row has room', () => {
		const l = widths(1400, [dock(1, { want: 400 }), dock(2, { want: 340 })])
		expect(l[1].width).toBe(400)
		expect(l[2].width).toBe(340)
	})
	it('the pane opened last keeps its width; the other gives way down to its minimum', () => {
		// A 720px navigator, then the right pane opened, in a 1280px window keeping 360.
		const l = widths(1280, [dock(1, { want: 720 }), dock(2, { want: 340, min: 260, stamp: 5 })])
		expect(l[2]).toEqual({ width: 340, floating: false, fits: true })
		expect(l[1].width).toBe(1280 - 360 - 340)
	})
	it('the newest shrinks too once the others are at their minimum', () => {
		const l = widths(900, [dock(1, { want: 720 }), dock(2, { want: 340, min: 260, stamp: 5 })])
		expect(l[1].width).toBe(200)
		expect(l[2]).toEqual({ width: 900 - 360 - 200, floating: false, fits: true })
	})
	it('says the newest does not fit when even the minimums are too wide', () => {
		const l = widths(700, [dock(1), dock(2, { min: 260, stamp: 5 })])
		expect(l[2].fits).toBe(false)
		expect(l[1].fits).toBe(true)
	})
	it('a float pane lies over the main area instead, and the others share again without it', () => {
		const l = widths(700, [dock(1, { want: 300 }), dock(2, { want: 260, min: 200, float: true, stamp: 5 })])
		expect(l[2]).toEqual({ width: 260, floating: true, fits: true })
		expect(l[1]).toEqual({ width: 300, floating: false, fits: true })
	})
	it('a shut pane gets the width it would have if opened now', () => {
		const l = widths(1280, [dock(1, { want: 720 }), dock(2, { want: 340, min: 260, open: false })])
		expect(l[2]).toEqual({ width: 340, floating: false, fits: true })
		expect(l[1].width).toBe(720)
		expect(widths(700, [dock(1), dock(2, { min: 260, open: false })])[2].fits).toBe(false)
	})
	it('keeps the largest room of the open panes', () => {
		const l = widths(1000, [dock(1, { want: 400, room: 200 }), dock(2, { want: 300, room: 500, stamp: 5 })])
		expect(l[1].width).toBe(200)
		expect(l[2].width).toBe(300)
	})
})
