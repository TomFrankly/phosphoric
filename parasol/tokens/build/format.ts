/**
 * DTCG values → CSS text and React Native values.
 *
 * Accepted per `$type` (2025.10 shapes first, the older string forms for convenience):
 * - color: `{ colorSpace, components, alpha?, hex? }`, or a string. A hex string is parsed; any
 *   other string (`color-mix(…)`) passes through to CSS as written.
 * - dimension: `{ value, unit: "px" | "rem" }` or `"4px"`. duration: `{ value, unit: "ms" | "s" }` or `"120ms"`.
 * - cubicBezier: `[x1, y1, x2, y2]` (`[0, 0, 1, 1]` is written `linear`).
 * - number, fontWeight, fontFamily (string or list), shadow (one or a list), transition.
 * - shadow and gradient also take CSS text as written (`none`, or layers built from `var()`s, as
 *   tactility's slots are). gradient: DTCG's stops `[{ color, position }]` (position 0–1), drawn
 *   top to bottom, or CSS text (`linear-gradient(…)`, `none`).
 * - filter: CSS text for `filter` / `backdrop-filter` (`blur(8px)`, `none`), not in DTCG yet.
 *
 * Composite values may hold refs; `RefFormat` decides what a ref becomes (`var(--x)` or the
 * target's own text).
 */
import { refPath } from './refs'
import { TokenError } from './types'

/** 4 decimals at most, no trailing zeros, no `-0`. */
export function num(n: number, digits = 4): string {
	const r = Number(n.toFixed(digits))
	return String(Object.is(r, -0) ? 0 : r)
}

/** What a ref inside a value is written as. `type` is the type expected at that spot. */
export type RefFormat = (path: string, type: string) => string

interface Color {
	colorSpace: string
	components: (number | 'none')[]
	alpha?: number
	hex?: string
}

const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i

function parseHex(hex: string): Color {
	let h = hex.slice(1).toLowerCase()
	if (h.length <= 4) h = [...h].map((c) => c + c).join('')
	const n = (i: number) => parseInt(h.slice(i, i + 2), 16)
	const alpha = h.length === 8 ? n(6) / 255 : 1
	return { colorSpace: 'srgb', components: [n(0) / 255, n(2) / 255, n(4) / 255], alpha, hex: `#${h.slice(0, 6)}` }
}

function asColor(v: unknown, where: string): Color | string {
	if (typeof v === 'string') return HEX.test(v) ? parseHex(v) : v
	if (typeof v === 'object' && v !== null && 'colorSpace' in v && Array.isArray((v as Color).components)) return v as Color
	throw new TokenError(`${where}: not a colour: ${JSON.stringify(v)}`)
}

const byte = (c: number | 'none') => (c === 'none' ? 0 : Math.round(Math.min(1, Math.max(0, c)) * 255))
const hex2 = (c: number | 'none') => byte(c).toString(16).padStart(2, '0')
const comp = (c: number | 'none') => (c === 'none' ? 'none' : num(c))
const opaque = (c: Color) => c.alpha === undefined || c.alpha >= 1

function colorCss(v: unknown, where: string): string {
	const c = asColor(v, where)
	if (typeof c === 'string') return c
	const a = opaque(c) ? '' : ` / ${num(c.alpha, 3)}`
	const [x, y, z] = c.components
	switch (c.colorSpace) {
		case 'srgb':
			if (opaque(c)) return (c.hex ?? `#${c.components.map(hex2).join('')}`).toLowerCase()
			return `rgb(${byte(x)} ${byte(y)} ${byte(z)}${a})`
		case 'hsl':
		case 'hwb':
			return `${c.colorSpace}(${comp(x)} ${comp(y)}% ${comp(z)}%${a})`
		case 'lab':
		case 'lch':
		case 'oklab':
		case 'oklch':
			return `${c.colorSpace}(${comp(x)} ${comp(y)} ${comp(z)}${a})`
		default:
			return `color(${c.colorSpace} ${comp(x)} ${comp(y)} ${comp(z)}${a})`
	}
}

/** An hsl colour as srgb (CSS Color 4's hslToRgb), for React Native and the page-side palettes. */
function hslToSrgb(c: Color): Color {
	const [h, s, l] = c.components.map((v) => (v === 'none' ? 0 : v)) as number[]
	const sat = s / 100
	const light = l / 100
	const f = (n: number) => {
		const k = (n + h / 30) % 12
		return light - sat * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
	}
	return { colorSpace: 'srgb', components: [f(0), f(8), f(4)], alpha: c.alpha }
}

function colorNative(v: unknown, where: string): string {
	const c = asColor(v, where)
	if (typeof c === 'string') return c
	if (c.colorSpace === 'hsl') return colorNative(hslToSrgb(c), where)
	if (c.colorSpace !== 'srgb') throw new TokenError(`${where}: React Native needs an srgb or hsl colour, not ${c.colorSpace}`)
	if (opaque(c)) return colorCss(c, where)
	const [x, y, z] = c.components
	return `rgba(${byte(x)}, ${byte(y)}, ${byte(z)}, ${num(c.alpha, 3)})`
}

