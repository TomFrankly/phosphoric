/**
 * Seed → theme token files. `generateTheme` evaluates the rule table (rules.ts) for one seed and
 * fills the scheme's reference files (Light's or Dark's colour and elevation JSON) with the
 * results, so a generated file has exactly the paths, names and contrast floors of the hand-made
 * ones. Overrides from the seed are applied last.
 */
import { contrast, deltaE, format, fromOklch, mix, over, parseColor, quantize, toOklch, type Color } from './color'
import { parseSeed, type ContrastLevel, type HueName, type ParsedSeed, type Seed } from './seed'
import { COLOR_RULES, ELEVATION_RULES, LADDER, LEVEL_RULES, SURFACES, type Rule } from './rules'
import { expandSpec, layerColor, pairsFor, parseWash, usesSelf, WASH_VARS } from './textOnFill'
import { FILL_BAND, TIER_STEP } from './states'

/** Solid fills that stand for a hover or a quiet well (--muted): they must show on the page (states.ts). */
const FILL_PATHS = new Set(['surface.hover'])

/** A background a floor is solved on. `of`, when set, paints it for a given text (a fill made of the text itself). */
export type Bg = { path: string; color: Color; of?: (text: Color) => Color }

/** How far past a floor a solved colour lands, so 8-bit rounding can't drop it under. */
export const MARGIN = 0.05
/** The text ladder: each step at least this many times the contrast of the one below (textRoles.test.ts). */
export const LADDER_STEP = 1.25

/**
 * Each contrast level's floor for a floor the reference file declares (`standard` keeps the
 * reference's: 12, 10, 7, 4.5 and 3:1). `faithful` lowers every text floor to WCAG AA (4.5:1) and
 * every non-text one to 3:1; `high` raises text to WCAG AAA (7:1 for the quietest, 14:1 body,
 * 18:1 strong) and non-text to 4.5:1.
 */
export const LEVEL_FLOORS: Record<Exclude<ContrastLevel, 'standard'>, Record<string, number>> = {
	faithful: { 12: 4.5, 10: 4.5, 7: 4.5, 4.5: 4.5, 3: 3 },
	high: { 12: 18, 10: 14, 7: 10, 4.5: 7, 3: 4.5 },
}
/** Per-token exceptions to LEVEL_FLOORS: faithful's focus ring is a non-text indicator (3:1), not 12:1 text. */
export const LEVEL_PATH_FLOORS: Partial<Record<ContrastLevel, Record<string, number>>> = { faithful: { ring: 3 } }
/**
 * Floors a level adds where the reference has none: high contrast's borders and edges hold 4.5:1
 * (the main ones) or 3:1 (dividers) on every text surface.
 */
export const LEVEL_EXTRA_FLOORS: Partial<Record<ContrastLevel, Record<string, number>>> = {
	high: {
		'border.1': 4.5,
		'border.2': 3,
		'border.input-hover': 4.5,
		'border.picker-edge': 3,
		'border.select-edge': 3,
		'menu.separator': 3,
	},
}

export type Value = { kind: 'color'; color: Color } | { kind: 'ref'; path: string } | { kind: 'text'; text: string } | { kind: 'raw'; value: unknown }
type Contrast = { min: number; on: string | string[] }

export type Note = { path: string; note: string }
export type ThemeReport = {
	id: string
	scheme: 'light' | 'dark'
	contrast: ContrastLevel
	/** Hues the seed left out and what filled them. */
	filled: ParsedSeed['filled']
	/** Solver moves, caps and fill adjustments, one line each. */
	notes: Note[]
	overrides: { path: string; value: unknown; why?: string }[]
	/** Every floor the generated theme was solved to, with the contrast it got. */
	floors: { path: string; min: number; got: number; on: string }[]
	/** The glow halo the floors were solved under, for a theme that offers glow. */
	halo?: Halo
}

/**
 * The glow effect's halo, for a theme that offers it: text is laid over its background in its own
 * colour at `alpha`, faded in from OKLCH lightness `from` to `to` (effects.json glow levels; the
 * same model as effects-contrast.test.ts). Floors are solved against the haloed background.
 */
export type Halo = { alpha: number; from: number; to: number }
export type GenerateOptions = { halo?: Halo }

export type References = {
	/** semantic/color.light.json and elevation.light.json (light-scheme template). */
	light: { color: Json; elevation: Json }
	dark: { color: Json; elevation: Json }
}
type Json = Record<string, unknown>
type TokenNode = { $value: unknown; $extensions?: { 'com.parasolui'?: { contrast?: Contrast } } }

