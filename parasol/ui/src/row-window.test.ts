// RowWindow (@parasolui/ui/list): which items to draw and how tall the gaps are, from estimates
// until items are measured; short lists draw everything; pinned items stay drawn.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RowWindow } from './row-window.svelte'

const items = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `k${i}` }))

describe('RowWindow', () => {
	it('draws every item at or under the threshold', () => {
		const list = items(150)
		const win = new RowWindow(() => list, () => 20)
		expect(win.on).toBe(false)
		expect(win.range).toEqual({ start: 0, end: 150, top: 0, bottom: 0 })
	})

	it('draws only the items near the screen under the threshold too while `windowed` gives true', () => {
		const list = items(120)
		const win = new RowWindow(() => list, () => 20, { overscan: 100, windowed: () => true })
		expect(win.on).toBe(true)
		win.viewH = 400
		win.scrollTop = 1000
		const r = win.range
		expect(r.end - r.start).toBeLessThan(40)
		expect(r.top + (r.end - r.start) * 20 + r.bottom).toBe(120 * 20)
		expect(new RowWindow(() => list, () => 20, { windowed: () => false }).on).toBe(false)
	})

	it('draws only the items near the screen, with gaps for the rest', () => {
		const list = items(1000)
		const win = new RowWindow(() => list, () => 20, { overscan: 100 })
		win.viewH = 400
		win.scrollTop = 4000
		const r = win.range
		expect(win.on).toBe(true)
		// 4000 − 100 … 4000 + 400 + 100 at 20 px an item.
		expect(r.start).toBe(195)
		expect(r.end).toBe(226)
		expect(r.top).toBe(r.start * 20)
		expect(r.bottom).toBe((1000 - r.end) * 20)
		expect(win.visible.length).toBe(r.end - r.start)
	})

	it('keeps pinned items drawn wherever the view is', () => {
		const list = items(1000)
		const win = new RowWindow(() => list, () => 20, { overscan: 0, pins: () => ['k900', null] })
		win.viewH = 200
		win.scrollTop = 0
		expect(win.range.start).toBe(0)
		expect(win.range.end).toBe(901)
	})

	it('finds the item at a height', () => {
		const list = items(500)
		const win = new RowWindow(() => list, (it) => (it.key === 'k0' ? 40 : 20))
		expect(win.indexAt(0)).toBe(0)
		expect(win.indexAt(39)).toBe(0)
		expect(win.indexAt(40)).toBe(1)
		expect(win.indexAt(60)).toBe(2)
		expect(win.indexAt(1e9)).toBe(499)
	})

	it('draws a far pin on its own in `parts`, with gaps, not the items between', () => {
		const list = items(1000)
		const win = new RowWindow(() => list, () => 20, { overscan: 0, pins: () => ['k900'] })
		win.viewH = 200
		win.scrollTop = 0
		const parts = win.parts
		const drawn = parts.flatMap((p) => ('item' in p ? [p.key] : []))
		expect(drawn).toEqual([...Array.from({ length: 11 }, (_, i) => `k${i}`), 'k900'])
		const gaps = parts.flatMap((p) => ('gap' in p ? [p.gap] : []))
		expect(gaps).toEqual([(900 - 11) * 20, 99 * 20])
		// The same object for an item while it stays, so its row isn't woken.
		win.scrollTop = 20
		expect(win.parts.find((p) => p.key === 'k5')).toBe(parts.find((p) => p.key === 'k5'))
	})

	it('draws every item in `parts` under the threshold', () => {
		const list = items(10)
		const win = new RowWindow(() => list, () => 20)
		expect(win.parts.map((p) => p.key)).toEqual(list.map((l) => l.key))
	})

	it('keeps the same range and parts while a scroll stays inside the drawn rows', () => {
		const list = items(1000)
		const win = new RowWindow(() => list, () => 20, { overscan: 100 })
		win.viewH = 400
		win.scrollTop = 4000
		const r = win.range
		const v = win.visible
		const p = win.parts
		// 4 px on: still rows 195…226, so nothing that reads them wakes.
		win.scrollTop = 4004
		expect(win.range).toBe(r)
		expect(win.visible).toBe(v)
		expect(win.parts).toBe(p)
		win.scrollTop = 4020
		expect(win.range).not.toBe(r)
		expect(win.range.start).toBe(196)
	})

	describe('measured heights', () => {
		let fire: (entries: { el: Element; h: number }[]) => void = () => {}
		afterEach(() => vi.unstubAllGlobals())
		const setup = () => {
			vi.stubGlobal(
				'ResizeObserver',
				class {
					constructor(cb: (e: unknown[]) => void) {
						fire = (entries) => cb(entries.map(({ el, h }) => ({ target: el, borderBoxSize: [{ blockSize: h }] })))
					}
					observe() {}
					unobserve() {}
					disconnect() {}
				},
			)
			vi.stubGlobal('requestAnimationFrame', (f: () => void) => (f(), 0))
		}
		const el = () => ({}) as HTMLElement

		it('counts an undrawn item as the average of the drawn ones', () => {
			setup()
			const list = items(1000)
			const win = new RowWindow(() => list, () => 20)
			const drawn = list.slice(0, 10).map((it) => ({ el: el(), key: it.key }))
			for (const d of drawn) win.measure(d.key)(d.el)
			fire(drawn.map((d, i) => ({ el: d.el, h: i % 2 ? 30 : 40 })))
			expect(win.offsets[10]).toBe(350)
			expect(win.offsets[1000]).toBe(350 + 990 * 35)
		})

		it('keeps the whole height still as each new row is measured, until twice as many are', () => {
			setup()
			const list = items(1000)
			const win = new RowWindow(() => list, () => 20)
			const els = list.map(() => el())
			const draw = (a: number, b: number, h: (i: number) => number) => {
				for (let i = a; i < b; i++) win.measure(list[i].key)(els[i])
				fire(Array.from({ length: b - a }, (_, k) => ({ el: els[a + k], h: h(a + k) })))
			}
			draw(0, 20, () => 30)
			const total = win.offsets[1000]
			expect(total).toBe(1000 * 30)
			// Rows 20…39 come in at 40 px one by one: only their own heights move the total (+10
			// each), never the 960 rows not drawn yet.
			for (let i = 20; i < 39; i++) {
				draw(i, i + 1, () => 40)
				expect(win.offsets[1000]).toBe(total + (i - 19) * 10)
			}
			// The 40th: the average is taken again, (20×30 + 20×40) / 40 = 35.
			draw(39, 40, () => 40)
			expect(win.offsets[1000]).toBe(20 * 30 + 20 * 40 + 960 * 35)
		})
	})
})
