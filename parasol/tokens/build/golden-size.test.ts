// @vitest-environment node
/**
 * Golden test for t023: the size, space, radius, type, shadow and elevation tokens (and the kit's
 * control sizes) in ../tokens generate CSS that resolves to the values the hand-written
 * stylesheets gave before t024 moved them out, in light and dark.
 *
 * size.golden.json holds those values. Both sides were parsed, every var() followed and calc() /
 * min() / max() evaluated, with the UI Lab's knobs at their defaults (unset, so their fallbacks
 * apply: density 1, control steps 8, font scale 1, border width 1px). Values compare by type:
 * lengths in px (1rem = 16px), colours as rgb(r g b / a), shadows layer by layer, font stacks
 * without quotes.
 *
 * The golden file was written from src/styles/{twglobal,shadcn-theme,variables,rev_variables}.css
 * at 6c799f50, before t024 removed their token blocks. Refresh it (only when a size is meant to
 * change, and only from stylesheets that still hold the values):
 *   UPDATE_SIZE_GOLDEN=1 npx vitest run packages/tokens/build/golden-size.test.ts
 * Edited by hand on 2026-12-13, when the sizes were meant to change and no stylesheet held them: the
 * parasol-look button heights are the control scale (20 / 28 / 32 / 36), heading is 20 on a 28px
 * line at every density but large, and the older radius names (--radius_xs … xxl,
 * --parasol-button-radius-lg) are gone.
 *
 * Tests may read files outside the package (boundary.test.ts exempts them from R1).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildTokens, resolverFiles } from './index'
import type { AliasDoc, ResolverDoc } from './types'

const ROOT = resolve(__dirname, '../../..')
const TOKENS = resolve(__dirname, '../tokens')
const STYLES = [
	...['twglobal.css'].map((f) => join(ROOT, 'src/styles', f)),
	join(ROOT, 'packages/ui/styles/kit.css'),
	...['shadcn-theme.css', 'variables.css', 'rev_variables.css'].map((f) => join(ROOT, 'src/styles', f)),
]

// ---------------------------------------------------------------- CSS parsing

interface Block {
	selector: string
	at: string[]
	decls: [string, string][]
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Every block's custom-property declarations, with its selector and the at-rules around it. */
function parseCss(css: string): Block[] {
	const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
	const out: Block[] = []
	const stack: Block[] = []
	let buf = ''
	let parens = 0
	const flush = () => {
		const m = /^\s*(--[\w-]+)\s*:([\s\S]*)$/.exec(buf)
		if (m && stack.length) stack[stack.length - 1].decls.push([m[1], squash(m[2])])
		buf = ''
	}
	for (const ch of text) {
		if (ch === '(') parens++
		if (ch === ')') parens--
		if (parens > 0) {
			buf += ch
			continue
		}
		if (ch === '{') {
			const prelude = squash(buf)
			const at = stack.length ? [...stack[stack.length - 1].at] : []
			const parent = stack[stack.length - 1]
			if (parent && parent.selector.startsWith('@')) at.push(parent.selector)
			const block: Block = { selector: prelude, at, decls: [] }
			stack.push(block)
			out.push(block)
			buf = ''
		} else if (ch === ';') flush()
		else if (ch === '}') {
			flush()
			stack.pop()
		} else buf += ch
	}
	return out
}

type Env = Map<string, string>

/** Declarations of the blocks whose selector is in `selectors` (at-rules: only @layer / @theme), in order. */
function envOf(blocks: Block[], selectors: string[], base?: Env): Env {
	const env: Env = new Map(base)
	for (const b of blocks) {
		if (!selectors.includes(b.selector)) continue
		if (b.at.some((a) => !/^@(layer|theme)\b/.test(a))) continue
		for (const [n, v] of b.decls) env.set(n, v)
	}
	return env
}

// ---------------------------------------------------------------- resolving

/** The index just past the `)` that closes the `(` at `open`. */
function closing(s: string, open: number): number {
	let depth = 0
	for (let i = open; i < s.length; i++) {
		if (s[i] === '(') depth++
		else if (s[i] === ')' && --depth === 0) return i + 1
	}
	throw new Error(`unbalanced: ${s}`)
}

/** Top-level splits on `sep` (`,` or whitespace). */
function split(s: string, sep: RegExp): string[] {
	const out: string[] = []
	let depth = 0
	let cur = ''
	for (const ch of s) {
		if (ch === '(') depth++
		if (ch === ')') depth--
		if (depth === 0 && sep.test(ch)) {
			if (cur.trim()) out.push(cur.trim())
			cur = ''
		} else cur += ch
	}
	if (cur.trim()) out.push(cur.trim())
	return out
}