/** Every token in a DTCG document: path → node. */
export function tokensOf(doc: Json, prefix: string[] = [], out = new Map<string, TokenNode>()): Map<string, TokenNode> {
	for (const [key, value] of Object.entries(doc)) {
		if (key.startsWith('$') || !value || typeof value !== 'object') continue
		const path = [...prefix, key]
		if ('$value' in (value as object)) out.set(path.join('.'), value as TokenNode)
		else tokensOf(value as Json, path, out)
	}
	return out
}

export class Ctx {
	readonly seed: ParsedSeed
	readonly scheme: 'light' | 'dark'
	readonly level: ContrastLevel
	readonly notes: Note[] = []
	readonly floors: ThemeReport['floors'] = []
	private values = new Map<string, Value>()
	private evaluating: string[] = []
	private ladder?: Record<string, Color>

	constructor(
		seed: ParsedSeed,
		readonly tokens: Map<string, TokenNode>,
		readonly elevation: Map<string, TokenNode>,
		readonly rules: Record<string, Rule>,
		readonly halo?: Halo,
	) {
		this.seed = seed
		this.scheme = seed.scheme
		this.level = seed.contrast
	}

	/** `everforestLight (faithful contrast)`, for error messages. */
	get who(): string {
		return `${this.seed.id} (${this.level} contrast)`
	}

	pick<T>(v: T | { light: T; dark: T }): T {
		return v && typeof v === 'object' && 'light' in (v as object) && 'dark' in (v as object) ? (v as { light: T; dark: T })[this.scheme] : (v as T)
	}

	/** The token's value, evaluated on first use. */
	value(path: string): Value {
		const done = this.values.get(path)
		if (done) return done
		if (this.evaluating.includes(path)) throw new Error(`rule cycle: ${[...this.evaluating, path].join(' → ')}`)
		const rule = this.rules[path]
		if (!rule) throw new Error(`no rule for ${path}`)
		this.evaluating.push(path)
		try {
			let v = this.pick(rule)(this, path)
			if (v.kind === 'color') v = { kind: 'color', color: quantize(v.color) }
			v = this.capSurface(path, v)
			v = this.extraFloor(path, v)
			this.values.set(path, v)
			return v
		} finally {
			this.evaluating.pop()
		}
	}

	/** The token's colour, following refs. Text values (color-mix) have none. */
	color(path: string): Color {
		const v = this.value(path)
		if (v.kind === 'color') return v.color
		if (v.kind === 'ref') return this.color(v.path)
		if (v.kind === 'raw') {
			const o = v.value as { colorSpace?: string; components?: number[]; alpha?: number }
			if (o?.colorSpace === 'srgb' && o.components) return { r: o.components[0], g: o.components[1], b: o.components[2], a: o.alpha ?? 1 }
		}
		if (v.kind === 'text') {
			const c = parseColor(v.text) ?? parseWash(v.text, (name) => (WASH_VARS[name] === 'text.foreground' ? this.washBody ?? this.color('text.foreground') : undefined))
			if (c) return c
		}
		throw new Error(`${path} has no colour value (${JSON.stringify(v)})`)
	}

	/**
	 * The body text the row washes (surface.tint-*, 7% and 13% of it) are made of while the ladder
	 * is being solved: the ladder is solved on those rows too, so it reads its own body text from
	 * the round before (solveLadder).
	 */
	private washBody?: Color

	/** The token's floor at this theme's contrast level: the reference file's, mapped (LEVEL_FLOORS), or one the level adds. */
	contrastOf(path: string): Contrast | undefined {
		const given = (this.tokens.get(path) ?? this.elevation.get(path))?.$extensions?.['com.parasolui']?.contrast
		if (this.level === 'standard') return given
		const extra = LEVEL_EXTRA_FLOORS[this.level]?.[path]
		if (!given) return extra === undefined ? undefined : { min: extra, on: 'surfaces' }
		const min = LEVEL_PATH_FLOORS[this.level]?.[path] ?? LEVEL_FLOORS[this.level][String(given.min)]
		if (min === undefined) throw new Error(`${this.who} ${path}: no ${this.level} floor for the reference's ${given.min}:1 (add it to LEVEL_FLOORS in derive.ts)`)
		return { ...given, min }
	}

