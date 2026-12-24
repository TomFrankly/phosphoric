/**
 * The token rules that check themselves: given one theme's colours, every pair a rule asks about
 * and whether it holds. The same function runs in `npm run check:rules`, behind the catalog's Save
 * and live in the catalog (against a draft), so a rule reads the same everywhere.
 *
 * It takes colours, not files: the caller says how a token path becomes a colour (theme files, the
 * generated token list, a draft laid over either).
 *
 *   - `floors` (rules 2 and 60): a token that declares a contrast floor keeps it on every
 *     background the floor names, at the theme's contrast level.
 *   - `on-fill` (rule 72): every text-on-fill pair (textOnFill.ts) keeps its floor.
 *   - `code` (rule 71): in a dark theme code never sits darker than the page, and its edge shows.
 *   - `lines` (rule 119): a data view's hairline shows on the page and stays under the main line,
 *     and the text selection shows while body text and links keep their floor on it (`on-fill`).
 *   - `states`, `layers`, `tiers`, `status`: the polish bands in states.ts (hover under pressed
 *     under selected, the secondary button's rest, hover and pressed in order, dark layers above
 *     the page, a scrim that keeps the page readable, text tiers apart, placeholder and colored
 *     text under the body text, status hues apart).
 */
import list from './checks.json'
import { contrast, fromOklch, over, parseColor, toOklch, type Color } from './color'
import { LEVEL_EXTRA_FLOORS, LEVEL_FLOORS, LEVEL_PATH_FLOORS } from './derive'
import type { ContrastLevel } from './seed'
import { TEXT_ON_FILL, expandSpec, layerColor, usesSelf } from './textOnFill'
import { BUTTON_BAND, BUTTON_STEP, COLOR_TEXT_MAX, DARK_LAYER_LIFT, FILL_BAND, GREY_CHROMA, hueGap, mixOklab, ON_SELECTION, percentOf, PLACEHOLDER_UNDER, SCRIM_BAND, SELECTION_MIN, STATE_STEP, STATUS_HUE_GAP, stateBand, SUBTLE_LINE_MIN, TIER_STEP, type StateName } from './states'

export { specPaths } from './textOnFill'

export type CheckId = 'floors' | 'on-fill' | 'code' | 'states' | 'layers' | 'tiers' | 'status' | 'lines'

/** What each check is (checks.json, which the catalog's data build also reads). */
export const CHECKS = list as { id: CheckId; name: string; rules: number[]; about: string }[]

export type Finding = {
	check: CheckId
	/** The token to change when it fails. */
	token: string
	/** What it is measured against: a layer spec (textOnFill.ts) or a token path. */
	on: string
	pass: boolean
	/** A contrast ratio and the least it may be; absent when the check isn't a ratio. */
	got?: number
	min?: number
	/** In words: `3.21 to 1, needs 4.5`. */
	detail: string
	/** Where a component paints the pair. */
	where?: string
}

export type Floor = { min: number; on: string | string[] }

export type ThemeInput = {
	scheme: 'light' | 'dark'
	level: ContrastLevel
	/** A token's colour (translucent allowed); undefined when it has none that can be read. */
	get: (path: string) => Color | undefined
	/** The floor a token declares at the standard level (its `contrast` extension). */
	floors: Iterable<[string, Floor]>
	/** A token's value as written (`14%`), for the tokens that aren't colours; absent skips the checks that need it. */
	value?: (path: string) => string | undefined
}

/** A declared floor at a theme's contrast level, as derive.ts solves to it. */
export function floorAt(level: ContrastLevel, path: string, min: number): number {
	if (level === 'standard') return min
	return LEVEL_PATH_FLOORS[level]?.[path] ?? LEVEL_FLOORS[level][String(min)] ?? min
}

const UNREAD = 'its colour can’t be read'
const ratio = (n: number) => (Math.floor(n * 100) / 100).toFixed(2)

