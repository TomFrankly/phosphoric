// RowWindow's offsets with a list that changes under measured heights (a .svelte test, so the list is state).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_SCROLL, RowWindow } from './row-window.svelte'

const items = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `k${i}` }))

describe('RowWindow offsets', () => {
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

	it('places each item at the sum of the heights before it, measured or not, whichever way it looks them up', () => {
		setup()
		let seed = 5
		const rnd = (m: number) => ((seed = (seed * 16807) % 2147483647), seed % m)
		// Two estimates (rows and headers), heights measured for some, the list changing under them.
		let list = $state.raw(items(400))
		const win = new RowWindow(() => list, (it) => (Number(it.key.slice(1)) % 9 ? 20 : 44))
		const els = new Map<string, HTMLElement>()
		const measured = new Map<string, number>()
		// Each measured item is as tall as measured; every unmeasured one with an estimate is as tall as the others with it.
		const expectSums = () => {
			const off = win.offsets
			const byEst = new Map<number, number>()
			for (let i = 0; i < list.length; i++) {
				const h = off[i + 1] - off[i]
				const m = measured.get(list[i].key)
				if (m !== undefined) {
					expect(h, list[i].key).toBeCloseTo(m, 6)
					continue
				}
				const e = Number(list[i].key.slice(1)) % 9 ? 20 : 44
				if (!byEst.has(e)) byEst.set(e, h)
				expect(h, list[i].key).toBeCloseTo(byEst.get(e)!, 6)
			}
		}
		for (let round = 0; round < 6; round++) {
			const batch = Array.from({ length: round < 3 ? 15 : 300 }, () => list[rnd(list.length)].key)
			for (const k of batch) {
				if (!els.has(k)) els.set(k, el())
				win.measure(k)(els.get(k)!)
			}
			const hs = batch.map((k) => ({ k, h: 18 + rnd(30) }))
			fire(hs.map(({ k, h }) => ({ el: els.get(k)!, h })))
			for (const { k, h } of hs) measured.set(k, h)
			expectSums()
			// Some items go and others come (a filter), so measured keys aren't all listed.
			if (round === 2) list = list.filter((_, i) => i % 3).concat(items(450).slice(400))
		}
	})

	/** A scroller as far as the window reads it; `writes` lists every scroll position the window sets. */
	const scroller = (clientHeight: number) => {
		let top = 0
		let onScroll = () => {}
		const writes: number[] = []
		const sc = {
			clientHeight,
			clientTop: 0,
			scrollHeight: 0,
			style: {} as CSSStyleDeclaration,
			get scrollTop() {
				return top
			},
			set scrollTop(v: number) {
				writes.push(v)
				top = v
			},
			addEventListener: (_: string, f: () => void) => (onScroll = f),
			removeEventListener: () => {},
		}
		/** The user scrolls to `to`. */
		const scrollTo = (to: number) => {
			top = to
			onScroll()
		}
		return { el: sc as unknown as HTMLElement, writes, scrollTo }
	}

	const positional = (n: number) => ({ count: n, at: (i: number) => ({ key: `k${i}` }), indexOf: (k: string) => Number(k.slice(1)), estimate: 30 })
	/** An anchored window over a scroller, the rows the browser would lay out, and their measuring. */
	const anchored = (list: () => { key: string }[], heightOf: (key: string) => number, pos?: () => ReturnType<typeof positional> | null, fixed?: () => boolean) => {
		setup()
		const win = new RowWindow(list, () => 30, { overscan: 200, anchor: true, positional: pos, fixed })
		const sc = scroller(600)
		win.scroller(sc.el)
		const els = new Map<string, HTMLElement>()
		/** Measures the rows drawn for the first time, and those they bring in, until none are new. */
		const measure = () => {
			for (let fresh = win.visible.map((it) => it.key).filter((k) => !els.has(k)); fresh.length; fresh = win.visible.map((it) => it.key).filter((k) => !els.has(k))) {
				for (const k of fresh) els.set(k, el()), win.measure(k)(els.get(k)!)
				fire(fresh.map((k) => ({ el: els.get(k)!, h: heightOf(k) })))
			}
		}
		const top = () => (sc.el as { scrollTop: number }).scrollTop
		/** Where each drawn row is on the screen, as the browser lays it out. */
		const onScreen = () => {
			const at = new Map<string, number>()
			let y = win.range.top - top()
			for (const it of win.visible) at.set(it.key, y), (y += heightOf(it.key))
			return at
		}
		/** Scrolls by `by` and measures what comes in: how far each row on the screen before and after is from where the scroll alone puts it. */
		const scrollBy = (by: number) => {
			const before = onScreen()
			const was = top()
			sc.scrollTo(Math.max(0, was + by))
			const moved = (top() - was) * win.scale
			measure()
			const after = onScreen()
			const off: [string, number][] = []
			// Every row on the screen before and after.
			for (const [k, y] of before) if (y + heightOf(k) > 0 && y < 600 && y - moved + heightOf(k) > 0 && y - moved < 600) off.push([k, after.has(k) ? after.get(k)! - (y - moved) : Infinity])
			return off
		}
		return { win, sc, measure, onScreen, scrollBy, top }
	}
	// Rows wrap onto one to three lines.
	const mixed = (key: string) => [30, 52, 74][Number(key.slice(1)) % 3]

	it.each([
		['a list', 3000, 45_000, false],
		['a positional list', 3000, 45_000, true],
		['a positional list taller than MAX_SCROLL', 1_000_000, 4_000_000, true],
	] as const)('anchored over %s: after a jump, a scroll up over rows of mixed heights moves the rows on the screen by the scroll alone, and the scroll position is never set', (_, n, jump, isPositional) => {
		const list = items(n)
		const t = anchored(() => (isPositional ? [] : list), mixed, () => (isPositional ? positional(n) : null))
		expect(t.sc.el.style.overflowAnchor).toBe('none')
		t.sc.scrollTo(jump)
		t.measure()
		for (let step = 0; step < 40; step++) for (const [k, off] of t.scrollBy(-40)) expect(Math.abs(off), `step ${step}, ${k}`).toBeLessThan(0.5)
		expect(t.sc.writes).toEqual([])
	})

	it.each([
		['the same height, taller than counted', () => 52, 0.5],
		// The rows above count as tall as those measured when the rows were first held, a little short of these: the scroll back takes up the difference.
		['mixed heights', mixed, 600 * 0.1],
	] as const)('anchored: scrolled back to the top after a jump, over rows of %s, the rows move by the scroll and the first row starts the list', (_, heightOf, most) => {
		const t = anchored(() => items(3000), heightOf)
		t.sc.scrollTo(45_000)
		t.measure()
		let worst = 0
		while (t.top() > 0) for (const [, off] of t.scrollBy(-600)) worst = Math.max(worst, Math.abs(off))
		expect(worst).toBeLessThan(most)
		expect(t.win.range.start).toBe(0)
		expect(t.win.range.top).toBe(0)
		expect(t.onScreen().get('k0')).toBe(0)
		expect(t.sc.writes).toEqual([])
	})

	it.each([
		['a list', false],
		['a positional list', true],
	] as const)('anchored over %s: the same rows worked out again while rows are held stay where they are', (_, isPositional) => {
		let list = $state.raw(items(3000))
		// Each result change makes a new array, or a new positional object, of the same rows.
		const t = anchored(() => (isPositional ? [] : list), mixed, () => (isPositional ? { ...positional(list.length) } : null))
		t.sc.scrollTo(20_000)
		t.measure()
		for (let step = 0; step < 40; step++) t.scrollBy(-100)
		const before = t.onScreen()
		list = [...list]
		t.measure()
		const after = t.onScreen()
		for (const [k, y] of before) if (y + mixed(k) > 0 && y < 600) expect(after.get(k), k).toBeCloseTo(y, 1)
		expect(t.sc.writes).toEqual([])
	})

	it.each([
		['a list', false],
		['a positional list', true],
	] as const)('anchored over %s: rows held while heights are measured go to their places once heights are fixed', (_, isPositional) => {
		let fixed = $state(false)
		const list = items(3000)
		const t = anchored(() => (isPositional ? [] : list), mixed, () => (isPositional ? positional(3000) : null), () => fixed)
		t.sc.scrollTo(20_000)
		t.measure()
		for (let step = 0; step < 15; step++) t.scrollBy(-100)
		fixed = true
		// Every item its estimate: the first drawn one starts at its number × the estimate, nothing held.
		expect(t.win.range.top).toBe(t.win.range.start * 30)
		expect(t.sc.el.style.overflowAnchor).toBe('none')
	})

	it('anchored: a list that changes while rows are held draws the new list where its offsets say, and never sets the scroll position', () => {
		let list = $state.raw(items(3000))
		// Every row taller than counted, so the rows held after a jump sit far from their offsets.
		const t = anchored(() => list, () => 52)
		const firstOnScreen = () => Number([...t.onScreen()].find(([, y]) => y + 52 > 0)![0].slice(1))
		t.sc.scrollTo(20_000)
		t.measure()
		// A filter leaves 100 rows (all drawn): the browser takes the scroll to the top. Cleared, the list starts at the top.
		list = items(100)
		t.sc.scrollTo(0)
		t.measure()
		list = items(3000)
		t.measure()
		expect(t.win.range.start).toBe(0)
		t.sc.scrollTo(20_000)
		t.measure()
		t.scrollBy(-300)
		// A filter leaves 1,000 rows, and the scroll position fits them.
		list = items(1000)
		t.measure()
		const i = firstOnScreen()
		expect(t.win.offsets[i]).toBeLessThanOrEqual(t.top())
		expect(t.win.offsets[i + 1]).toBeGreaterThan(t.top())
		expect(t.sc.writes).toEqual([])
	})
})