	/** A rule's own floor (one the reference file doesn't declare) at this theme's level. */
	levelFloor(min: number): number {
		if (this.level === 'standard') return min
		const out = LEVEL_FLOORS[this.level][String(min)]
		if (out === undefined) throw new Error(`${this.who}: no ${this.level} floor for a rule's ${min}:1 (add it to LEVEL_FLOORS in derive.ts)`)
		return out
	}

	/** A floor the level adds (LEVEL_EXTRA_FLOORS): the colour solved to it. Refs follow their target, which is solved itself. */
	private extraFloor(path: string, v: Value): Value {
		const min = LEVEL_EXTRA_FLOORS[this.level]?.[path]
		if (min === undefined || v.kind !== 'color') return v
		const c = v.color.a < 1 ? over(v.color, this.bg0) : v.color
		const out = this.solve(c, min, this.backgrounds('surfaces'), path)
		if (out === v.color) return v
		this.notes.push({ path, note: `solved to ${min}:1 (${this.level}): ${format(v.color)} → ${format(out)}` })
		return { kind: 'color', color: out }
	}

	get bg0(): Color {
		return this.color('surface.bg-0')
	}
	get ink(): Color {
		return this.seed.colors.foreground
	}
	get lightest(): Color {
		return this.scheme === 'light' ? this.seed.colors.background : this.seed.colors.foreground
	}
	get darkest(): Color {
		return this.scheme === 'light' ? this.seed.colors.foreground : this.seed.colors.background
	}
	hue(name: HueName): Color {
		return this.seed.colors.hues[name]
	}

	/**
	 * Opaque backgrounds for a contrast floor: the text surfaces, or the layer specs named
	 * (textOnFill.ts: a path, `a@b` stacks, `path*0.3` alphas, `rows`). Translucent ones sit on bg-0.
	 */
	backgrounds(on: string | string[]): Bg[] {
		const list = (Array.isArray(on) ? on : [on]).flatMap(expandSpec)
		const get = (p: string) => this.color(p)
		return [...new Set(list)].map((p) => {
			if (!usesSelf(p)) return { path: p, color: layerColor(p, get, this.bg0) }
			return { path: p, color: layerColor(p.replace(/self\*[\d.]+@/g, ''), get, this.bg0), of: (text: Color) => layerColor(p, get, this.bg0, text) }
		})
	}

	/** The text-on-fill pairs (textOnFill.ts) for a token: each fill list with its floor at this level. */
	pairFloors(path: string): { min: number; bgs: Bg[] }[] {
		return pairsFor(path).map((p) => ({ min: this.levelFloor(p.min), bgs: this.backgrounds(p.on) }))
	}

	/** The lowest contrast on `bgs`, with the glow's halo (if any) laid over each background. */
	minContrast(c: Color, bgs: { color: Color; of?: (text: Color) => Color }[]): number {
		const a = this.halo ? this.halo.alpha * Math.min(1, Math.max(0, (toOklch(c).l - this.halo.from) / (this.halo.to - this.halo.from))) : 0
		return Math.min(
			...bgs.map((b) => {
				const bg = b.of ? b.of(c) : b.color
				return contrast(c, a ? mix(bg, c, a) : bg)
			}),
		)
	}

	/** `c` passes every text-on-fill pair of `path` (pairFloors), with MARGIN. */
	passesPairs(c: Color, path: string): boolean {
		return this.pairFloors(path).every((p) => this.minContrast(c, p.bgs) >= p.min + MARGIN)
	}

	/**
	 * Move `c`'s lightness (hue and chroma kept, chroma lowered only to stay in sRGB) the least
	 * distance that gives `min` + MARGIN against every background. A colour that already passes
	 * is returned as is. Throws when even black or white can't reach it.
	 */
	solve(c: Color, min: number, bgs: { path: string; color: Color }[], why: string): Color {
		const target = min + MARGIN
		const start = toOklch(c)
		if (this.minContrast(c, bgs) >= target) return c
		const at = (l: number) => fromOklch({ ...start, l })
		// Toward black or white: whichever end does better against these backgrounds.
		const end = this.minContrast(at(0), bgs) >= this.minContrast(at(1), bgs) ? 0 : 1
		if (this.minContrast(at(end), bgs) < target) {
			const best = this.minContrast(at(end), bgs)
			throw new Error(
				`${this.who} ${why}: no lightness of this hue reaches its ${min}:1 floor on ${bgs.map((b) => b.path).join(', ')}; ` +
					`the best (${format(at(end))}) reaches ${best.toFixed(2)}:1, ${(target - best).toFixed(2)} short`,
			)
		}
		let lo = start.l
		let hi = end
		for (let i = 0; i < 40; i++) {
			const mid = (lo + hi) / 2
			if (this.minContrast(at(mid), bgs) >= target) hi = mid
			else lo = mid
		}
		const out = quantize(at(hi))
		// Rounding to 8 bits can land a hair under: step one more if so.
		return this.minContrast(out, bgs) >= target ? out : quantize(at(hi + (end - hi) * 0.02))
	}

