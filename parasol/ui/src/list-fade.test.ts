import { describe, expect, it, vi } from 'vitest'
import { LIST_FADE_PX, clippedEnds, edgeFadeOptions, listEdge, listFade, listMask, revealRow } from './list-fade'

describe('clippedEnds', () => {
	it('is clipped only on the sides with more rows', () => {
		const box = { scrollHeight: 500, clientHeight: 200 }
		expect(clippedEnds({ ...box, scrollTop: 0 })).toEqual({ top: false, bottom: true })
		expect(clippedEnds({ ...box, scrollTop: 150 })).toEqual({ top: true, bottom: true })
		expect(clippedEnds({ ...box, scrollTop: 300 })).toEqual({ top: true, bottom: false })
		expect(clippedEnds({ scrollTop: 0, scrollHeight: 200, clientHeight: 200 })).toEqual({
			top: false,
			bottom: false,
		})
	})
})

describe('listMask', () => {
	it('has no mask when nothing is clipped', () => {
		expect(listMask(false, false, 6)).toBeNull()
	})

	it('fades only the clipped ends', () => {
		expect(listMask(false, true)?.image).toBe(
			`linear-gradient(to bottom, #000, #000 calc(100% - ${LIST_FADE_PX}px), transparent)`,
		)
		expect(listMask(true, false)?.image).toBe(
			`linear-gradient(to bottom, transparent, #000 ${LIST_FADE_PX}px, #000)`,
		)
	})

	it('leaves the scrollbar gutter solid', () => {
		const mask = listMask(true, true, 6)!
		expect(mask.image).toContain(', linear-gradient(#000, #000)')
		expect(mask.size).toBe('calc(100% - 6px) 100%, 6px 100%')
		expect(mask.position).toBe('0 0, 100% 0')
	})
})

