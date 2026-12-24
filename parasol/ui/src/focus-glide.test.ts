// Gliding focus ring (flourish 40): the ring travels between nearby controls on keyboard focus only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gapBetween, GLIDE_LAYER_ATTR, GLIDING_ATTR, installFocusGlide, pieceTransforms } from './focus-glide'

type Rect = { left: number; top: number; width: number; height: number }

function place(el: HTMLElement, r: Rect) {
	el.getBoundingClientRect = () => new DOMRect(r.left, r.top, r.width, r.height)
}

function button(parent: HTMLElement, r: Rect) {
	const b = document.createElement('button')
	// Longhands, and the tokens on the button itself: jsdom expands no shorthands and inherits no
	// custom properties.
	b.style.cssText = 'outline-style: solid; outline-width: 2px; outline-color: red; outline-offset: 2px; border-top-left-radius: 6px'
	for (const [k, v] of Object.entries(tokens(parent))) b.style.setProperty(k, v)
	place(b, r)
	parent.appendChild(b)
	return b
}

function region(attrs: Record<string, string> = { 'data-focus-glide': '' }) {
	const el = document.createElement('div')
	for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
	document.body.appendChild(el)
	return el
}

const tokens = (r: HTMLElement) => ({
	'--parasol-duration-fast': r.dataset.duration ?? '120ms',
	'--parasol-ease-standard': 'cubic-bezier(0.4, 0, 0.2, 1)',
	'--parasol-focus-ring-color': 'rgb(0, 0, 255)',
})

const tab = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
const layer = () => document.querySelector<HTMLElement>(`[${GLIDE_LAYER_ATTR}]`)

let animations: { el: Element; keyframes: Keyframe[]; options: KeyframeAnimationOptions }[]
let uninstall: () => void
let enabled = true

beforeEach(() => {
	animations = []
	enabled = true
	// jsdom has no Web Animations; a stand-in that never finishes on its own.
	Element.prototype.animate = function (this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
		animations.push({ el: this, keyframes, options })
		return { cancel: vi.fn(), finished: new Promise(() => {}) } as unknown as Animation
	} as typeof Element.prototype.animate
	uninstall = installFocusGlide(document, { enabled: () => enabled })
})

afterEach(() => {
	uninstall()
	document.body.innerHTML = ''
})

describe('pieceTransforms', () => {
	it('moves the corners and stretches the sides along their length only', () => {
		const t = pieceTransforms({ x: 10, y: 20, w: 100, h: 40 }, 8, 2)
		expect(t[0]).toBe('translate(10px, 20px)')
		expect(t[3]).toBe('translate(102px, 52px)')
		expect(t[4]).toBe('translate(18px, 20px) scale(84, 1)')
		expect(t[5]).toBe('translate(18px, 58px) scale(84, 1)')
		expect(t[6]).toBe('translate(10px, 28px) scale(1, 24)')
		expect(t[7]).toBe('translate(108px, 28px) scale(1, 24)')
	})

	it('measures the gap between two boxes', () => {
		expect(gapBetween({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 })).toBe(0)
		expect(gapBetween({ x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 40, w: 10, h: 10 })).toBe(30)
	})
})