	/** The text ladder (LADDER), solved once, bottom up. */
	ladderColor(path: string): Color {
		if (!this.ladder) this.ladder = this.solveLadder()
		const c = this.ladder[path]
		if (!c) throw new Error(`${path} isn't on the text ladder`)
		return c
	}

	/**
	 * Each rung sits just over its floor on every surface and LADDER_STEP times the contrast of the
	 * rung below on bg-0, on the OKLab line from the background to the ink,
	 * continued past the ink toward black or white when the top rungs need more.
	 */
	private solveLadder(): Record<string, Color> {
		// Each rung also keeps its text-on-fill pairs (textOnFill.ts): a menu row's hover and selected
		// washes, which are made of the body text itself. So solve with the washes of the round
		// before until the body text stops moving (two or three rounds; the washes are 7% and 13%).
		const at = this.ladderLine()
		let body = this.ink
		let out: Record<string, Color> = {}
		for (let round = 0; round < 8; round++) {
			this.washBody = body
			out = this.level === 'faithful' ? this.solveFaithfulLadder(at) : this.solveStandardLadder(at)
			const next = out['text.foreground']
			if (format(next) === format(body)) break
			body = next
		}
		this.washBody = undefined
		return out
	}

	private solveStandardLadder(at: (s: number) => Color): Record<string, Color> {
		const surfaces = this.backgrounds('surfaces')
		const bg0 = this.bg0
		const out: Record<string, Color> = {}
		let below = 0
		for (const path of [...LADDER].reverse()) {
			const min = this.contrastOf(path)?.min
			if (min === undefined) throw new Error(`${path} has no contrast floor in the reference file`)
			const needBg0 = below ? below * LADDER_STEP + 0.01 : 0
			const ok = (c: Color) => this.minContrast(c, surfaces) >= min + MARGIN && contrast(c, bg0) >= needBg0 && this.passesPairs(c, path)
			if (!ok(at(2))) throw this.roomError(path, at(2), min + MARGIN, needBg0)
			let lo = 0
			let hi = 2
			for (let i = 0; i < 40; i++) {
				const mid = (lo + hi) / 2
				if (ok(at(mid))) hi = mid
				else lo = mid
			}
			let c = at(hi)
			for (let s = hi; !ok(c) && s <= 2; s += 0.002) c = at(s)
			out[path] = c
			below = contrast(c, bg0)
		}
		return out
	}

	/**
	 * The line the ladder is placed on: s 0–1 runs from the background to the ink, 1–2 on from
	 * the ink toward black or white.
	 */
	/** A point on the ladder's line (ladderLine). */
	ladderPoint(s: number): Color {
		return this.ladderLine()(s)
	}

	private ladderLine(): (s: number) => Color {
		const bg0 = this.bg0
		const ink = toOklch(this.ink)
		const from = toOklch(bg0).l
		// s 0–1: background → ink; 1–2: ink → black or white (chroma fading out), as hand-made
		// Solarized Light's strongest text goes past base03.
		const extreme = ink.l > from ? 1 : 0
		// Below the ink, hue and chroma blend in OKLab from the background's to the ink's, so quiet
		// text leans to the background's hue (hand-made Solarized Dark's cool greys under a warm ink).
		const bgLch = toOklch(bg0)
		const ab = (o: { c: number; h: number }) => [o.c * Math.cos((o.h * Math.PI) / 180), o.c * Math.sin((o.h * Math.PI) / 180)]
		const [ba, bb] = ab(bgLch)
		const [ia, ib] = ab(ink)
		const blend = (s: number) => {
			const a = ba + (ia - ba) * s
			const b = bb + (ib - bb) * s
			return { l: from + (ink.l - from) * s, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 }
		}
		return (s: number) =>
			quantize(fromOklch(s <= 1 ? blend(s) : { l: ink.l + (extreme - ink.l) * (s - 1), c: ink.c * (2 - s), h: ink.h }))
	}