describe('revealRow', () => {
	function list() {
		const el = document.createElement('div')
		for (let i = 0; i < 3; i++) {
			const row = document.createElement('div')
			row.setAttribute('role', 'option')
			el.append(row)
		}
		Object.defineProperty(el, 'scrollHeight', { value: 500 })
		let top = 120
		Object.defineProperty(el, 'scrollTop', {
			get: () => top,
			set: (v: number) => (top = v),
		})
		document.body.append(el)
		return el
	}

	it('scrolls to the very top for the first row and the very bottom for the last', () => {
		const el = list()
		revealRow(el, el.children[0])
		expect(el.scrollTop).toBe(0)
		revealRow(el, el.children[2])
		expect(el.scrollTop).toBe(500)
		el.remove()
	})

	/** A 200px-wide strip of five 80px chips at layout scale `scale` (screen px per layout px). */
	function strip(scale = 1, scrollLeft = 0) {
		const el = document.createElement('div')
		const chips: HTMLElement[] = []
		for (let i = 0; i < 5; i++) {
			const chip = document.createElement('button')
			chip.setAttribute('data-chip', '')
			chip.getBoundingClientRect = () => {
				const left = (i * 80 - el.scrollLeft) * scale
				return new DOMRect(left, 0, 80 * scale, 26 * scale)
			}
			el.append(chip)
			chips.push(chip)
		}
		let left = scrollLeft
		Object.defineProperties(el, {
			scrollWidth: { value: 400 },
			clientWidth: { value: 200 },
			offsetWidth: { value: 200 },
			scrollLeft: { get: () => left, set: (v: number) => (left = v) },
		})
		el.getBoundingClientRect = () => new DOMRect(0, 0, 200 * scale, 38 * scale)
		document.body.append(el)
		return { el, chips }
	}

	for (const scale of [0.9, 1, 1.25]) {
		it(`sideways (axis x, scale ${scale}): a strip too short for a chip's whole lead on both sides centers it`, () => {
			const { el, chips } = strip(scale)
			// Chip 2 spans 160..240: 60px each side of it in the 200px strip.
			revealRow(el, chips[2], '[data-chip]', { axis: 'x', fade: 24 })
			expect(el.scrollLeft).toBe(100)
			// Back left: chip 1 (80..160) keeps the same 60px before it.
			revealRow(el, chips[1], '[data-chip]', { axis: 'x', fade: 24 })
			expect(el.scrollLeft).toBe(20)
			// First and last go to the very ends.
			revealRow(el, chips[4], '[data-chip]', { axis: 'x' })
			expect(el.scrollLeft).toBe(400)
			revealRow(el, chips[0], '[data-chip]', { axis: 'x' })
			expect(el.scrollLeft).toBe(0)
			el.remove()
		})
	}

	it('sideways: leaves the strip alone while the chip shows its lead', () => {
		const { el, chips } = strip(1, 100)
		revealRow(el, chips[2], '[data-chip]', { axis: 'x', fade: 24 })
		expect(el.scrollLeft).toBe(100)
		el.remove()
	})

	it('a middle row in a list keeps the next row in view (axis y, unchanged)', () => {
		const el = document.createElement('div')
		const rows: HTMLElement[] = []
		for (let i = 0; i < 6; i++) {
			const row = document.createElement('div')
			row.setAttribute('role', 'option')
			row.getBoundingClientRect = () => new DOMRect(0, i * 40 - el.scrollTop, 300, 40)
			el.append(row)
			rows.push(row)
		}
		let top = 0
		Object.defineProperties(el, {
			scrollHeight: { value: 240 },
			clientHeight: { value: 120 },
			offsetHeight: { value: 120 },
			scrollTop: { get: () => top, set: (v: number) => (top = v) },
		})
		el.getBoundingClientRect = () => new DOMRect(0, 0, 300, 120)
		document.body.append(el)
		// Row 2 (80..120) moving down: row 3 (to 160) shows under it.
		revealRow(el, rows[2])
		expect(el.scrollTop).toBe(40)
		el.remove()
	})

	/** A 200px list of 32px options in groups of four, each group under a 24px heading. */
	function grouped() {
		const el = document.createElement('div')
		const rows: HTMLElement[] = []
		let y = 0
		for (let group = 0; group < 4; group++) {
			const heading = document.createElement('div')
			const at = y
			heading.getBoundingClientRect = () => new DOMRect(0, at - el.scrollTop, 300, 24)
			el.append(heading)
			y += 24
			for (let i = 0; i < 4; i++) {
				const row = document.createElement('div')
				row.setAttribute('role', 'option')
				const top = y
				row.getBoundingClientRect = () => new DOMRect(0, top - el.scrollTop, 300, 32)
				el.append(row)
				rows.push(row)
				y += 32
			}
		}
		let top = 0
		const max = y - 200
		Object.defineProperties(el, {
			scrollHeight: { value: y },
			clientHeight: { value: 200 },
			offsetHeight: { value: 200 },
			scrollTop: { get: () => top, set: (v: number) => (top = Math.max(0, Math.min(max, v))) },
		})
		el.getBoundingClientRect = () => new DOMRect(0, 0, 300, 200)
		document.body.append(el)
		return { el, rows, max }
	}

	it('walking down, a row before and after a heading ends the same distance from the bottom edge', () => {
		const { el, rows, max } = grouped()
		const gaps: number[] = []
		for (const row of rows) {
			const before = el.scrollTop
			revealRow(el, row, '[role="option"]', { fade: 32 })
			if (el.scrollTop !== before && el.scrollTop < max) gaps.push(200 - row.getBoundingClientRect().bottom)
		}
		// Rows 3 and 4 sit either side of the first heading; every scrolled press keeps one distance.
		expect(gaps.length).toBeGreaterThan(4)
		expect(new Set(gaps)).toEqual(new Set([32 + 32]))
		el.remove()
	})

	it('walking up, a row after and before a heading ends the same distance from the top edge', () => {
		const { el, rows } = grouped()
		el.scrollTop = Infinity
		const gaps: number[] = []
		for (const row of [...rows].reverse()) {
			const before = el.scrollTop
			revealRow(el, row, '[role="option"]', { fade: 32 })
			if (el.scrollTop !== before && el.scrollTop > 0) gaps.push(row.getBoundingClientRect().top)
		}
		expect(gaps.length).toBeGreaterThan(4)
		expect(new Set(gaps)).toEqual(new Set([32 + 32]))
		el.remove()
	})

	it('ignores a row outside the list', () => {
		const el = list()
		revealRow(el, document.createElement('div'))
		expect(el.scrollTop).toBe(120)
		el.remove()
	})
})

