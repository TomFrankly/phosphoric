/**
 * Easing curves as CSS's cubic-bezier: four numbers, the two handles (x1, y1) and (x2, y2) of a
 * curve from (0, 0) to (1, 1). x is time and stays within 0 to 1; y is progress and may overshoot
 * (a back ease). `cubicBezier(curve)` turns one into an ease function for code: time in, progress out.
 */
export type Bezier = [number, number, number, number]

export const CURVE_PRESETS: readonly { name: string; value: Bezier }[] = [
	{ name: 'Linear', value: [0, 0, 1, 1] },
	{ name: 'Ease', value: [0.25, 0.1, 0.25, 1] },
	{ name: 'Ease in', value: [0.42, 0, 1, 1] },
	{ name: 'Ease out', value: [0, 0, 0.58, 1] },
	{ name: 'Ease in-out', value: [0.42, 0, 0.58, 1] },
	{ name: 'Back in', value: [0.36, 0, 0.66, -0.56] },
	{ name: 'Back out', value: [0.34, 1.56, 0.64, 1] },
	{ name: 'Back in-out', value: [0.68, -0.6, 0.32, 1.6] },
]

/** The preset with exactly these numbers, if there is one. */
export const presetOf = (c: Bezier) => CURVE_PRESETS.find((p) => p.value.every((v, i) => v === c[i]))

/** One coordinate of the curve at parameter s, from its two handle coordinates. */
const at = (a: number, b: number, s: number) => 3 * a * (1 - s) ** 2 * s + 3 * b * (1 - s) * s ** 2 + s ** 3
const slope = (a: number, b: number, s: number) => 3 * a * (1 - s) ** 2 + 6 * (b - a) * (1 - s) * s + 3 * (1 - b) * s ** 2

/** The curve's parameter where its x is `x` (Newton's method, then halving if that stalls). */
function paramAt(x1: number, x2: number, x: number) {
	let s = x
	for (let i = 0; i < 8; i++) {
		const err = at(x1, x2, s) - x
		if (Math.abs(err) < 1e-6) return s
		const d = slope(x1, x2, s)
		if (Math.abs(d) < 1e-6) break
		s -= err / d
	}
	let lo = 0
	let hi = 1
	s = x
	for (let i = 0; i < 40; i++) {
		const v = at(x1, x2, s)
		if (Math.abs(v - x) < 1e-6) break
		if (v < x) lo = s
		else hi = s
		s = (lo + hi) / 2
	}
	return s
}

/** An ease function: time from 0 to 1 in, progress out (0 at the start, 1 at the end). */
export function cubicBezier([x1, y1, x2, y2]: Bezier): (t: number) => number {
	return (t) => {
		if (t <= 0) return 0
		if (t >= 1) return 1
		return at(y1, y2, paramAt(x1, x2, t))
	}
}

/** The curve as a CSS timing function. */
export const cssBezier = (c: Bezier) => `cubic-bezier(${c.map((n) => Number(n.toFixed(3))).join(', ')})`

/**
 * The progress the editor's graph shows, bottom (`lo`) to top (`hi`), as Chrome DevTools' and
 * cubic-bezier.com's editors do: the 0–1 square keeps its size, with `headroom` (a share of the
 * square) above and below it for a handle that overshoots. Only a handle past the headroom grows
 * the view (After Effects' graph editor fits its height the same way), with `pad` round it.
 */
export function curveView([, y1, , y2]: Bezier, headroom = 0.5, pad = 0.1): { lo: number; hi: number } {
	const low = Math.min(y1, y2)
	const high = Math.max(y1, y2)
	return {
		lo: low < -headroom ? low - pad : -headroom,
		hi: high > 1 + headroom ? high + pad : 1 + headroom,
	}
}