describe('installFocusGlide', () => {
	it('glides from the old ring to the new one after Tab, hiding the new outline meanwhile', () => {
		const r = region()
		const a = button(r, { left: 0, top: 0, width: 100, height: 28 })
		const b = button(r, { left: 0, top: 44, width: 100, height: 28 })
		a.focus()
		tab()
		b.focus()
		expect(layer()?.children).toHaveLength(8)
		expect(b.hasAttribute(GLIDING_ATTR)).toBe(true)
		expect(animations).toHaveLength(8)
		// Top side: from a's ring (grown by 4px; corners 6 + 4) to b's, compositor-only.
		expect(animations[4]!.keyframes).toEqual([
			{ transform: 'translate(6px, -4px) scale(88, 1)' },
			{ transform: 'translate(6px, 40px) scale(88, 1)' },
		])
		expect(animations[4]!.options).toMatchObject({ duration: 120, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' })
	})

	it('jumps after a pointer press, move or wheel', () => {
		for (const type of ['pointerdown', 'pointermove', 'wheel']) {
			const r = region()
			const a = button(r, { left: 0, top: 0, width: 100, height: 28 })
			const b = button(r, { left: 0, top: 44, width: 100, height: 28 })
			a.focus()
			tab()
			document.dispatchEvent(new Event(type, { bubbles: true }))
			b.focus()
			expect(layer(), type).toBeNull()
			r.remove()
		}
	})

	it('jumps without a navigation key', () => {
		const r = region()
		const a = button(r, { left: 0, top: 0, width: 100, height: 28 })
		const b = button(r, { left: 0, top: 44, width: 100, height: 28 })
		a.focus()
		b.focus()
		expect(layer()).toBeNull()
	})

	it('never leaves its region (a menu, a switcher)', () => {
		const one = region({ role: 'menu' })
		const two = region({ role: 'menu' })
		const a = button(one, { left: 0, top: 0, width: 100, height: 28 })
		const b = button(two, { left: 0, top: 44, width: 100, height: 28 })
		a.focus()
		tab()
		b.focus()
		expect(layer()).toBeNull()
	})

	it('jumps when the flourish is off, under reduced motion (0ms) and inside a list the wheel took over', () => {
		const r = region()
		const a = button(r, { left: 0, top: 0, width: 100, height: 28 })
		const b = button(r, { left: 0, top: 44, width: 100, height: 28 })
		enabled = false
		a.focus()
		tab()
		b.focus()
		expect(layer()).toBeNull()

		enabled = true
		for (const el of [a, b]) el.style.setProperty('--parasol-duration-fast', '0ms')
		tab()
		a.focus()
		expect(layer()).toBeNull()

		for (const el of [a, b]) el.style.setProperty('--parasol-duration-fast', '120ms')
		r.setAttribute('data-pointer-idle', 'scroll')
		tab()
		b.focus()
		expect(layer()).toBeNull()
	})

	it('never crosses a scroll container, but a box that only clips (a value cell) is no barrier', () => {
		const r = region()
		place(r, { left: 0, top: 0, width: 400, height: 400 })
		const scroller = document.createElement('div')
		scroller.style.overflowY = 'auto'
		place(scroller, { left: 0, top: 40, width: 400, height: 200 })
		r.appendChild(scroller)
		const cell = document.createElement('div')
		cell.style.overflowX = 'hidden'
		cell.style.overflowY = 'hidden'
		scroller.appendChild(cell)
		const outside = button(r, { left: 0, top: 0, width: 100, height: 28 })
		const name = button(scroller, { left: 10, top: 60, width: 100, height: 28 })
		const value = button(cell, { left: 120, top: 60, width: 100, height: 28 })
		outside.focus()
		tab()
		name.focus()
		expect(layer()).toBeNull()
		tab()
		value.focus()
		expect(layer()).not.toBeNull()
	})

	it('jumps between far-apart controls', () => {
		const r = region()
		const a = button(r, { left: 0, top: 0, width: 100, height: 28 })
		const b = button(r, { left: 0, top: 600, width: 100, height: 28 })
		a.focus()
		tab()
		b.focus()
		expect(layer()).toBeNull()
	})

	it('places the ring in the scaled card in layout px (fixedFrameOf)', () => {
		const card = document.createElement('div')
		card.className = 'parasol-popup-scale'
		card.style.transform = 'scale(1.25)'
		place(card, { left: 100, top: 50, width: 500, height: 500 })
		Object.defineProperty(card, 'offsetWidth', { value: 400 })
		document.body.appendChild(card)
		const r = region()
		card.appendChild(r)
		r.dataset.duration = '120ms'
		// Screen rects at 125%: 4 layout px of reach is 5 screen px.
		const a = button(r, { left: 110, top: 60, width: 125, height: 35 })
		const b = button(r, { left: 110, top: 115, width: 125, height: 35 })
		a.focus()
		tab()
		b.focus()
		expect(layer()?.parentElement).toBe(card)
		// b's ring on screen: (105, 110), 135 × 45 → layout (4, 48), 108 × 36; corner 10 (6 + 4).
		expect(animations[0]!.keyframes[1]).toEqual({ transform: 'translate(4px, 48px)' })
		expect(animations[4]!.keyframes[1]).toEqual({ transform: 'translate(14px, 48px) scale(88, 1)' })
	})
})
