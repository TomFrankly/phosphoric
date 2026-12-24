/**
 * A small CSS cascade for the colour golden test: which value each custom property computes to on
 * the root element, for a given set of root classes (`light-mode`, or `dark-mode parasol-dark`).
 *
 * It models what the token stylesheets use and nothing more: plain rules whose selectors can match
 * the root element (`:root`, `.cls`, `:root.cls`, `:where()`, `:is()`, `:not()`), Tailwind's
 * `@theme` (its own layer, on :root) and `@layer`. Rules inside `@media`, `@supports` and
 * `@theme inline` are skipped, and so is any selector with a combinator or an attribute, since it
 * can't match the root. Imported only by *.test.ts. Pure TS (rule R1): the test reads the files.
 */

export interface Decl {
	name: string
	value: string
	/** 0 Tailwind's theme layer, 1 `@layer base` (and other layers), 2 unlayered. */
	layer: number
	selectors: string[]
	order: number
}

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** Index of the `}` closing the `{` at `open`. */
function closing(css: string, open: number): number {
	let depth = 0
	for (let i = open; i < css.length; i++) {
		if (css[i] === '{') depth++
		else if (css[i] === '}' && --depth === 0) return i
	}
	throw new Error('unbalanced braces')
}

/** Splits on `sep` outside parentheses. */
function splitTop(text: string, sep: string): string[] {
	const out: string[] = []
	let depth = 0
	let start = 0
	for (let i = 0; i < text.length; i++) {
		const c = text[i]
		if (c === '(') depth++
		else if (c === ')') depth--
		else if (c === sep && depth === 0) {
			out.push(text.slice(start, i))
			start = i + 1
		}
	}
	out.push(text.slice(start))
	return out.map((s) => s.trim()).filter(Boolean)
}

/** Every custom property declaration in `css`, in source order. `order` continues from `start`. */
export function parseCss(css: string, start = 0): Decl[] {
	const out: Decl[] = []
	let order = start
	const walk = (text: string, layer: number) => {
		let i = 0
		while (i < text.length) {
			const brace = text.indexOf('{', i)
			const semi = text.indexOf(';', i)
			if (brace === -1) break
			if (semi !== -1 && semi < brace) {
				i = semi + 1 // @import, @source, @custom-variant …
				continue
			}
			const prelude = text.slice(i, brace).trim()
			const end = closing(text, brace)
			const body = text.slice(brace + 1, end)
			i = end + 1
			if (prelude.startsWith('@')) {
				if (/^@theme\s+inline\b/.test(prelude)) continue
				if (/^@theme\b/.test(prelude)) decls(body, [':root'], 0)
				else if (/^@layer\b/.test(prelude)) walk(body, 1)
				continue // @media, @supports, @keyframes
			}
			decls(body.replace(/[^;{}]*\{[^{}]*\}/g, ''), splitTop(prelude, ','), layer)
		}
	}
	const decls = (body: string, selectors: string[], layer: number) => {
		for (const d of splitTop(body, ';')) {
			const m = /^(--[\w-]+)\s*:\s*([\s\S]*)$/.exec(d)
			if (m) out.push({ name: m[1], value: m[2].replace(/\s+/g, ' ').trim(), layer, selectors, order: order++ })
		}
	}
	walk(stripComments(css), 2)
	return out
}

type Spec = [number, number, number]
const add = (a: Spec, b: Spec): Spec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const cmp = (a: Spec, b: Spec) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

