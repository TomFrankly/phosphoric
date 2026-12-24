/**
 * What the case's shader needs to know about the controls: where each is, how it is set, and what is printed
 * on the plastic. The elements themselves are only felt, not seen; they are measured here and drawn there.
 */
import { AMOUNTS, type Knobs, PHOSPHORS } from './knobs'

export const LABELS = "600 11px 'IBM Plex Sans Condensed'"
const BADGE = "900 20px Orbitron"
export const MOST_KNOBS = 7

export type Plan = {
	/** The strip the controls are on: left, top, width, height. */
	chin: number[]
	badge: number[]
	bank: number[]
	power: number[]
	/** Left, top, width and height of each. */
	caps: number[]
	/** Middle, radius and turn of each. One that doesn't show has no radius. */
	knobs: number[]
	pressed: number
	on: number
}

const box = (el: Element) => {
	const { left, top, width, height } = el.getBoundingClientRect()
	return [left, top, width, height]
}

export function measure(chin: HTMLElement, knobs: Knobs, on: boolean): Plan {
	const dials = [...chin.querySelectorAll<HTMLElement>('.knob')].flatMap((el) => {
		const [x, y, w, h] = box(el)
		const turn = ((-135 + knobs[el.dataset.name as (typeof AMOUNTS)[number]] * 270) * Math.PI) / 180
		return [x + w / 2, y + h / 2, w / 2, turn]
	})
	return {
		chin: box(chin),
		badge: box(chin.querySelector('.badge')!),
		bank: box(chin.querySelector('.bank')!),
		power: box(chin.querySelector('.power')!),
		caps: [...chin.querySelectorAll('.cap')].flatMap(box),
		knobs: Array.from({ length: MOST_KNOBS * 4 }, (_, i) => dials[i] ?? 0),
		pressed: PHOSPHORS.indexOf(knobs.phosphor),
		on: on ? 1 : 0,
	}
}

/** The printing: dark ink in red, orange ink in green. The shader mixes the inks. */
export function print(chin: HTMLElement, scale: number): HTMLCanvasElement {
	const [left, top, width, height] = box(chin)
	const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) })
	const ctx = canvas.getContext('2d')!
	ctx.fillStyle = '#000'
	ctx.fillRect(0, 0, canvas.width, canvas.height)
	ctx.scale(scale, scale)
	ctx.translate(-left, -top)
	ctx.textBaseline = 'alphabetic'
	ctx.lineJoin = 'round'
	const write = (el: Element, ink: (text: string) => void) => {
		const [x, y, w, h] = box(el)
		if (!w) return
		const style = getComputedStyle(el)
		ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
		const text = style.textTransform === 'uppercase' ? el.textContent!.toUpperCase() : el.textContent!
		const m = ctx.measureText(text)
		// Every label sits on the same line, whatever its letters.
		const tall = ctx.measureText('H').actualBoundingBoxAscent
		ctx.save()
		// As wide as the browser set it, letter spacing and all.
		ctx.translate(x, y + h / 2 + tall / 2)
		ctx.scale(w / m.width, 1)
		ink(text)
		ctx.restore()
	}
	const dark = (text: string) => {
		ctx.fillStyle = '#f00'
		ctx.fillText(text, 0, 0)
	}
	for (const el of chin.querySelectorAll('.label, .line')) write(el, dark)
	write(chin.querySelector('.name')!, (label) => {
		// This face strikes through its zero, and its O is the same shape without.
		const text = label.replaceAll('0', 'O')
		const size = parseFloat(ctx.font.match(/([\d.]+)px/)![1])
		ctx.strokeStyle = '#f00'
		ctx.lineWidth = size * 0.12
		ctx.strokeText(text, 0, 0)
		ctx.fillStyle = '#0f0'
		ctx.fillText(text, 0, 0)
	})
	return canvas
}

export const inked = () => Promise.all([LABELS, BADGE].map((font) => document.fonts.load(font)))