describe('RowWindow with fixed heights', () => {
	let observed = 0
	let fire: (entries: { el: Element; h: number }[]) => void = () => {}
	afterEach(() => vi.unstubAllGlobals())
	const setup = () => {
		observed = 0
		vi.stubGlobal(
			'ResizeObserver',
			class {
				constructor(cb: (e: unknown[]) => void) {
					fire = (entries) => cb(entries.map(({ el, h }) => ({ target: el, borderBoxSize: [{ blockSize: h }] })))
				}
				observe() {
					observed++
				}
				unobserve() {}
				disconnect() {}
			},
		)
		vi.stubGlobal('requestAnimationFrame', (f: () => void) => (f(), 0))
	}
	const ROW = 35
	const HEAD = 40
	/** Rows, with a heading before every 50th. */
	const estimate = (it: { key: string }) => (it.key.startsWith('h') ? HEAD : ROW)
	const headed = (n: number) => Array.from({ length: n }, (_, i) => ({ key: i % 50 ? `k${i}` : `h${i}` }))
	const CASES = [
		{ name: 'an itemized list with rows and headings', n: 20_000, make: (n: number, fixed: () => boolean) => new RowWindow(() => headed(n), estimate, { fixed }) },
		{ name: 'a positional list', n: 200_000, make: (n: number, fixed: () => boolean) => new RowWindow<{ key: string }>(() => [], estimate, { fixed, positional: () => ({ count: n, at: (i) => ({ key: `k${i}` }), indexOf: (k) => Number(k.slice(1)), estimate: ROW }) }) },
		{ name: 'a positional list taller than MAX_SCROLL', n: 600_000, make: (n: number, fixed: () => boolean) => new RowWindow<{ key: string }>(() => [], estimate, { fixed, positional: () => ({ count: n, at: (i) => ({ key: `k${i}` }), indexOf: (k) => Number(k.slice(1)), estimate: ROW }) }) },
	]

	for (const { name, n, make } of CASES) {
		it(`over ${name}, puts each item at the sum of the estimates before it on the first frame of a jump, and never measures`, () => {
			setup()
			const win = make(n, () => true)
			expect(win.fixed).toBe(true)
			const keys = Array.from({ length: n }, (_, i) => win.at(i).key)
			const off = [0]
			for (const k of keys) off.push(off[off.length - 1] + estimate({ key: k }))
			const total = off[n]
			const drawn = Math.min(total, MAX_SCROLL)
			win.viewH = 700
			for (const s of [0, 12_345, 400_000.5, drawn / 2, drawn - 700]) {
				win.scrollTop = s
				const r = win.range
				const v = (s * (total - 700)) / Math.max(1, drawn - 700)
				// The drawn items reach past the screen at the place the scroll position stands for.
				expect(off[r.start], `${s}`).toBeLessThanOrEqual(Math.max(0, v - win.overscan))
				expect(off[r.end]).toBeGreaterThanOrEqual(Math.min(total, v + 700))
				// Each drawn item is where the gap above and the estimates before it put it: unscaled,
				// exactly its offset; scaled, the item at the scroll position sits right under it.
				if (drawn === total) expect(r.top).toBe(off[r.start])
				else expect(r.top + (off[win.indexAt(s)] - off[r.start])).toBeCloseTo(s - (v - off[win.indexAt(s)]), 6)
				expect(r.top + (off[r.end] - off[r.start]) + r.bottom).toBeCloseTo(drawn, 6)
				expect(win.heightOf(keys[r.start])).toBe(off[r.start + 1] - off[r.start])
				// Drawing the items measures none of them, and no height ever reported moves a gap.
				for (const it of win.visible) win.measure(it.key)({} as HTMLElement)
				fire(win.visible.map((it) => ({ el: {} as HTMLElement, h: 90 + Number(it.key.slice(1)) })))
				expect(observed).toBe(0)
				expect(win.range).toEqual(r)
			}
		})
	}

	it('measures again once its heights stop being fixed, and stops when they are fixed again', () => {
		setup()
		let fixed = $state(true)
		const win = new RowWindow(() => headed(1000), estimate, { fixed: () => fixed })
		const el = {} as HTMLElement
		win.measure('k1')(el)
		expect(observed).toBe(0)
		fixed = false
		win.measure('k1')(el)
		expect(observed).toBe(1)
		fire([{ el, h: 90 }])
		expect(win.offsets[2]).toBe(HEAD + 90)
		expect(win.heightOf('k1')).toBe(90)
		fixed = true
		expect(win.offsets[2]).toBe(HEAD + ROW)
		expect(win.heightOf('k1')).toBe(ROW)
	})

	it("turns the browser's scroll anchoring off on its scroller while its heights are fixed", () => {
		setup()
		for (const fixed of [true, false]) {
			const win = new RowWindow(() => headed(1000), estimate, { fixed: () => fixed })
			const el = { style: {}, scrollHeight: 0, clientHeight: 0, scrollTop: 0, addEventListener() {}, removeEventListener() {} } as unknown as HTMLElement
			win.scroller(el)
			expect(el.style.overflowAnchor).toBe(fixed ? 'none' : '')
		}
	})
})
