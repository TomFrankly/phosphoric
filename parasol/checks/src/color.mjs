/**
 * Colour maths for the contrast check: CSS colour text → sRGB, WCAG contrast, compositing. Plain
 * JS with no imports, so parasol-check runs with nothing installed. The same formulas as
 * packages/tokens/build/theme/color.ts (color.test.ts keeps the two agreeing).
 *
 * A colour is `{ r, g, b, a }`, channels 0–1.
 */
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
const clamp01 = (v) => Math.min(1, Math.max(0, v))

/** OKLab → sRGB, clamped (a colour outside sRGB is clipped, as a display without wide gamut shows it). */
export function fromOklab(L, A, B, a = 1) {
	const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
	const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
	const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
	return {
		r: clamp01(toGamma(clamp01(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s))),
		g: clamp01(toGamma(clamp01(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s))),
		b: clamp01(toGamma(clamp01(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s))),
		a,
	}
}
export const fromOklch = (l, c, h, a = 1) => fromOklab(l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180), a)

export function fromHsl(h, s, l, a = 1) {
	h = (((h % 360) + 360) % 360) / 360
	const q = l < 0.5 ? l * (1 + s) : l + s - l * s
	const p = 2 * l - q
	const ch = (t) => {
		t = (t + 1) % 1
		return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p
	}
	return { r: ch(h + 1 / 3), g: ch(h), b: ch(h - 1 / 3), a }
}

const NAMED = { white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', blue: '#0000ff', gray: '#808080', grey: '#808080', yellow: '#ffff00', orange: '#ffa500', purple: '#800080', pink: '#ffc0cb', silver: '#c0c0c0' }
const NUM = '[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[-+]?\\d+)?'
const FN = new RegExp(`^(rgba?|hsla?|oklch|oklab)\\(\\s*(${NUM})(%|deg)?[\\s,]+(${NUM})(%)?[\\s,]+(${NUM})(%|deg)?(?:\\s*[,/]\\s*(${NUM})(%)?)?\\s*\\)$`)

/**
 * A CSS colour with no var() left in it: hex, rgb(), hsl(), oklch(), oklab(), a few names,
 * `transparent`, and color-mix() of two of those. Null for anything else.
 */
export function parseColor(value) {
	const v = String(value).trim().toLowerCase()
	if (v === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
	if (NAMED[v]) return parseColor(NAMED[v])
	let m = /^#([0-9a-f]{3,8})$/.exec(v)
	if (m) {
		let h = m[1]
		if (h.length === 3 || h.length === 4) h = [...h].map((ch) => ch + ch).join('')
		if (h.length !== 6 && h.length !== 8) return null
		const n = (i) => parseInt(h.slice(i, i + 2), 16) / 255
		return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1 }
	}
	m = FN.exec(v)
	if (m) {
		const [x, y, z] = [Number(m[2]), Number(m[4]), Number(m[6])]
		const a = m[8] === undefined ? 1 : clamp01(Number(m[8]) / (m[9] ? 100 : 1))
		if (m[1].startsWith('rgb')) {
			const ch = (n, pct) => clamp01(pct ? n / 100 : n / 255)
			return { r: ch(x, m[3] === '%'), g: ch(y, m[5]), b: ch(z, m[7] === '%'), a }
		}
		if (m[1].startsWith('hsl')) return fromHsl(x, y / 100, z / 100, a)
		if (m[1] === 'oklch') return fromOklch(m[3] === '%' ? x / 100 : x, m[5] ? y * 0.004 : y, z, a)
		return fromOklab(m[3] === '%' ? x / 100 : x, m[5] ? y * 0.004 : y, m[7] === '%' ? z * 0.004 : z, a)
	}
	// shadcn's older themes: bare hsl channels (`222.2 84% 4.9%`), used as hsl(var(--x)).
	m = new RegExp(`^(${NUM})(?:deg)?\\s+(${NUM})%\\s+(${NUM})%$`).exec(v)
	if (m) return fromHsl(Number(m[1]), Number(m[2]) / 100, Number(m[3]) / 100)
	m = /^color-mix\(\s*in\s+[\w-]+(?:\s+[\w-]+\s+hue)?\s*,(.+)\)$/.exec(v)
	if (m) {
		const parts = splitTop(m[1])
		if (parts.length !== 2) return null
		const read = (part) => {
			const p = new RegExp(`\\s(${NUM})%$`).exec(part.trim())
			const c = parseColor(p ? part.trim().slice(0, p.index) : part)
			return c && { c, p: p ? Number(p[1]) / 100 : null }
		}
		const [x, y] = parts.map(read)
		if (!x || !y) return null
		const px = x.p ?? (y.p === null ? 0.5 : 1 - y.p)
		const py = y.p ?? 1 - px
		const sum = px + py
		if (sum <= 0) return null
		// Mixed premultiplied in sRGB; an oklab or oklch mix of two opaque colours differs a little.
		const [wx, wy] = [px / sum, py / sum]
		const a = x.c.a * wx + y.c.a * wy
		if (a === 0) return { r: 0, g: 0, b: 0, a: 0 }
		const ch = (k) => (x.c[k] * x.c.a * wx + y.c[k] * y.c.a * wy) / a
		return { r: ch('r'), g: ch('g'), b: ch('b'), a: a * Math.min(1, sum) }
	}
	return null
}

/** Split on commas that aren't inside parentheses. */
export function splitTop(text) {
	const out = []
	let depth = 0
	let from = 0
	for (let i = 0; i < text.length; i++) {
		if (text[i] === '(') depth++
		else if (text[i] === ')') depth--
		else if (text[i] === ',' && depth === 0) {
			out.push(text.slice(from, i))
			from = i + 1
		}
	}
	out.push(text.slice(from))
	return out
}

export const luminance = ({ r, g, b }) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)

/** WCAG 2 contrast ratio. Alpha is ignored: composite first (`over`). */
export function contrast(x, y) {
	const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p)
	return (hi + 0.05) / (lo + 0.05)
}

/** A translucent colour over an opaque one. */
export const over = (top, base) => ({ r: base.r + (top.r - base.r) * top.a, g: base.g + (top.g - base.g) * top.a, b: base.b + (top.b - base.b) * top.a, a: 1 })

export const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('')
