/**
 * Colour maths for the theme generator: sRGB ↔ OKLCH, WCAG contrast, compositing and parsing.
 *
 * The same OKLab matrices as src/design-system/engine/oklch.ts (Björn Ottosson's), copied rather
 * than imported because R1 keeps packages/tokens self-contained; color.test.ts checks the two
 * agree. Unlike the engine's oklchToRgb, `fromOklch` gamut-maps by lowering chroma at fixed
 * lightness and hue, so a generated colour never shifts hue to fit sRGB.
 */

export type Rgb = { r: number; g: number; b: number }
export type Oklch = { l: number; c: number; h: number }
/** An sRGB colour with alpha, channels 0–1. */
export type Color = Rgb & { a: number }

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

export function toOklch({ r, g, b }: Rgb): Oklch {
	const R = toLinear(r)
	const G = toLinear(g)
	const B = toLinear(b)
	const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
	const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
	const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
	const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
	const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
	const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
	const c = Math.hypot(A, Bb)
	const h = c < 1e-6 ? 0 : (Math.atan2(Bb, A) * 180) / Math.PI
	return { l: L, c, h: (h + 360) % 360 }
}

/** OKLCH → linear-free sRGB channels, unclamped (may fall outside 0–1). */
function rawRgb({ l, c, h }: Oklch): Rgb {
	const rad = (h * Math.PI) / 180
	const A = c * Math.cos(rad)
	const B = c * Math.sin(rad)
	const l_ = (l + 0.3963377774 * A + 0.2158037573 * B) ** 3
	const m_ = (l - 0.1055613458 * A - 0.0638541728 * B) ** 3
	const s_ = (l - 0.0894841775 * A - 1.291485548 * B) ** 3
	return {
		r: 4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
		g: -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
		b: -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
	}
}

const inGamut = ({ r, g, b }: Rgb) => [r, g, b].every((v) => v >= -1e-4 && v <= 1 + 1e-4)

/** OKLCH → sRGB. Out of gamut, chroma drops (lightness and hue stay) until it fits. */
export function fromOklch(lch: Oklch, a = 1): Color {
	const l = clamp01(lch.l)
	let c = Math.max(0, lch.c)
	if (!inGamut(rawRgb({ l, c, h: lch.h }))) {
		let lo = 0
		let hi = c
		for (let i = 0; i < 24; i++) {
			const mid = (lo + hi) / 2
			if (inGamut(rawRgb({ l, c: mid, h: lch.h }))) lo = mid
			else hi = mid
		}
		c = lo
	}
	const lin = rawRgb({ l, c, h: lch.h })
	return { r: clamp01(toGamma(clamp01(lin.r))), g: clamp01(toGamma(clamp01(lin.g))), b: clamp01(toGamma(clamp01(lin.b))), a }
}

/** WCAG relative luminance. */
export function luminance({ r, g, b }: Rgb): number {
	return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

/** WCAG 2 contrast ratio. Alpha is ignored: composite first (`over`). */
export function contrast(x: Rgb, y: Rgb): number {
	const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p)
	return (hi + 0.05) / (lo + 0.05)
}

/** `top` at `t` (0–1) over `base`, in sRGB, the way the browser composites: an opaque result. */
export function mix(base: Rgb, top: Rgb, t: number): Color {
	return { r: base.r + (top.r - base.r) * t, g: base.g + (top.g - base.g) * t, b: base.b + (top.b - base.b) * t, a: 1 }
}

/**
 * `color-mix(in oklch, base, top t)` of two opaque colours: lightness, chroma and hue
 * interpolated, hue the shorter way round. A grey's hue is powerless, so it takes the other's (CSS
 * Color 4), and a mix of a grey toward a grey stays grey. The kit's hover fills are made this way.
 */
export function mixOklch(base: Rgb, top: Rgb, t: number): Color {
	const p = toOklch(base)
	const q = toOklch(top)
	const grey = (o: Oklch) => o.c < 1e-4
	const h1 = grey(p) ? q.h : p.h
	const h2 = grey(q) ? h1 : q.h
	let d = h2 - h1
	if (d > 180) d -= 360
	if (d < -180) d += 360
	return fromOklch({ l: p.l + (q.l - p.l) * t, c: p.c + (q.c - p.c) * t, h: (h1 + d * t + 360) % 360 })
}

/** Composite a translucent colour over an opaque one. */
export const over = (top: Color, base: Rgb): Color => mix(base, top, top.a)

/** Hex (#rgb, #rrggbb, #rrggbbaa) or rgb()/rgba(). Null for anything else (color-mix, var()). */
export function parseColor(value: string): Color | null {
	const v = value.trim().toLowerCase()
	let m = /^#([0-9a-f]{3,8})$/.exec(v)
	if (m) {
		let h = m[1]
		if (h.length === 3 || h.length === 4) h = [...h].map((ch) => ch + ch).join('')
		if (h.length !== 6 && h.length !== 8) return null
		const n = (i: number) => parseInt(h.slice(i, i + 2), 16) / 255
		return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1 }
	}
	m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(v)
	if (m) {
		const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? Number(m[4].slice(0, -1)) / 100 : Number(m[4])
		return { r: Number(m[1]) / 255, g: Number(m[2]) / 255, b: Number(m[3]) / 255, a }
	}
	return null
}

const byte = (v: number) => Math.round(clamp01(v) * 255)
const hex2 = (v: number) => byte(v).toString(16).padStart(2, '0')
const trim = (n: number) => String(Math.round(n * 1000) / 1000)

/** `#rrggbb` when opaque, else `rgba(r, g, b, a)`: the forms the hand-made theme files use. */
export function format(c: Color): string {
	if (c.a >= 1) return `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`
	return `rgba(${byte(c.r)}, ${byte(c.g)}, ${byte(c.b)}, ${trim(c.a)})`
}

/** Snap to 8-bit channels, so maths on a colour matches the file it is written to. */
export const quantize = (c: Color): Color => ({ r: byte(c.r) / 255, g: byte(c.g) / 255, b: byte(c.b) / 255, a: Math.round(c.a * 1000) / 1000 })

/** OKLab distance ×100 (a ΔE where about 2 is a just-noticeable difference). Alpha is composited over `bg`. */
export function deltaE(x: Color, y: Color, bg: Rgb): number {
	const p = toOklch(over(x, bg))
	const q = toOklch(over(y, bg))
	const ab = (o: Oklch) => [o.c * Math.cos((o.h * Math.PI) / 180), o.c * Math.sin((o.h * Math.PI) / 180)]
	const [a1, b1] = ab(p)
	const [a2, b2] = ab(q)
	return Math.hypot(p.l - q.l, a1 - a2, b1 - b2) * 100
}