/** `value` with every var() replaced by what it resolves to in `env` (or its fallback). */
function substitute(value: string, env: Env, seen: string[] = []): string {
	const at = value.indexOf('var(')
	if (at < 0) return value
	const end = closing(value, at + 3)
	const [name, ...rest] = split(value.slice(at + 4, end - 1), /,/)
	const fallback = rest.length ? value.slice(at + 4, end - 1).slice(value.slice(at + 4, end - 1).indexOf(',') + 1).trim() : undefined
	let inner: string
	if (env.has(name)) {
		if (seen.includes(name)) throw new Error(`cycle: ${[...seen, name].join(' → ')}`)
		inner = substitute(env.get(name), env, [...seen, name])
	} else if (fallback !== undefined) inner = substitute(fallback, env, seen)
	else throw new Error(`${name} isn't defined (in ${seen.join(' → ') || value})`)
	return substitute(value.slice(0, at) + inner + value.slice(end), env, seen)
}

interface Qty {
	n: number
	unit: '' | 'px' | '%'
}

/** A calc() / min() / max() body: + − × ÷ over px, rem (→ px) and plain numbers. */
function evaluate(expr: string): Qty {
	const toks = expr.match(/-?\d*\.?\d+(?:px|rem|%)?|[()+\-*/,]|min|max|calc/g) ?? []
	let i = 0
	const peek = () => toks[i]
	const next = () => toks[i++]
	const factor = (): Qty => {
		const t = next()
		if (t === '(') {
			const v = sum()
			next()
			return v
		}
		if (t === 'calc') return factor()
		if (t === 'min' || t === 'max') {
			next()
			const args = [sum()]
			while (peek() === ',') {
				next()
				args.push(sum())
			}
			next()
			const pick = args.reduce((a, b) => ((t === 'min' ? b.n < a.n : b.n > a.n) ? b : a))
			return pick
		}
		const m = /^(-?\d*\.?\d+)(px|rem|%)?$/.exec(t)
		if (!m) throw new Error(`can't evaluate ${expr} at ${t}`)
		const n = Number(m[1])
		return m[2] === 'rem' ? { n: n * 16, unit: 'px' } : { n, unit: (m[2] ?? '') as Qty['unit'] }
	}
	const product = (): Qty => {
		let v = factor()
		while (peek() === '*' || peek() === '/') {
			const op = next()
			const r = factor()
			v = op === '*' ? { n: v.n * r.n, unit: v.unit || r.unit } : { n: v.n / r.n, unit: v.unit }
		}
		return v
	}
	const sum = (): Qty => {
		let v = product()
		while (peek() === '+' || peek() === '-') {
			const op = next()
			const r = product()
			v = { n: op === '+' ? v.n + r.n : v.n - r.n, unit: v.unit || r.unit }
		}
		return v
	}
	return sum()
}

const round = (n: number) => String(Number(n.toFixed(4)))

/** Lengths to px numbers (`0` and `1rem` alike), calc() evaluated. */
function length(s: string): string {
	if (/^(calc|min|max)\(/.test(s)) {
		const q = evaluate(s)
		return q.unit === '%' ? `${round(q.n)}%` : `${round(q.n)}px`
	}
	const q = evaluate(s)
	return q.unit === '%' ? `${round(q.n)}%` : `${round(q.n)}px`
}

function color(s: string): string {
	const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s)
	if (hex) {
		const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1]
		return `rgb(${parseInt(h.slice(0, 2), 16)} ${parseInt(h.slice(2, 4), 16)} ${parseInt(h.slice(4, 6), 16)} / 1)`
	}
	const fn = /^rgba?\((.*)\)$/.exec(s)
	if (!fn) throw new Error(`not a colour I can read: ${s}`)
	const parts = fn[1].split(/[\s,/]+/).filter(Boolean)
	const a = parts[3] === undefined ? 1 : Number(parts[3].startsWith('calc') ? evaluate(parts[3]).n : parts[3])
	return `rgb(${parts.slice(0, 3).map(Number).join(' ')} / ${round(a)})`
}