export function checkTheme(t: ThemeInput): Finding[] {
	const out: Finding[] = []
	const page = t.get('surface.bg-0')
	if (!page) return [{ check: 'floors', token: 'surface.bg-0', on: 'surface.bg-0', pass: false, detail: UNREAD }]
	const need = (path: string): Color => {
		const c = t.get(path)
		if (!c) throw new Unread(path)
		return c
	}
	const pair = (check: CheckId, token: string, spec: string, min: number, where?: string) => {
		try {
			const text = need(token)
			const fg = text.a < 1 ? over(text, page) : text
			const bg = layerColor(spec, need, page, usesSelf(spec) ? fg : undefined)
			const got = contrast(fg, bg)
			out.push({ check, token, on: spec, pass: got >= min, got, min, detail: `${ratio(got)} to 1, needs ${min}`, where })
		} catch (e) {
			if (!(e instanceof Unread)) throw e
			out.push({ check, token, on: spec, pass: false, min, detail: e.path === token ? UNREAD : `${e.path}: ${UNREAD}`, where })
		}
	}

	const declared = new Map(t.floors)
	const floors: [string, string | string[], number][] = [...declared].map(([path, f]) => [path, f.on, floorAt(t.level, path, f.min)])
	// What the level adds where nothing is declared (high contrast's borders).
	for (const [path, min] of Object.entries(LEVEL_EXTRA_FLOORS[t.level] ?? {})) if (!declared.has(path)) floors.push([path, 'surfaces', min])
	for (const [path, on, min] of floors) for (const spec of new Set((Array.isArray(on) ? on : [on]).flatMap(expandSpec))) pair('floors', path, spec, min)

	for (const p of TEXT_ON_FILL) for (const spec of new Set(p.on.flatMap(expandSpec))) pair('on-fill', p.text, spec, floorAt(t.level, p.text, p.min), p.where)
	// Selected text keeps its own color (editor-doc.css ::selection), so it keeps its floor on the selection.
	for (const text of ON_SELECTION.texts) pair('on-fill', text, 'surface.selection', floorAt(t.level, text, ON_SELECTION.min), 'selected text in the editor (::selection keeps the text\'s own color)')

	if (t.scheme === 'dark') {
		for (const path of ['code.bg', 'code.well']) {
			const c = t.get(path)
			if (!c) {
				out.push({ check: 'code', token: path, on: 'surface.bg-0', pass: false, detail: UNREAD })
				continue
			}
			const d = toOklch(c.a < 1 ? over(c, page) : c).l - toOklch(page).l
			out.push({ check: 'code', token: path, on: 'surface.bg-0', pass: d >= -0.002, detail: d >= -0.002 ? 'not darker than the page' : `${(-d).toFixed(3)} darker than the page (OKLCH lightness)` })
		}
		const fill = t.get('code.well')
		const edge = t.get('code.well-edge')
		if (fill && edge) {
			const base = fill.a < 1 ? over(fill, page) : fill
			const got = contrast(edge.a < 1 ? over(edge, base) : edge, base)
			out.push({ check: 'code', token: 'code.well-edge', on: 'code.well', pass: got > 1.3, got, min: 1.3, detail: `${ratio(got)} to 1, needs more than 1.3` })
		} else out.push({ check: 'code', token: 'code.well-edge', on: 'code.well', pass: false, detail: UNREAD })
	}
	polish(t, page, out)
	return out
}

