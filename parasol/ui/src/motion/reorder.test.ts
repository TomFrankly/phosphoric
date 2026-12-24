// motion/reorder (flourishes 6 and 8): items slide from their old places by key, leavers fade as
// inert copies, the first render cascades with a capped stagger, and reduced motion moves nothing.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { playReorder, snapshotItems, staggerIn, STAGGER_CAP_MS } from './reorder'
import { setMotion } from './reduced'

type Call = { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions }
let calls: Call[] = []
const rects = new WeakMap<Element, DOMRect>()
const at = (el: Element, x: number, y: number, w = 100, h = 20) => rects.set(el, new DOMRect(x, y, w, h))

beforeEach(() => {
	calls = []
	vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: false }) as MediaQueryList)
	;(Element.prototype as unknown as { animate: unknown }).animate = function (this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
		calls.push({ el: this, keyframes, options })
		return { cancel() {}, finished: new Promise(() => {}) } as unknown as Animation
	}
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		return rects.get(this) ?? new DOMRect(0, 0, 0, 0)
	})
})
afterEach(() => {
	delete (Element.prototype as unknown as { animate?: unknown }).animate
	vi.restoreAllMocks()
	setMotion('full')
	document.body.innerHTML = ''
})

function list(ids: string[]) {
	const root = document.createElement('div')
	at(root, 0, 0, 400, 300)
	for (const id of ids) {
		const row = document.createElement('div')
		row.dataset.rowId = id
		row.setAttribute('role', 'row')
		row.textContent = id
		root.append(row)
	}
	document.body.append(root)
	return root
}
const row = (root: Element, id: string) => root.querySelector<HTMLElement>(`[data-row-id="${id}"]`)!

describe('playReorder', () => {
	it('slides a row from its old place by key, even when the layout drew it again', () => {
		const root = list(['a', 'b'])
		at(row(root, 'a'), 0, 0)
		at(row(root, 'b'), 0, 20)
		const snap = snapshotItems(root)
		// Re-sorted: b drawn first as a new element, a second.
		root.replaceChildren()
		const b = document.createElement('div')
		b.dataset.rowId = 'b'
		const a = document.createElement('div')
		a.dataset.rowId = 'a'
		root.append(b, a)
		at(b, 0, 0)
		at(a, 0, 20)
		playReorder(root, snap)
		const slide = (el: Element) => calls.find((c) => c.el === el)?.keyframes[0]
		expect(slide(b)).toEqual({ translate: '0px 20px' })
		expect(slide(a)).toEqual({ translate: '0px -20px' })
	})

	it('a row inside a moving item moves by the difference only', () => {
		const root = document.createElement('div')
		at(root, 0, 0, 800, 600)
		const col = document.createElement('div')
		col.dataset.flipKey = 'column:x'
		const card = document.createElement('div')
		card.dataset.rowId = 'c'
		col.append(card)
		root.append(col)
		document.body.append(root)
		at(col, 0, 0)
		at(card, 0, 40)
		const snap = snapshotItems(root)
		at(col, 200, 0)
		at(card, 200, 40)
		playReorder(root, snap)
		expect(calls.map((c) => c.el)).toEqual([col])
	})

	it('a row that left fades out as an inert copy with no ids, keys or roles', () => {
		const root = list(['a', 'b'])
		at(row(root, 'a'), 0, 0)
		at(row(root, 'b'), 0, 20)
		const snap = snapshotItems(root)
		row(root, 'b').remove()
		playReorder(root, snap)
		const ghost = root.querySelector<HTMLElement>('[data-parasol-leaving]')!
		expect(ghost).toBeTruthy()
		expect(ghost.textContent).toBe('b')
		expect(ghost.inert).toBe(true)
		expect(ghost.getAttribute('aria-hidden')).toBe('true')
		expect(ghost.hasAttribute('data-row-id')).toBe(false)
		expect(ghost.hasAttribute('role')).toBe(false)
		const fade = calls.find((c) => c.el === ghost)!
		expect(fade.keyframes).toEqual([{ opacity: 1 }, { opacity: 0 }])
		// The next snapshot doesn't count the copy as an item.
		expect(snapshotItems(root).items.size).toBe(1)
	})

	it("a row that comes from off screen fades in where it is instead of flying across", () => {
		const root = list(['a', 'far'])
		at(row(root, 'a'), 0, 0)
		at(row(root, 'far'), 0, 2000)
		const snap = snapshotItems(root)
		at(row(root, 'far'), 0, 20)
		playReorder(root, snap)
		expect(calls).toHaveLength(1)
		expect(calls[0]!.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }])
	})

	it('moves nothing under reduced motion', () => {
		setMotion('reduced')
		const root = list(['a', 'b'])
		at(row(root, 'a'), 0, 0)
		at(row(root, 'b'), 0, 20)
		const snap = snapshotItems(root)
		at(row(root, 'a'), 0, 20)
		at(row(root, 'b'), 0, 0)
		row(root, 'a').remove()
		expect(playReorder(root, snap)).toEqual([])
		expect(calls).toHaveLength(0)
		expect(root.querySelector('[data-parasol-leaving]')).toBeNull()
	})
})

describe('staggerIn', () => {
	it('cascades the rows on screen, at most STAGGER_CAP_MS from first to last', () => {
		const ids = Array.from({ length: 40 }, (_, i) => `r${i}`)
		const root = list(ids)
		ids.forEach((id, i) => at(row(root, id), 0, i * 20))
		staggerIn(root)
		// 300px tall: rows 0–14 are on screen.
		expect(calls).toHaveLength(15)
		const delays = calls.map((c) => c.options.delay ?? 0)
		expect(delays[0]).toBe(0)
		expect(Math.max(...delays)).toBeLessThanOrEqual(STAGGER_CAP_MS)
		expect(delays).toEqual([...delays].sort((a, b) => a - b))
		expect(calls[0]!.options.fill).toBe('backwards')
	})

	it('does nothing under reduced motion', () => {
		setMotion('reduced')
		const root = list(['a'])
		at(row(root, 'a'), 0, 0)
		expect(staggerIn(root)).toEqual([])
	})
})
