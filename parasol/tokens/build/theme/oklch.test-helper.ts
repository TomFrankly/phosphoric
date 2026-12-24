/**
 * sRGB ↔ OKLCH for the UI Lab customizer (Björn Ottosson's OKLab matrices).
 * The primary knob generates its color in OKLCH; the neutral tint knob reads
 * the stylesheet greys' lightness from here.
 */

export type Oklch = { l: number; c: number; h: number }
export type Rgb = { r: number; g: number; b: number }

const toLinear = (c: number) =>
	c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
const toGamma = (c: number) =>
	c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055

/** `#rgb` / `#rrggbb` → 0..1 channels; null for anything else. */
export function parseHex(value: string): Rgb | null {
	const hex = value.trim().replace(/^#/, '')
	if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return null
	const full =
		hex.length === 3 ?
			hex
				.split('')
				.map((ch) => ch + ch)
				.join('')
		:	hex
	return {
		r: parseInt(full.slice(0, 2), 16) / 255,
		g: parseInt(full.slice(2, 4), 16) / 255,
		b: parseInt(full.slice(4, 6), 16) / 255,
	}
}

/** `hsl(0, 0%, 85%)` (any hue, 0 saturation only) → a grey. */
export function parseGreyHsl(value: string): Rgb | null {
	const match = /^hsl\(\s*[\d.]+\s*,?\s*0%\s*,?\s*([\d.]+)%\s*\)$/i.exec(
		value.trim(),
	)
	if (!match) return null
	const v = Number(match[1]) / 100
	return { r: v, g: v, b: v }
}

export function rgbToOklch({ r, g, b }: Rgb): Oklch {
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

/** OKLCH → sRGB, clamped to the gamut (no gamut mapping beyond the clamp). */
export function oklchToRgb({ l, c, h }: Oklch): Rgb {
	const rad = (h * Math.PI) / 180
	const A = c * Math.cos(rad)
	const B = c * Math.sin(rad)
	const l_ = (l + 0.3963377774 * A + 0.2158037573 * B) ** 3
	const m_ = (l - 0.1055613458 * A - 0.0638541728 * B) ** 3
	const s_ = (l - 0.0894841775 * A - 1.291485548 * B) ** 3
	const clamp = (v: number) => Math.min(1, Math.max(0, v))
	return {
		r: clamp(
			toGamma(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
		),
		g: clamp(
			toGamma(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
		),
		b: clamp(
			toGamma(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_),
		),
	}
}

export function rgbToHex({ r, g, b }: Rgb): string {
	return `#${[r, g, b]
		.map((v) =>
			Math.round(v * 255)
				.toString(16)
				.padStart(2, '0'),
		)
		.join('')}`
}

const round = (value: number, places: number) => {
	const f = 10 ** places
	return Math.round(value * f) / f
}

/** `oklch(54.4% 0.171 259.4)`: lightness as a percentage, the way CSS writes it. */
export function formatOklch({ l, c, h }: Oklch): string {
	const L = round(Math.min(1, Math.max(0, l)) * 100, 1)
	const C = round(Math.max(0, c), 3)
	const H = round(((h % 360) + 360) % 360, 1)
	return `oklch(${L}% ${C} ${H})`
}

/** WCAG relative luminance of an sRGB color. */
export function luminance({ r, g, b }: Rgb): number {
	return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

export function contrast(a: Rgb, b: Rgb): number {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
	return (hi + 0.05) / (lo + 0.05)
}