function unitValue(v: unknown, units: string[], where: string): { value: number; unit: string } {
	if (typeof v === 'number' && v === 0) return { value: 0, unit: units[0] }
	if (typeof v === 'string') {
		const m = /^(-?[\d.]+)([a-z]+)$/.exec(v.trim())
		if (m && units.includes(m[2])) return { value: Number(m[1]), unit: m[2] }
	}
	if (typeof v === 'object' && v !== null) {
		const { value, unit } = v as { value: unknown; unit: unknown }
		if (typeof value === 'number' && typeof unit === 'string' && units.includes(unit)) return { value, unit }
	}
	throw new TokenError(`${where}: expected { value, unit } with unit ${units.join(' or ')}, got ${JSON.stringify(v)}`)
}

export function durationMs(v: unknown, where: string): number {
	const d = unitValue(v, ['ms', 's'], where)
	return d.unit === 's' ? d.value * 1000 : d.value
}

export function bezier(v: unknown, where: string): [number, number, number, number] {
	if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => typeof n === 'number')) {
		throw new TokenError(`${where}: a cubicBezier is [x1, y1, x2, y2], got ${JSON.stringify(v)}`)
	}
	if (v[0] < 0 || v[0] > 1 || v[2] < 0 || v[2] > 1) throw new TokenError(`${where}: cubicBezier x values must be 0–1`)
	return v as [number, number, number, number]
}

const GENERIC_FONTS = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded', 'emoji', 'math', 'fangsong', '-apple-system', 'BlinkMacSystemFont'])
const fontName = (f: string) => (GENERIC_FONTS.has(f) || /^[a-zA-Z-]+$/.test(f) ? f : `'${f.replace(/'/g, "\\'")}'`)

/** CSS text for a value of `type`. Refs anywhere inside go through `ref`. */
export function formatCss(type: string, value: unknown, where: string, ref: RefFormat): string {
	const p = refPath(value)
	if (p !== undefined) return ref(p, type)
	const sub = (t: string, v: unknown) => formatCss(t, v, where, ref)
	switch (type) {
		case 'color':
			return colorCss(value, where)
		case 'dimension': {
			const d = unitValue(value, ['px', 'rem'], where)
			return `${num(d.value)}${d.unit}`
		}
		case 'duration':
			return `${num(durationMs(value, where))}ms`
		case 'cubicBezier': {
			const b = bezier(value, where)
			return b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 1 ? 'linear' : `cubic-bezier(${b.map((n) => num(n)).join(', ')})`
		}
		case 'number':
		case 'fontWeight':
			if (typeof value !== 'number' && typeof value !== 'string') throw new TokenError(`${where}: expected a ${type}`)
			return typeof value === 'number' ? num(value) : value
		case 'fontFamily':
			if (typeof value === 'string') return fontName(value)
			if (Array.isArray(value)) return value.map((f) => (refPath(f) ? sub('fontFamily', f) : fontName(String(f)))).join(', ')
			throw new TokenError(`${where}: a fontFamily is a string or a list`)
		case 'shadow': {
			const list = Array.isArray(value) ? value : [value]
			return list
				.map((s) => {
					if (refPath(s)) return sub('shadow', s)
					if (typeof s === 'string') return s
					const o = s as Record<string, unknown>
					const parts = [sub('dimension', o.offsetX), sub('dimension', o.offsetY), sub('dimension', o.blur ?? 0), sub('dimension', o.spread ?? 0), sub('color', o.color)]
					return (o.inset ? 'inset ' : '') + parts.join(' ')
				})
				.join(', ')
		}
		case 'gradient': {
			if (typeof value === 'string') return value
			if (!Array.isArray(value) || !value.length) throw new TokenError(`${where}: a gradient is CSS text or a list of { color, position } stops`)
			const stops = value.map((stop) => {
				const o = stop as Record<string, unknown>
				if (typeof o?.position !== 'number' || o.position < 0 || o.position > 1) throw new TokenError(`${where}: a gradient stop's position is a number 0–1`)
				return `${sub('color', o.color)} ${num(o.position * 100)}%`
			})
			return `linear-gradient(to bottom, ${stops.join(', ')})`
		}
		case 'filter':
			if (typeof value !== 'string' || !value.trim()) throw new TokenError(`${where}: a filter is CSS text (blur(8px), none)`)
			return value
		case 'transition': {
			const o = value as Record<string, unknown>
			return `${sub('duration', o.duration)} ${sub('cubicBezier', o.timingFunction)} ${sub('duration', o.delay ?? { value: 0, unit: 'ms' })}`
		}
		default:
			throw new TokenError(`${where}: $type ${type} isn't supported by this generator yet`)
	}
}

/** Fully resolved CSS text (no refs left in `value`). */
export const cssOf = (type: string, value: unknown, where: string) =>
	formatCss(type, value, where, (p) => {
		throw new TokenError(`${where}: unresolved ref {${p}}`)
	})

/** A React Native value: colours as strings, dimensions in px, durations in ms, beziers as arrays. */
export function nativeOf(type: string, value: unknown, where: string, remPx = 16): unknown {
	switch (type) {
		case 'color':
			return colorNative(value, where)
		case 'dimension': {
			const d = unitValue(value, ['px', 'rem'], where)
			return d.unit === 'rem' ? d.value * remPx : d.value
		}
		case 'duration':
			return durationMs(value, where)
		case 'cubicBezier':
			return bezier(value, where)
		case 'number':
		case 'fontWeight':
			return value
		case 'fontFamily':
			return Array.isArray(value) ? value[0] : value
		default:
			throw new TokenError(`${where}: $type ${type} has no React Native form yet`)
	}
}