/** Whether one selector matches the root element with `classes`, and its specificity. */
export function matchRoot(selector: string, classes: Set<string>): Spec | undefined {
	let spec: Spec = [0, 0, 0]
	let s = selector.trim()
	while (s.length) {
		let m: RegExpExecArray | null
		if ((m = /^:root/.exec(s)) || (m = /^html(?![\w-])/.exec(s))) {
			spec = add(spec, m[0] === 'html' ? [0, 0, 1] : [0, 1, 0])
		} else if ((m = /^\.([\w-]+)/.exec(s))) {
			if (!classes.has(m[1])) return undefined
			spec = add(spec, [0, 1, 0])
		} else if ((m = /^:(where|is|not)\(/.exec(s))) {
			let depth = 0
			let end = m[0].length - 1
			for (; end < s.length; end++) {
				if (s[end] === '(') depth++
				else if (s[end] === ')' && --depth === 0) break
			}
			const inner = splitTop(s.slice(m[0].length, end), ',').map((x) => matchRoot(x, classes))
			const hits = inner.filter((x): x is Spec => x !== undefined)
			if (m[1] === 'not') {
				if (hits.length) return undefined
				// :not(x) adds its argument's specificity whether or not it matches; matching nothing, use the parse of x as a class list
				spec = add(spec, [0, 1, 0])
			} else {
				if (!hits.length) return undefined
				if (m[1] === 'is') spec = add(spec, hits.reduce((a, b) => (cmp(a, b) >= 0 ? a : b)))
			}
			s = s.slice(end + 1)
			continue
		} else return undefined // combinators, attributes, pseudo-elements, :host
		s = s.slice(m[0].length)
	}
	return spec
}

/** The winning declaration of every custom property on the root element. */
export function cascade(decls: Decl[], classes: Iterable<string>): Map<string, Decl> {
	const set = new Set(classes)
	const best = new Map<string, { d: Decl; spec: Spec }>()
	for (const d of decls) {
		const specs = d.selectors.map((s) => matchRoot(s, set)).filter((x): x is Spec => x !== undefined)
		if (!specs.length) continue
		const spec = specs.reduce((a, b) => (cmp(a, b) >= 0 ? a : b))
		const prev = best.get(d.name)
		if (!prev || d.layer > prev.d.layer || (d.layer === prev.d.layer && cmp(spec, prev.spec) >= 0)) best.set(d.name, { d, spec })
	}
	return new Map([...best].map(([k, v]) => [k, v.d]))
}

/**
 * `name`'s computed value with every `var()` substituted. A `var()` of a property that isn't
 * declared takes its fallback, or stays as written (Tailwind's own `--color-red-500`); undefined
 * means the property itself isn't declared or its value is invalid at computed time (a cycle).
 */
export function computed(map: Map<string, Decl>, name: string, stack: string[] = []): string | undefined {
	const d = map.get(name)
	if (!d) return undefined
	if (stack.includes(name)) return undefined
	return substitute(map, d.value, [...stack, name])
}

function substitute(map: Map<string, Decl>, value: string, stack: string[]): string | undefined {
	let out = ''
	let i = 0
	while (i < value.length) {
		const at = value.indexOf('var(', i)
		if (at === -1) {
			out += value.slice(i)
			break
		}
		out += value.slice(i, at)
		let depth = 0
		let end = at + 3
		for (; end < value.length; end++) {
			if (value[end] === '(') depth++
			else if (value[end] === ')' && --depth === 0) break
		}
		const [ref, ...rest] = splitTop(value.slice(at + 4, end), ',')
		const fallback = rest.length ? value.slice(at + 4, end).slice(value.slice(at + 4, end).indexOf(',') + 1).trim() : undefined
		let sub: string | undefined
		if (map.has(ref)) sub = computed(map, ref, stack)
		else sub = fallback !== undefined ? substitute(map, fallback, stack) : `var(${ref})`
		if (sub === undefined) return undefined
		out += sub
		i = end + 1
	}
	return out
}

const round = (n: number, d = 1) => Number(n.toFixed(d))

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
	s /= 100
	l /= 100
	const k = (n: number) => (n + h / 30) % 12
	const a = s * Math.min(l, 1 - l)
	const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
	return [f(0) * 255, f(8) * 255, f(4) * 255]
}