/** The polish bands (states.ts): states in order, dark layers lifted, text tiers and status hues apart. */
function polish(t: ThemeInput, page: Color, out: Finding[]): void {
	const solid = (c: Color, base: Color = page) => (c.a < 1 ? over(c, base) : c)
	const push = (check: CheckId, token: string, on: string, pass: boolean, detail: string, got?: number, min?: number) => out.push({ check, token, on, pass, detail, got, min })
	const range = (n: number, lo: number, hi: number) => `${ratio(n)} to 1, needs ${lo}–${hi}`

	// A row state steps from the page toward the ink: lighter in a dark theme, darker in a light
	// one. Contrast alone can't tell: High Contrast Dark's pressed fill was bg-2, darker than its
	// page, and a darker fill can reach a band's contrast on a mid-dark page. (The solid --muted
	// fill isn't held to it: where text can't reach its floor on a lighter one, it steps the other
	// way, as a well: derive.ts capSurface.)
	const inkward = (token: string, c: Color) => {
		const d = toOklch(c).l - toOklch(page).l
		const ok = t.scheme === 'dark' ? d > 0 : d < 0
		if (!ok) push('states', token, 'surface.bg-0', false, `${d >= 0 ? '+' : ''}${d.toFixed(3)} OKLCH lightness from the page: a state steps toward the ${t.scheme === 'dark' ? 'light' : 'dark'}`)
	}

	// States: each in its band, each a step over the one under it.
	const got: Partial<Record<StateName, number>> = {}
	const state = (name: StateName, token: string, c: Color | undefined) => {
		if (!c) return push('states', token, 'surface.bg-0', false, UNREAD)
		const b = stateBand(t.scheme, t.level, name)
		const n = contrast(c, page)
		got[name] = n
		push('states', token, 'surface.bg-0', n >= b.min && n <= b.max, range(n, b.min, b.max), n, b.min)
		inkward(token, c)
	}
	const tint = (path: string) => {
		const c = t.get(path)
		return c && solid(c)
	}
	state('hover', 'surface.tint-hover', tint('surface.tint-hover'))
	state('active', 'surface.tint-active', tint('surface.tint-active'))
	const accent = t.get('fill.primary-solid')
	if (t.value && accent) {
		for (const [name, token] of [['opened', 'state.opened-mix'], ['selected', 'state.selected-mix']] as const) {
			const share = percentOf(t.value(token))
			state(name, token, Number.isFinite(share) ? mixOklab(page, solid(accent), share / 100) : undefined)
		}
	}
	const order = (upper: StateName, lower: StateName, token: string) => {
		const a = got[upper]
		const b = got[lower]
		if (a === undefined || b === undefined) return
		const need = b * STATE_STEP
		push('states', token, `${lower} (${ratio(b)} to 1)`, a >= need, `${ratio(a)} to 1, needs ${ratio(need)} (${STATE_STEP}× ${lower})`, a, need)
	}
	order('active', 'hover', 'surface.tint-active')
	order('opened', 'hover', 'state.opened-mix')
	order('selected', 'opened', 'state.selected-mix')
	const fill = t.get('surface.hover')
	if (fill) {
		const n = contrast(solid(fill), page)
		push('states', 'surface.hover', 'surface.bg-0', n >= FILL_BAND.min && n <= FILL_BAND.max, range(n, FILL_BAND.min, FILL_BAND.max), n, FILL_BAND.min)
	}

	// The secondary button: rest in its band, hover and pressed each a step further from the page.
	const buttons = [['rest', 'button.secondary'], ['hover', 'button.secondary-hover'], ['pressed', 'button.secondary-pressed']] as const
	const press: number[] = []
	for (const [name, token] of buttons) {
		const c = t.get(token)
		if (!c) {
			push('states', token, 'surface.bg-0', false, UNREAD)
			continue
		}
		const n = contrast(solid(c), page)
		const dark = toOklch(solid(c)).l < toOklch(page).l === (t.scheme === 'light')
		press.push(dark ? n : 1 / n)
		if (name === 'rest') {
			const b = BUTTON_BAND[t.scheme]
			push('states', token, 'surface.bg-0', n >= b.min && n <= b.max && dark, dark ? range(n, b.min, b.max) : `${ratio(n)} to 1 toward the ink side is wrong: the fill sits past the page`, n, b.min)
		} else {
			const prev = press[press.length - 2]
			const need = prev * BUTTON_STEP
			const got = press[press.length - 1]
			push('states', token, buttons[press.length - 2][1], got >= need, `${ratio(got)} to 1, needs ${ratio(need)} (${BUTTON_STEP}× ${buttons[press.length - 2][0]}, away from the page)`, got, need)
		}
	}

	// The dialog scrim: dims the page, but leaves it readable.
	const scrim = t.get('dialog.scrim')
	if (scrim && scrim.a < 1) {
		const b = SCRIM_BAND[t.scheme]
		push('layers', 'dialog.scrim', 'surface.bg-0', scrim.a >= b.min - 0.005 && scrim.a <= b.max + 0.005, `${Math.round(scrim.a * 100)}% opaque, needs ${b.min * 100}–${b.max * 100}%`)
	}

	// Layers: a dark menu, popover or toast sits above the page.
	if (t.scheme === 'dark') {
		const menu = t.get('menu.bg')
		if (!menu) push('layers', 'menu.bg', 'surface.bg-0', false, UNREAD)
		else {
			const d = toOklch(solid(menu)).l - toOklch(page).l
			push('layers', 'menu.bg', 'surface.bg-0', d >= DARK_LAYER_LIFT - 0.002, `${d >= 0 ? '+' : ''}${d.toFixed(3)} OKLCH lightness over the page, needs +${DARK_LAYER_LIFT}`)
		}
	}

	// Tiers: each rung a step over the next.
	const ladder = ['text.foreground-strong', 'text.foreground', 'text.muted-foreground', 'text.subtle-foreground', 'text.disabled-foreground']
	for (let i = 0; i < ladder.length - 1; i++) {
		const a = t.get(ladder[i])
		const b = t.get(ladder[i + 1])
		if (!a || !b) {
			push('tiers', ladder[i], ladder[i + 1], false, UNREAD)
			continue
		}
		const ca = contrast(solid(a), page)
		const cb = contrast(solid(b), page)
		const step = ca / cb
		push('tiers', ladder[i], ladder[i + 1], step >= TIER_STEP, `${step.toFixed(2)}× the next tier (${ratio(ca)} over ${ratio(cb)}), needs ${TIER_STEP}×`, step, TIER_STEP)
	}

	// Placeholder text a tier under the muted text, so an empty field never looks filled.
	const body = t.get('text.foreground')
	const quiet = t.get(PLACEHOLDER_UNDER)
	const ph = t.get('control.placeholder')
	if (ph && quiet) {
		const a = contrast(solid(ph), page)
		const need = contrast(solid(quiet), page) / TIER_STEP
		push('tiers', 'control.placeholder', PLACEHOLDER_UNDER, a <= need + 0.005, `${ratio(a)} to 1, needs at most ${ratio(need)} (a tier under ${PLACEHOLDER_UNDER})`, a, need)
	}
	// Colored text (links, status) reads as color: under the body text, and not near-white in a dark theme.
	if (body) {
		const cap = Math.min(contrast(solid(body), page) / TIER_STEP, t.scheme === 'dark' ? COLOR_TEXT_MAX[t.level] : Infinity)
		for (const token of ['text.primary-text', 'text.destructive-text', 'text.warning-text', 'text.success-text', 'text.info-text']) {
			const c = t.get(token)
			if (!c) {
				push('tiers', token, 'text.foreground', false, UNREAD)
				continue
			}
			if (toOklch(solid(c)).c < GREY_CHROMA) continue
			const a = contrast(solid(c), page)
			push('tiers', token, 'text.foreground', a <= cap + 0.005, `${ratio(a)} to 1, needs at most ${ratio(cap)}`, a, cap)
		}
	}

	// Lines: a data view's hairline shows on the page, a step under the main line.
	const subtle = t.get('border.subtle')
	const main = t.get('border.1')
	if (!subtle) push('lines', 'border.subtle', 'surface.bg-0', false, UNREAD)
	else {
		const n = contrast(solid(subtle), page)
		push('lines', 'border.subtle', 'surface.bg-0', n >= SUBTLE_LINE_MIN, `${ratio(n)} to 1, needs ${SUBTLE_LINE_MIN}`, n, SUBTLE_LINE_MIN)
		if (main) {
			const m = contrast(solid(main), page)
			push('lines', 'border.subtle', 'border.1', n <= m + 0.005, `${ratio(n)} to 1, needs at most ${ratio(m)} (border.1, the main line)`, n, m)
		}
	}
	// The text selection shows on the page (the text on it keeps its floor: on-fill).
	const sel = t.get('surface.selection')
	if (!sel) push('lines', 'surface.selection', 'surface.bg-0', false, UNREAD)
	else {
		const n = contrast(solid(sel), page)
		push('lines', 'surface.selection', 'surface.bg-0', n >= SELECTION_MIN, `${ratio(n)} to 1, needs ${SELECTION_MIN}`, n, SELECTION_MIN)
	}

	// Status hues apart.
	const tones = [['text.destructive-text', 'error'], ['text.warning-text', 'warning'], ['text.success-text', 'success'], ['text.info-text', 'info']] as const
	for (let i = 0; i < tones.length; i++)
		for (let j = i + 1; j < tones.length; j++) {
			const a = t.get(tones[i][0])
			const b = t.get(tones[j][0])
			if (!a || !b) {
				push('status', tones[j][0], tones[i][0], false, UNREAD)
				continue
			}
			const [sa, sb] = [solid(a), solid(b)]
			if (toOklch(sa).c < GREY_CHROMA || toOklch(sb).c < GREY_CHROMA) continue
			const gap = hueGap(sa, sb)
			push('status', tones[j][0], tones[i][0], gap >= STATUS_HUE_GAP, `${gap.toFixed(0)}° from ${tones[i][1]}, needs ${STATUS_HUE_GAP}°`, gap, STATUS_HUE_GAP)
		}
}