/** Replaces ResizeObserver with one the test fires, as the browser does after layout. */
function fakeResizeObserver() {
	const seen: Array<() => void> = []
	const real = globalThis.ResizeObserver
	globalThis.ResizeObserver = vi.fn(function (this: unknown, callback: () => void) {
		seen.push(callback)
		return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() }
	}) as unknown as typeof ResizeObserver
	return {
		fire: () => seen.forEach((callback) => callback()),
		restore: () => (globalThis.ResizeObserver = real),
	}
}

/** A scroller whose layout reads are counted. */
function counted(scrollHeight = 1000, clientHeight = 100) {
	const el = document.createElement('div')
	const reads = { scrollHeight: 0, clientHeight: 0, offsetWidth: 0 }
	const state = { scrollHeight, clientHeight }
	Object.defineProperty(el, 'scrollHeight', { get: () => (reads.scrollHeight++, state.scrollHeight) })
	Object.defineProperty(el, 'clientHeight', { get: () => (reads.clientHeight++, state.clientHeight) })
	Object.defineProperty(el, 'offsetWidth', { get: () => (reads.offsetWidth++, 0) })
	document.body.append(el)
	return { el, reads, state }
}

describe('listFade first measurement', () => {
	it('reads no layout while it attaches, and fades on the first resize observation', () => {
		const ro = fakeResizeObserver()
		const { el, reads } = counted()
		const stop = listFade()(el) as () => void
		expect(reads).toEqual({ scrollHeight: 0, clientHeight: 0, offsetWidth: 0 })
		expect(el.hasAttribute('data-fade-bottom')).toBe(false)
		// The browser's first observation: after layout, before paint, the same frame.
		ro.fire()
		expect(el.hasAttribute('data-fade-bottom')).toBe(true)
		expect(el.hasAttribute('data-fade-top')).toBe(false)
		expect(el.style.maskImage).toContain('transparent')
		stop()
		el.remove()
		ro.restore()
	})

	it('fades the top, the bottom and both, then follows a resize and a change of rows', async () => {
		const ro = fakeResizeObserver()
		const { el, state } = counted(1000, 100)
		const stop = listFade()(el) as () => void
		const ends = () => [el.hasAttribute('data-fade-top'), el.hasAttribute('data-fade-bottom')]
		ro.fire()
		expect(ends()).toEqual([false, true])
		el.scrollTop = 900
		el.dispatchEvent(new Event('scroll'))
		expect(ends()).toEqual([true, false])
		el.scrollTop = 400
		el.dispatchEvent(new Event('scroll'))
		expect(ends()).toEqual([true, true])
		// Resized so everything fits: no fade.
		state.clientHeight = 1000
		ro.fire()
		expect(ends()).toEqual([false, false])
		expect(el.style.maskImage).toBe('')
		// Rows added: the change is picked up in the next frame.
		state.scrollHeight = 3000
		el.scrollTop = 0
		el.append(document.createElement('div'))
		state.clientHeight = 100
		await new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
		expect(ends()).toEqual([false, true])
		stop()
		el.remove()
		ro.restore()
	})
})

describe('listFade', () => {
	it('a scroll that leaves the same ends clipped reads the scroller and writes nothing', () => {
		const el = document.createElement('div')
		Object.defineProperty(el, 'scrollHeight', { value: 1000 })
		Object.defineProperty(el, 'clientHeight', { value: 100 })
		document.body.append(el)
		const ro = fakeResizeObserver()
		const stop = listFade()(el) as () => void
		ro.fire()
		ro.restore()
		expect(el.hasAttribute('data-fade-bottom')).toBe(true)
		expect(el.hasAttribute('data-fade-top')).toBe(false)
		const styles = vi.spyOn(window, 'getComputedStyle')
		const seen = new MutationObserver(() => {})
		seen.observe(el, { attributes: true })
		// Into the middle: the top fade comes, so the mask is set (and the gutter measured) once.
		el.scrollTop = 300
		el.dispatchEvent(new Event('scroll'))
		expect(el.hasAttribute('data-fade-top')).toBe(true)
		expect(styles).toHaveBeenCalledTimes(1)
		// Further on, both ends still clipped: nothing measured but the scroll, nothing written.
		seen.takeRecords()
		for (const top of [400, 500, 600]) {
			el.scrollTop = top
			el.dispatchEvent(new Event('scroll'))
		}
		expect(styles).toHaveBeenCalledTimes(1)
		expect(seen.takeRecords()).toEqual([])
		styles.mockRestore()
		seen.disconnect()
		stop()
		el.remove()
	})
})

