// RowWindow's positional mode (a list known by count, `at(i)` and `indexOf`, never as an array):
// the same items drawn, at the same heights, as the itemized mode over the same list; and a list
// taller than MAX_SCROLL drawn MAX_SCROLL tall, its scroll position scaled to the whole.
import { flushSync } from 'svelte'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_SCROLL, RowWindow } from './row-window.svelte'

type It = { key: string }
const item = (i: number): It => ({ key: `k${i}` })

describe('RowWindow positional mode', () => {
	// Every window's observer hears each resize (each maps the element to its own key).
	let observers: ((e: unknown[]) => void)[] = []
	const fire = (entries: { el: Element; h: number }[]) => {
		for (const cb of observers) cb(entries.map(({ el, h }) => ({ target: el, borderBoxSize: [{ blockSize: h }] })))
	}
	afterEach(() => vi.unstubAllGlobals())
	const setup = () => {
		observers = []
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor(cb: (e: unknown[]) => void) {
					observers.push(cb)
				}
				observe() {}
				unobserve() {}
				disconnect() {}
			},
		)
		vi.stubGlobal('requestAnimationFrame', (f: () => void) => (f(), 0))
	}
	const positional = (n: number) => ({ count: n, at: item, indexOf: (k: string) => Number(k.slice(1)), estimate: 30 })

	it('draws the same range, gaps within 1 px, as the itemized window over random heights and scroll positions', () => {
		setup()
		let seed = 11
		const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
		const n = 3000
		const list = Array.from({ length: n }, (_, i) => item(i))
		const a = new RowWindow(() => list, () => 30, { overscan: 200 })
		const b = new RowWindow<It>(() => [], () => 30, { overscan: 200, positional: () => positional(n) })
		expect(b.positional).toBe(true)
		expect(b.count).toBe(n)
		// Both measure the same items the same heights (rows wrapping to two or three lines).
		const els = new Map<string, HTMLElement>()
		for (let round = 0; round < 4; round++) {
			const batch = Array.from({ length: 80 }, () => `k${rnd(n)}`)
			const hs = batch.map((k) => ({ k, h: [30, 30, 30, 52, 74][rnd(5)] }))
			for (const w of [a, b])
				for (const { k } of hs) {
					if (!els.has(k)) els.set(k, {} as HTMLElement)
					w.measure(k)(els.get(k)!)
				}
			fire(hs.map(({ k, h }) => ({ el: els.get(k)!, h })))
			// The measures took: rows taller than the estimate made the list taller.
			expect(a.offsets[n]).toBeGreaterThan(n * 30)
			for (let s = 0; s < 6; s++) {
				const top = rnd(n * 30)
				for (const w of [a, b]) (w.viewH = 600), (w.scrollTop = top)
				const ra = a.range
				const rb = b.range
				expect(rb.start, `round ${round}, scrollTop ${top}`).toBe(ra.start)
				expect(rb.end).toBe(ra.end)
				expect(Math.abs(rb.top - ra.top)).toBeLessThan(1)
				expect(Math.abs(rb.bottom - ra.bottom)).toBeLessThan(1)
				expect(b.visible.map((x) => x.key)).toEqual(a.visible.map((x) => x.key))
				expect(b.indexAt(top)).toBe(a.indexAt(top))
			}
		}
	})

	it("lays out the few items of another height it's given (a grouped list's headings) as the itemized window does, fixed or measured", () => {
		setup()
		const n = 2000
		// A heading every 400 items, 50 px where a row is 30.
		const heads = new Set([0, 400, 800, 1200, 1600])
		const est = (it: It) => (heads.has(Number(it.key.slice(1))) ? 50 : 30)
		const list = Array.from({ length: n }, (_, i) => item(i))
		const odd = [...heads].map((i) => [i, 50] as const)
		for (const fixed of [true, false]) {
			const a = new RowWindow(() => list, est, { overscan: 100, fixed: () => fixed })
			const b = new RowWindow<It>(() => [], () => 30, { overscan: 100, fixed: () => fixed, positional: () => ({ ...positional(n), odd }) })
			expect(b.drawnHeight, `fixed ${fixed}`).toBe(a.drawnHeight)
			expect(b.drawnHeight).toBe(n * 30 + 5 * 20)
			for (const top of [0, 400 * 30 + 10, 801 * 30 + 40, 1599 * 30 + 80, n * 30]) {
				for (const w of [a, b]) (w.viewH = 600), (w.scrollTop = top)
				expect(b.range, `fixed ${fixed}, scrollTop ${top}`).toEqual(a.range)
				expect(b.indexAt(top)).toBe(a.indexAt(top))
			}
			if (fixed) expect(b.heightOf('k400')).toBe(50)
		}
	})

	it('caps a list taller than MAX_SCROLL at MAX_SCROLL, its scroll scaled: top, middle and end land on the right rows', () => {
		setup()
		const n = 5_000_000
		const w = new RowWindow<It>(() => [], () => 30, { overscan: 0, positional: () => positional(n) })
		w.viewH = 600
		expect(w.drawnHeight).toBe(MAX_SCROLL)
		expect(w.scale).toBeGreaterThan(9)
		const check = (scrollTop: number) => {
			w.scrollTop = scrollTop
			const r = w.range
			const drawn = (r.end - r.start) * 30
			// The gaps and the rows drawn fill MAX_SCROLL exactly: the scrollbar never jumps.
			expect(r.top + drawn + r.bottom).toBeCloseTo(MAX_SCROLL, 3)
			// The rows drawn sit where the scroller shows them: on screen.
			expect(r.top).toBeLessThanOrEqual(scrollTop + 1)
			expect(r.top + drawn).toBeGreaterThanOrEqual(scrollTop + 600 - 1)
			return r
		}
		expect(check(0).start).toBe(0)
		// The thumb dragged to the middle: the middle of the list.
		const mid = check((MAX_SCROLL - 600) / 2)
		expect(Math.abs(mid.start + 10 - n / 2)).toBeLessThan(25)
		// The end: the last row drawn, no gap under it.
		const end = check(MAX_SCROLL - 600)
		expect(end.end).toBe(n)
		expect(end.bottom).toBeCloseTo(0, 3)
		// Only a screenful is drawn, wherever it is.
		expect(end.end - end.start).toBeLessThanOrEqual(22)
	})

	it('draws nothing more for a 5,000,000-row list than for a 5,000-row one', () => {
		setup()
		const at = (n: number) => {
			const w = new RowWindow<It>(() => [], () => 30, { overscan: 300, positional: () => positional(n) })
			w.viewH = 600
			w.scrollTop = 30_000
			return w.visible.length
		}
		expect(at(5_000_000)).toBe(at(5_000))
	})

	it('holds the first row seen below a header, not the one behind it, as rows are sorted in just after that one', () => {
		setup()
		let order = $state(Array.from({ length: 1000 }, (_, i) => `k${i}`))
		const w = new RowWindow<It>(() => [], () => 20, { positional: () => ({ count: order.length, at: (i) => ({ key: order[i] }), indexOf: (k) => order.indexOf(k), estimate: 20 }) })
		const el = document.createElement('div')
		w.scroller(el)
		// A 40 px header over the top: the body starts 40 px into the scroller's content.
		w.origin = 40
		el.scrollTop = w.scrollTop = 40 + 2000
		// Item 100 is behind the header; 102 is the first seen.
		const top = w.topKey(40)!
		expect(top).toEqual({ key: 'k102', into: -40 })
		// Five rows sorted in after item 100, out of sight: put back, 102 is still the first seen.
		order = [...order.slice(0, 101), 'n0', 'n1', 'n2', 'n3', 'n4', ...order.slice(101)]
		w.toKey(top.key, top.into)
		expect(el.scrollTop).toBe(40 + 107 * 20 - 40)
		expect(w.topKey(40)!.key).toBe('k102')
	})

	it("puts a row back without reading the scroller's position when it hasn't moved (a read after a part lays the page out)", () => {
		setup()
		const order = $state(Array.from({ length: 1000 }, (_, i) => `k${i}`))
		const w = new RowWindow<It>(() => [], () => 20, { positional: () => ({ count: order.length, at: (i) => ({ key: order[i] }), indexOf: (k) => order.indexOf(k), estimate: 20 }) })
		const el = document.createElement('div')
		let top = 0
		let reads = 0
		Object.defineProperty(el, 'scrollTop', { get: () => (reads++, top), set: (v: number) => (top = v) })
		w.scroller(el)
		top = w.scrollTop = 2000
		const at = w.topKey()!
		reads = 0
		// Rows came in below: the row seen is where it was.
		order.push('n0', 'n1')
		w.toKey(at.key, at.into)
		expect(reads).toBe(0)
		expect(top).toBe(2000)
	})

	it('attaches to the scroller once, however often the list scrolls or grows', () => {
		setup()
		let n = $state(1000)
		const w = new RowWindow<It>(() => [], () => 20, { positional: () => positional(n), anchor: true })
		const el = document.createElement('div')
		const listen = vi.spyOn(el, 'addEventListener')
		const stop = $effect.root(() => {
			$effect(() => w.scroller(el))
		})
		flushSync()
		// Rows on the screen measured taller than their estimate: the window holds them in place.
		w.viewH = 600
		el.scrollTop = 6000
		el.dispatchEvent(new Event('scroll'))
		const { start, end } = w.range
		const drawn = Array.from({ length: end - start }, (_, k) => ({ el: document.createElement('div'), key: `k${start + k}` }))
		for (const d of drawn) w.measure(d.key)(d.el)
		fire(drawn.map((d) => ({ el: d.el, h: 30 })))
		flushSync()
		for (let k = 1; k <= 5; k++) {
			el.scrollTop = 6000 + k * 50
			el.dispatchEvent(new Event('scroll'))
			n += 500
			flushSync()
		}
		expect(listen).toHaveBeenCalledTimes(1)
		stop()
	})
})