	/**
	 * The faithful ladder is anchored on the palette's own body text: the seed's ink while it keeps
	 * its AA floor on every surface (else the nearest colour past it that does). Strong text goes
	 * LADDER_STEP over it where the line reaches; muted and subtle go LADDER_STEP under it each, or,
	 * when the AA floor leaves less room than that, split the room evenly with subtle on the floor.
	 * Disabled goes a step under subtle, down to its 3:1 floor.
	 */
	private solveFaithfulLadder(at: (s: number) => Color): Record<string, Color> {
		const surfaces = this.backgrounds('surfaces')
		const bg0 = this.bg0
		const [strong, body, muted, subtle, disabled] = LADDER
		const floor = (p: string) => this.contrastOf(p)!.min + MARGIN
		const onBg0 = (c: Color) => contrast(c, bg0)
		const passes = (c: Color, p: string) => this.minContrast(c, surfaces) >= floor(p) && this.passesPairs(c, p)
		// The lowest point in [lo, hi] where `ok` holds (it holds at hi).
		const lowest = (lo: number, hi: number, ok: (c: Color) => boolean) => {
			for (let i = 0; i < 40; i++) {
				const mid = (lo + hi) / 2
				if (ok(at(mid))) hi = mid
				else lo = mid
			}
			let c = at(hi)
			for (; !ok(c) && hi <= 2; hi += 0.002) c = at(hi)
			return { s: hi, c }
		}
		const out: Record<string, Color> = {}
		let sBody = 1
		out[body] = this.ink
		if (!passes(this.ink, body)) {
			if (!passes(at(2), body)) throw this.roomError(body, at(2), floor(body), 0)
			;({ s: sBody, c: out[body] } = lowest(1, 2, (c) => passes(c, body)))
			const short = this.minContrast(this.ink, surfaces) < floor(body)
				? `${this.minContrast(this.ink, surfaces).toFixed(2)}:1 on the surfaces`
				: `${Math.min(...this.pairFloors(body).map((p) => this.minContrast(this.ink, p.bgs))).toFixed(2)}:1 on the fills it sits on (textOnFill.ts)`
			this.notes.push({ path: body, note: `the seed's ink ${format(this.ink)} reaches only ${short}; body text moved to ${format(out[body])}` })
		}
		const B = onBg0(out[body])
		const wantStrong = B * LADDER_STEP + 0.01
		if (onBg0(at(2)) >= wantStrong) out[strong] = lowest(sBody, 2, (c) => onBg0(c) >= wantStrong && passes(c, strong)).c
		else {
			out[strong] = at(2)
			this.notes.push({ path: strong, note: `only ${(onBg0(at(2)) / B).toFixed(2)}× body text on bg-0 (the line ends at ${format(at(2))})` })
		}
		// The quietest colour that still keeps AA on every surface, and its contrast on the page.
		const floorPoint = onBg0(lowest(0, sBody, (c) => passes(c, subtle)).c)
		let wantMuted = B / LADDER_STEP
		let wantSubtle = wantMuted / LADDER_STEP
		if (wantSubtle < floorPoint) {
			wantMuted = Math.sqrt(B * floorPoint)
			wantSubtle = floorPoint
			this.notes.push({ path: subtle, note: `AA leaves ${(B / floorPoint).toFixed(2)}× between body text and the floor: muted and subtle split it (${Math.sqrt(B / floorPoint).toFixed(2)}× steps)` })
		}
		const m = lowest(0, sBody, (c) => passes(c, muted) && onBg0(c) >= wantMuted)
		out[muted] = m.c
		const sb = lowest(0, m.s, (c) => passes(c, subtle) && onBg0(c) >= wantSubtle)
		out[subtle] = sb.c
		const wantDisabled = onBg0(sb.c) / LADDER_STEP
		out[disabled] = lowest(0, sb.s, (c) => passes(c, disabled) && onBg0(c) >= wantDisabled).c
		// Where the fills a rung must keep AA on push two rungs together, the upper one moves up, so
		// neighbouring tiers stay TIER_STEP apart (states.ts) and never paint the same grey.
		for (const [lower, upper] of [[subtle, muted], [muted, body], [body, strong]]) {
			const need = onBg0(out[lower]) * TIER_STEP + 0.01
			if (onBg0(out[upper]) >= need) continue
			if (onBg0(at(2)) < need) {
				this.notes.push({ path: upper, note: `only ${(onBg0(at(2)) / onBg0(out[lower])).toFixed(2)}× ${lower} (the line ends at ${format(at(2))})` })
				out[upper] = at(2)
				continue
			}
			const moved = lowest(0, 2, (c) => passes(c, upper) && onBg0(c) >= need).c
			this.notes.push({ path: upper, note: `${onBg0(out[upper]).toFixed(2)}:1 sat within ${TIER_STEP}× of ${lower} (${onBg0(out[lower]).toFixed(2)}:1): moved to ${format(moved)}, ${onBg0(moved).toFixed(2)}:1` })
			out[upper] = moved
		}
		return out
	}