class Unread extends Error {
	constructor(readonly path: string) {
		super(`${path}: no colour`)
	}
}

/**
 * A CSS colour as the token data writes it: hex, rgb(), hsl(), oklch() (commas or spaces, an
 * alpha after `/`) and `transparent`. Null for anything else (a var(), a color-mix()).
 */
export function readColor(value: string): Color | null {
	const v = value.trim().toLowerCase()
	if (v === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
	const m = /^(hsla?|oklch)\(\s*([\d.]+)(deg|%)?[\s,]+([\d.]+)(%)?[\s,]+([\d.]+)(deg|%)?(?:\s*[,/]\s*([\d.]+)(%)?)?\s*\)$/.exec(v)
	if (!m) return parseColor(v)
	const a = m[8] === undefined ? 1 : Number(m[8]) / (m[9] ? 100 : 1)
	if (m[1] === 'oklch') return fromOklch({ l: Number(m[2]) / (m[3] === '%' ? 100 : 1), c: Number(m[4]) * (m[5] ? 0.004 : 1), h: Number(m[6]) }, a)
	const [h, sat, l] = [Number(m[2]) / 360, Number(m[4]) / 100, Number(m[6]) / 100]
	const q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat
	const p = 2 * l - q
	const ch = (t: number) => {
		t = (t + 1) % 1
		return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p
	}
	return { r: ch(h + 1 / 3), g: ch(h), b: ch(h - 1 / 3), a }
}