const alphaOf = (a: string | undefined) => (a === undefined ? 1 : a.endsWith('%') ? parseFloat(a) / 100 : parseFloat(a))

/** One colour literal as `rgb(r g b / a)`: channels to 0.1, alpha to 1/255 (what gets painted). */
function canonical(r: number, g: number, b: number, a: number): string {
	return `rgb(${round(r)} ${round(g)} ${round(b)} / ${Math.round(a * 255)})`
}

const COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\([^()]*\)|\b(?:transparent|white|black)\b/g

function literal(c: string): string {
	const lower = c.toLowerCase()
	if (lower === 'transparent') return canonical(0, 0, 0, 0)
	if (lower === 'white') return canonical(255, 255, 255, 1)
	if (lower === 'black') return canonical(0, 0, 0, 1)
	if (lower.startsWith('#')) {
		let h = lower.slice(1)
		if (![3, 4, 6, 8].includes(h.length)) return lower
		if (h.length <= 4) h = [...h].map((x) => x + x).join('')
		const n = (i: number) => parseInt(h.slice(i, i + 2), 16)
		return canonical(n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1)
	}
	const m = /^(rgba?|hsla?)\(([^()]*)\)$/.exec(lower)
	const parts = m[2].includes(',') ? m[2].split(',').map((x) => x.trim()) : m[2].replace('/', ' / ').split(/\s+/).filter((x) => x && x !== '/')
	if (parts.length < 3 || parts.slice(0, 3).some((p) => Number.isNaN(parseFloat(p)))) return lower
	const a = alphaOf(parts[3])
	if (m[1].startsWith('rgb')) {
		const ch = (p: string) => (p.endsWith('%') ? (parseFloat(p) * 255) / 100 : parseFloat(p))
		return canonical(ch(parts[0]), ch(parts[1]), ch(parts[2]), a)
	}
	return canonical(...hslToRgb(parseFloat(parts[0]), parseFloat(parts[1]), parseFloat(parts[2])), a)
}

/** A computed value with its colours made comparable: hex, rgb() and hsl() all as one `rgb()` form. */
export function normalize(value: string | undefined): string | undefined {
	if (value === undefined) return undefined
	return value.replace(COLOR, literal).replace(/\s*,\s*/g, ', ').replace(/\s+/g, ' ').trim()
}

/** Root classes per theme context the golden test checks. */
export const CONTEXTS: Record<string, string[]> = {
	light: ['light-mode'],
	dark: ['dark-mode', 'parasol-dark'],
	/** The reader and annotator pages: only the mode class on the root. */
	'dark-mode-only': ['dark-mode'],
	/** Sepia (t077), a light theme: the popup's container keeps .light-mode and adds .sepia-mode; the page root gets .parasol-sepia. */
	sepia: ['light-mode', 'sepia-mode', 'parasol-sepia'],
	/** The reader page in sepia: its own class next to the mode class. */
	'reader-sepia': ['light-mode', 'reader-sepia'],
}

/** A stylesheet for `resolveAll`, optionally without its declarations of some names. */
export type Sheet = string | { css: string; omit: Set<string> }

/** Stylesheets in load order → each context's normalized values for `names`. */
export function resolveAll(sheets: Sheet[], names: string[]): Record<string, Record<string, string | null>> {
	let order = 0
	const decls: Decl[] = []
	for (const sheet of sheets) {
		const d = parseCss(typeof sheet === 'string' ? sheet : sheet.css, order)
		order += d.length
		decls.push(...(typeof sheet === 'string' ? d : d.filter((x) => !sheet.omit.has(x.name))))
	}
	const out: Record<string, Record<string, string | null>> = {}
	for (const [ctx, classes] of Object.entries(CONTEXTS)) {
		const map = cascade(decls, classes)
		out[ctx] = Object.fromEntries(names.map((n) => [n, normalize(computed(map, n)) ?? null]))
	}
	return out
}