	/**
	 * The ladder can't fit: say which rung, what it needs and how far short even black or white
	 * falls, and whether the page itself or another surface is in the way.
	 */
	private roomError(path: string, best: Color, need: number, needBg0: number): Error {
		const surfaces = this.backgrounds('surfaces')
		const got = this.minContrast(best, surfaces)
		const worst = surfaces.reduce((w, b) => (this.minContrast(best, [b]) < this.minContrast(best, [w]) ? b : w))
		const onPage = contrast(best, this.bg0)
		const page = got < need ? format(worst.color) === format(this.bg0) : true
		const short = got < need ? `reaches ${got.toFixed(2)}:1 on ${worst.path} (${format(worst.color)}), ${(need - got).toFixed(2)} short of ${need.toFixed(2)}` : `reaches ${onPage.toFixed(2)}:1 on the page, ${(needBg0 - onPage).toFixed(2)} short of the ${needBg0.toFixed(2)}:1 it needs to stay ${LADDER_STEP}× the rung below`
		const fix = page
			? `The page (surface.bg-0, ${format(this.bg0)}) is too close to the text: ${this.scheme === 'dark' ? 'darken' : 'lighten'} the background, or use a lower contrast level.`
			: `${worst.path} is too close to the text: move it toward the page.`
		return new Error(`${this.who} ${path}: even ${format(best)} ${short}. ${fix}`)
	}

	/**
	 * A text surface must leave room for the whole ladder (even black or white must reach the top
	 * rung, under the glow's halo); if not, move it away from the ink. The top rung needs its own
	 * floor and LADDER_STEP times the rung below's, so a surface that only reaches the strongest
	 * floor (12:1) still fails: body text at 10:1 on it leaves the strongest text no room for 1.25×.
	 */
	private capSurface(path: string, v: Value): Value {
		if (!SURFACES.includes(path) || v.kind !== 'color' || path === 'surface.bg-0') return v
		// Faithful steps from the palette's body text, not up a fixed ladder: a surface only has to let some text keep AA.
		const strongest =
			this.level === 'faithful'
				? Math.max(...LADDER.map((p) => this.contrastOf(p)!.min)) + MARGIN + 0.02
				: [...LADDER].reverse().reduce((need, p) => Math.max((this.contrastOf(p)?.min ?? 0) + MARGIN, need * LADDER_STEP), 0) + 0.02
		if (v.color.a < 1) return this.capWash(path, v.color, strongest)
		const inkL = toOklch(this.ink).l
		const extreme = fromOklch({ ...toOklch(this.ink), l: inkL > toOklch(v.color).l ? 1 : 0 })
		const reaches = (c: Color) => this.minContrast(extreme, [{ color: c }]) >= strongest
		if (reaches(v.color)) return v
		const start = toOklch(v.color)
		const dir = inkL > start.l ? -1 : 1
		let c = v.color
		for (let l = start.l; l >= 0 && l <= 1; l += dir * 0.002) {
			c = quantize(fromOklch({ ...start, l }))
			if (reaches(c)) break
		}
		// A hover fill capped back onto the page can't be seen (states.ts FILL_BAND): step it the other
		// way, away from the ink, where text has more room, not less.
		if (FILL_PATHS.has(path) && contrast(c, this.bg0) < FILL_BAND.min + 0.01) {
			const page = toOklch(this.bg0)
			let away = this.bg0
			for (let l = page.l; l >= 0 && l <= 1 && contrast(away, this.bg0) < FILL_BAND.min + 0.01; l += dir * 0.002) away = quantize(fromOklch({ ...page, l }))
			this.notes.push({ path, note: `capped ${format(v.color)} → ${format(c)} so text can still reach ${strongest.toFixed(2)}:1 on it, which the page hides; stepped away from the ink to ${format(away)} instead` })
			return { kind: 'color', color: away }
		}
		this.notes.push({ path, note: `capped ${format(v.color)} → ${format(c)} so text can still reach ${strongest.toFixed(2)}:1 on it` })
		return { kind: 'color', color: c }
	}