describe('listFade options', () => {
	it('edgeFadeOptions turns a container setting into listFade options', () => {
		expect(edgeFadeOptions(true)).toEqual({ fade: true })
		expect(edgeFadeOptions(false)).toEqual({ fade: false })
		expect(edgeFadeOptions({ fade: false, gap: 8 })).toEqual({ fade: false, gap: 8 })
	})

	/** A list of 20 rows 40px tall in a 400px scroller, room enough for the full lead on either side of a row. */
	function rowsOf40() {
		const el = document.createElement('div')
		const rows: HTMLElement[] = []
		for (let i = 0; i < 20; i++) {
			const row = document.createElement('div')
			row.setAttribute('role', 'option')
			row.getBoundingClientRect = () => new DOMRect(0, i * 40 - el.scrollTop, 300, 40)
			el.append(row)
			rows.push(row)
		}
		let top = 0
		Object.defineProperties(el, {
			scrollHeight: { value: 800 },
			clientHeight: { value: 400 },
			offsetHeight: { value: 400 },
			scrollTop: { get: () => top, set: (v: number) => (top = v) },
		})
		el.getBoundingClientRect = () => new DOMRect(0, 0, 300, 400)
		document.body.append(el)
		return { el, rows }
	}

	it('fades by default, and with fade off sets no mask or fade marks on a clipped list', () => {
		for (const [options, fades] of [[undefined, true], [{ fade: false }, false]] as const) {
			const ro = fakeResizeObserver()
			const { el } = counted(1000, 100)
			const stop = listFade(options)(el) as () => void
			ro.fire()
			el.scrollTop = 400
			el.dispatchEvent(new Event('scroll'))
			expect(el.hasAttribute('data-fade-top'), JSON.stringify(options)).toBe(fades)
			expect(el.hasAttribute('data-fade-bottom')).toBe(fades)
			expect(el.style.maskImage !== '').toBe(fades)
			stop()
			el.remove()
			ro.restore()
		}
	})

	it('insets the scroller by its gap, in px or a CSS length, and takes it away when detached', () => {
		const el = document.createElement('div')
		document.body.append(el)
		const stop = listFade({ fade: false, gap: 6 })(el) as () => void
		expect(el.style.marginBlock).toBe('6px')
		stop()
		expect(el.style.marginBlock).toBe('')
		const again = listFade({ gap: 'var(--parasol-space-1-5)' })(el) as () => void
		expect(el.style.marginBlock).toBe('var(--parasol-space-1-5)')
		again()
		expect(el.style.marginBlock).toBe('')
		el.remove()
	})

	it("listEdge is the fade's height while fading, the gap without a fade, and the fade's height for a list without listFade", () => {
		const el = document.createElement('div')
		expect(listEdge(el)).toBe(LIST_FADE_PX)
		expect(listEdge(null)).toBe(LIST_FADE_PX)
		const fading = listFade({ gap: 6 })(el) as () => void
		expect(listEdge(el)).toBe(LIST_FADE_PX)
		fading()
		const flat = listFade({ fade: false, gap: 6 })(el) as () => void
		expect(listEdge(el)).toBe(6)
		flat()
		const bare = listFade({ fade: false })(el) as () => void
		expect(listEdge(el)).toBe(0)
		bare()
		expect(listEdge(el)).toBe(LIST_FADE_PX)
	})

	// Row 12 (480..520) moving down in a 400px list: it lands with the clearance and a row under it.
	for (const [what, options, scrollTop] of [
		['the fade', undefined, 520 + LIST_FADE_PX + 40 - 400],
		['the gap, with the fade off', { fade: false, gap: 6 }, 520 + 6 + 40 - 400],
		['nothing, with the fade off and no gap', { fade: false }, 520 + 40 - 400],
	] as const) {
		it(`revealRow keeps a picked row a row clear of ${what}`, () => {
			const { el, rows } = rowsOf40()
			const stop = listFade(options)(el) as () => void
			revealRow(el, rows[12])
			expect(el.scrollTop).toBe(scrollTop)
			stop()
			el.remove()
		})
	}
})