function shadow(s: string): string {
	return split(s, /,/)
		.map((layer) => {
			const words = split(layer, /\s/)
			const inset = words.includes('inset')
			const col = words.find((w) => /^(#|rgb)/.test(w))
			const lengths = words.filter((w) => w !== 'inset' && w !== col).map(length)
			while (lengths.length < 4) lengths.push('0px')
			return `${inset ? 'inset ' : ''}${lengths.join(' ')} ${col ? color(col) : 'currentcolor'}`
		})
		.join(', ')
}

/** `raw` with its var()s resolved in `env`, in a form two equal values share. */
function canon(type: string, raw: string, env: Env): string {
	const v = substitute(raw, env)
	switch (type) {
		case 'dimension':
			return length(v)
		case 'number':
			return round(evaluate(v).n)
		case 'color':
			return color(v)
		case 'shadow':
			return shadow(v)
		case 'fontFamily':
			return split(v, /,/)
				.map((f) => f.replace(/^['"]|['"]$/g, ''))
				.join(', ')
		default:
			return v
	}
}

// ---------------------------------------------------------------- the two sides

const LIGHT = [
	'@theme',
	'@theme inline',
	':root',
	':root, .light-mode',
	':root, :where(.light-mode)',
	':root, .ui-lab-dark',
	'.light-mode',
	':root:where(.light-mode), :where(.light-mode)',
	// Kit scopes, where the control sizes and the knob-scaled --spacing / --text-* live.
	'[data-slot]',
	'[data-slot][data-parasol-button]',
	"[data-slot='switch'], [data-slot='switch-thumb'], [data-slot='checkbox'], [data-slot='toggle-group'], [data-slot='toggle-group-item']",
]
const DARK = [':root:where(.dark, .dark-mode), :root.parasol-dark', '.dark-mode', ':root:where(.dark-mode), :where(.dark-mode)']

const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'))
const resolver = readJson(join(TOKENS, 'resolver.json')) as ResolverDoc
const files = Object.fromEntries(resolverFiles(resolver).map((ref) => [ref, readJson(join(TOKENS, ref))]))
const aliasesPath = join(TOKENS, 'aliases.json')
const aliases = existsSync(aliasesPath) ? (readJson(aliasesPath) as AliasDoc) : undefined
const { set, files: out } = buildTokens({ resolver, files, aliases })
const generated = parseCss(out['tokens.css'])
const genLight = envOf(generated, [':root', ':root, :where(.light-mode)'])
const genEnv: Record<string, Env> = {
	light: genLight,
	dark: envOf(generated, [':root:where(.dark, .dark-mode), :root.parasol-dark, .ui-lab-dark'], genLight),
}

/** This task's files: the tokens the golden test is about (colour and motion have their own). */
const MINE = /^(primitive|semantic)\/(space|radius|type|shadow|elevation)[.\w]*\.json$|^component\/(button|switch|checkbox|segment)\.json$/
const mine = set.tokens.filter((t) => MINE.test(resolverSourceOf(t.path)))

function resolverSourceOf(path: string): string {
	for (const [ref, doc] of Object.entries(files)) {
		let node: unknown = doc
		for (const key of path.split('.')) node = (node as Record<string, unknown>)?.[key]
		if (node && typeof node === 'object' && '$value' in node) return ref
	}
	return ''
}

/** Generated name → today's name, where the token took a new name and the old one becomes an alias. */
const RENAMED: Record<string, string> = { '--parasol-font-mono': '--color-mode-mono-font' }

/**
 * Older names that stay as aliases of these tokens (aliases.json, owned by the colour task t021;
 * listed here so their values are checked now). `mode` ones live on .light-mode / .dark-mode.
 */
const OLDER: Record<string, string> = {
	'--color-mode-small-shadow': 'shadow.sm',
	'--color-mode-large-shadow': 'shadow.lg',
	'--color-mode-inset-shadow-top': 'shadow.inset-top',
	'--color-mode-inset-shadow-bottom': 'shadow.inset-bottom',
	'--color-mode-mono-font': 'font.mono',
}

/** Today's names in these families that are deliberately not tokens yet, and why. */
const NOT_MOVED: Record<string, string> = {
	'--radius_circle': "50% isn't a DTCG dimension (px or rem); unused in src/",
}

/** Today's names in this task's families. --spacing and --parasol-control-shift are formula inputs, not tokens. */
const FAMILY =
	/^--(parasol-(edge-|elevation-|card-a\d|popover-a\d|button-(h-|radius-|border-)|switch-|checkbox-|segment-)|shadow-parasol-|shadow_\d|radius(-|_|$)|spacing_|tx-size_|text-(xs|sm|base|xl)$|font-family$)/

interface SizeGolden {
	$description: string
	/** Today's names in these families (FAMILY), in light or dark. */
	names: string[]
	/** Canonical value of each token's (and older alias's) name today, per theme; null when undefined. */
	values: Record<string, Record<string, string | null>>
}

const GOLDEN = join(__dirname, 'size.golden.json')
const themeNames = ['light', 'dark'] as const

if (process.env.UPDATE_SIZE_GOLDEN) {
	const today = parseCss(STYLES.map((f) => readFileSync(f, 'utf8')).join('\n'))
	const todayLight = envOf(today, LIGHT)
	const todayEnv: Record<string, Env> = { light: todayLight, dark: envOf(today, DARK, todayLight) }
	const golden: SizeGolden = {
		$description:
			"What the size, space, radius, type, shadow and elevation names resolved to in today's stylesheets before t024, per theme. Written by golden-size.test.ts (UPDATE_SIZE_GOLDEN=1).",
		names: [...new Set([...todayEnv.light.keys(), ...todayEnv.dark.keys()].filter((n) => FAMILY.test(n)))].sort(),
		values: {},
	}
	const entries: [string, string][] = [
		...mine.filter((t) => t.tier !== 'primitive').map((t): [string, string] => [RENAMED[t.cssName] ?? t.cssName, t.type]),
		...Object.entries(OLDER).map(([name, path]): [string, string] => [name, set.byPath.get(path).type]),
	]
	for (const theme of themeNames) {
		golden.values[theme] = {}
		for (const [name, type] of entries.sort(([a], [b]) => a.localeCompare(b))) {
			const was = todayEnv[theme].get(name)
			golden.values[theme][name] = was === undefined ? null : canon(type, was, todayEnv[theme])
		}
	}
	writeFileSync(GOLDEN, JSON.stringify(golden, null, '\t') + '\n')
}

const golden: SizeGolden = JSON.parse(readFileSync(GOLDEN, 'utf8'))

describe('t023 size, space, radius, type and shadow tokens', () => {
	it("builds, and finds this task's tokens", () => {
		expect(mine.length).toBeGreaterThan(60)
	})

	for (const theme of themeNames) {
		it(`resolve to today's values (${theme})`, () => {
			const diffs: string[] = []
			for (const t of mine) {
				if (t.tier === 'primitive') continue
				// Density-aware tokens (t071: --parasol-control-h-*, --parasol-type-*, …) are new names; density.test.ts checks them.
				if (t.scoped) continue
				// Named one-offs (rule 62) are new in 2026-10: nothing to compare with.
				if (t.path.startsWith('font.named.')) continue
				// The text floor (rule 92) is new in 2026-11: an alias of the caption step, which density.test.ts checks.
				if (t.path.startsWith('font.floor.')) continue
				// The frozen-edge shade and the scrollbar sizes are new in 2026-11: nothing to compare with.
				if (t.path === 'elevation.edge.shade' || t.path.startsWith('size.scrollbar.')) continue
				// The footer height (--parasol-footer-h: a table's summary row and a page's status bar) is new in 2026-12: nothing to compare with.
				if (t.path === 'size.footer') continue
				// The touch target (--parasol-touch-target: a finger's hit size on a coarse pointer) has no stylesheet value to compare with.
				if (t.path === 'size.touch-target') continue
				const todayName = RENAMED[t.cssName] ?? t.cssName
				const want = golden.values[theme][todayName]
				if (want == null) {
					diffs.push(`${todayName} (${t.path}) isn't defined today`)
					continue
				}
				const got = canon(t.type, genEnv[theme].get(t.cssName), genEnv[theme])
				if (got !== want) diffs.push(`${t.cssName} (${t.path}): today ${want}, generated ${got}`)
			}
			expect(diffs).toEqual([])
		})

		it(`older names match their tokens (${theme})`, () => {
			for (const [name, path] of Object.entries(OLDER)) {
				const t = set.byPath.get(path)
				expect(t, path).toBeDefined()
				expect(golden.values[theme][name], name).toBe(canon(t.type, genEnv[theme].get(t.cssName), genEnv[theme]))
			}
		})
	}

	it("covers every one of today's names in these families", () => {
		const covered = new Set(mine.map((t) => RENAMED[t.cssName] ?? t.cssName))
		const missing = golden.names.filter((n) => !covered.has(n) && !(n in NOT_MOVED) && !(n in OLDER))
		expect(missing).toEqual([])
	})
})