	/** A translucent text surface (a wash over the page): weakened until text can reach `strongest` on it. */
	private capWash(path: string, wash: Color, strongest: number): Value {
		const extreme = fromOklch({ ...toOklch(this.ink), l: toOklch(this.ink).l > toOklch(this.bg0).l ? 1 : 0 })
		const reaches = (a: number) => this.minContrast(extreme, [{ color: over({ ...wash, a }, this.bg0) }]) >= strongest
		if (reaches(wash.a)) return { kind: 'color', color: wash }
		let a = wash.a
		while (a > 0 && !reaches(a)) a = Math.round((a - 0.01) * 1000) / 1000
		const out = { ...wash, a: Math.max(0, a) }
		this.notes.push({ path, note: `wash ${format(wash)} → ${format(out)} so text can still reach ${strongest.toFixed(2)}:1 on it` })
		return { kind: 'color', color: out }
	}

	/** Record each floor the reference files declare, with what the generated theme got. */
	checkFloors() {
		for (const [path] of this.tokens) {
			const floor = this.contrastOf(path)
			if (!floor) continue
			const c = this.color(path)
			const bgs = this.backgrounds(floor.on)
			const got = this.minContrast(c.a < 1 ? over(c, this.bg0) : c, bgs)
			this.floors.push({ path, min: floor.min, got: Math.round(got * 100) / 100, on: Array.isArray(floor.on) ? floor.on.join(', ') : floor.on })
		}
	}
}

/** The template for a value: the scheme reference's node, with `$value` replaced. */
function fill(template: Json, values: Map<string, unknown>, prefix: string[] = []): Json {
	const out: Json = {}
	for (const [key, value] of Object.entries(template)) {
		if (key.startsWith('$') || !value || typeof value !== 'object') {
			out[key] = value
			continue
		}
		const path = [...prefix, key].join('.')
		if ('$value' in (value as object)) {
			if (!values.has(path)) throw new Error(`no generated value for ${path}`)
			out[key] = { ...(value as Json), $value: values.get(path) }
		} else out[key] = fill(value as Json, values, [...prefix, key])
	}
	return out
}

const toJsonValue = (v: Value, elevation: boolean): unknown => {
	if (v.kind === 'ref') return `{${v.path}}`
	if (v.kind === 'text') return v.text
	if (v.kind === 'raw') return v.value
	if (elevation) {
		const r4 = (n: number) => Math.round(n * 10000) / 10000
		const o: Json = { colorSpace: 'srgb', components: [r4(v.color.r), r4(v.color.g), r4(v.color.b)] }
		if (v.color.a < 1) o.alpha = Math.round(v.color.a * 1000) / 1000
		return o
	}
	return format(v.color)
}

export type GeneratedTheme = { color: Json; elevation: Json; report: ThemeReport }

/** One seed → the theme's colour and elevation documents, plus what the generator did. */
export function generateTheme(seedDoc: Seed, refs: References, where = `themes/${seedDoc?.id}.json`, options: GenerateOptions = {}): GeneratedTheme {
	const seed = parseSeed(seedDoc, where)
	const ref = refs[seed.scheme]
	const tokens = tokensOf(ref.color)
	const elevation = tokensOf(ref.elevation)
	const rules: Record<string, Rule> = { ...COLOR_RULES, ...ELEVATION_RULES, ...LEVEL_RULES[seed.contrast] }
	const missing = [...tokens.keys(), ...elevation.keys()].filter((p) => !rules[p])
	if (missing.length) throw new Error(`theme generator: no rule for ${missing.join(', ')} (add one in packages/tokens/build/theme/rules.ts)`)
	const ctx = new Ctx(seed, tokens, elevation, rules, options.halo)

	// Overrides replace a rule's result, so later rules that read the token see the override.
	const overrides: ThemeReport['overrides'] = []
	for (const [path, o] of Object.entries(seed.overrides ?? {})) {
		if (!tokens.has(path) && !elevation.has(path)) throw new Error(`${where}: overrides.${path} isn't a token in the ${seed.scheme} reference files`)
		const { value, why } = o && typeof o === 'object' && !Array.isArray(o) && 'value' in o ? (o as { value: unknown; why: string }) : { value: o, why: undefined }
		overrides.push({ path, value, why })
		const parsed = typeof value === 'string' ? parseColor(value) : null
		const v: Value =
			typeof value === 'string' && /^\{[^}]+\}$/.test(value) ? { kind: 'ref', path: value.slice(1, -1) }
			: parsed ? { kind: 'color', color: parsed }
			: typeof value === 'string' ? { kind: 'text', text: value }
			: { kind: 'raw', value }
		rules[path] = () => v
	}

	const colorValues = new Map<string, unknown>()
	for (const path of tokens.keys()) colorValues.set(path, toJsonValue(ctx.value(path), false))
	const elevationValues = new Map<string, unknown>()
	for (const path of elevation.keys()) elevationValues.set(path, toJsonValue(ctx.value(path), true))
	ctx.checkFloors()

	const level = seed.contrast === 'standard' ? '' : ` Contrast level: ${seed.contrast}; the floors below are that level's.`
	const header = (kind: string) =>
		`Generated from tokens/themes/${seed.id}.json by the theme generator (packages/tokens/build/theme). Edit the seed, not this file: npm run tokens rewrites it. ${kind}${level}`
	const colorDoc = { $description: header('Colors.'), ...stripDescription(fill(ref.color, colorValues)) }
	const elevationDoc = { $description: header('Elevation.'), ...stripDescription(fill(ref.elevation, elevationValues)) }
	if (seed.contrast !== 'standard') for (const doc of [colorDoc, elevationDoc]) writeFloors(doc, ctx)
	return {
		color: colorDoc,
		elevation: elevationDoc,
		report: { id: seed.id, scheme: seed.scheme, contrast: seed.contrast, filled: seed.filled, notes: ctx.notes, overrides, floors: ctx.floors, ...(options.halo ? { halo: options.halo } : {}) },
	}
}

/** A non-standard level writes its own floors into the theme file, so tests and tools read the floors it was solved to. */
function writeFloors(doc: Json, ctx: Ctx) {
	for (const [path, node] of tokensOf(doc)) {
		const floor = ctx.contrastOf(path)
		if (!floor) continue
		const ext = (node.$extensions ?? {}) as Record<string, Record<string, unknown>>
		node.$extensions = { ...ext, 'com.parasolui': { ...ext['com.parasolui'], contrast: { ...floor } } }
	}
}

const stripDescription = (doc: Json): Json => {
	const { $description: _, ...rest } = doc
	return rest
}

/** Path → colour of a theme file's tokens, refs followed within the file (for diffs). */
export function resolvedColors(doc: Json, extra: Json[] = [], primitives: Map<string, unknown> = new Map()): Map<string, Color | string> {
	const all = new Map<string, unknown>()
	for (const d of [doc, ...extra]) for (const [p, n] of tokensOf(d)) all.set(p, n.$value)
	const out = new Map<string, Color | string>()
	const resolve = (v: unknown, depth = 0): Color | string => {
		if (typeof v === 'string') {
			const m = /^\{([^}]+)\}$/.exec(v)
			if (m && depth < 12) return resolve(all.has(m[1]) ? all.get(m[1]) : primitives.get(m[1]), depth + 1)
			return parseColor(v) ?? v
		}
		const o = v as { colorSpace?: string; components?: number[]; alpha?: number } | undefined
		if (o?.colorSpace === 'srgb' && o.components) return { r: o.components[0], g: o.components[1], b: o.components[2], a: o.alpha ?? 1 }
		if (o?.colorSpace === 'hsl' && o.components) {
			const [h, s, l] = [o.components[0] / 360, o.components[1] / 100, o.components[2] / 100]
			const q = l < 0.5 ? l * (1 + s) : l + s - l * s
			const p = 2 * l - q
			const ch = (t: number) => {
				t = (t + 1) % 1
				return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p
			}
			return { r: ch(h + 1 / 3), g: ch(h), b: ch(h - 1 / 3), a: o.alpha ?? 1 }
		}
		if (o?.colorSpace === 'oklch' && o.components) return fromOklch({ l: o.components[0], c: o.components[1], h: o.components[2] }, o.alpha ?? 1)
		return JSON.stringify(v)
	}
	for (const [p] of tokensOf(doc)) out.set(p, resolve(all.get(p)))
	return out
}

export { deltaE, format, mix }
