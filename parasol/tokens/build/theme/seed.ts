/**
 * A theme seed (packages/tokens/tokens/themes/<id>.json): the dozen or so colours a theme is made
 * from. The generator (derive.ts) turns it into semantic/color.<id>.json and
 * elevation.<id>.json. See docs/authoring/adding-a-theme.md.
 */
import { parseColor, type Color } from './color'

/** The hue swatches a seed can name. Tags, highlights, charts and code syntax come from these. */
export const HUE_NAMES = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink', 'brown', 'gray'] as const
export type HueName = (typeof HUE_NAMES)[number]

/** Which hue each code syntax role takes. The default is Light's (keyword pink, string green, …). */
/**
 * How hard the generator pushes text contrast (docs/authoring/adding-a-theme.md, Contrast levels).
 * `faithful` keeps a palette's own body text over the WCAG AA floors; `standard` is the kit's
 * ladder (Light, Dark, Sepia); `high` is WCAG AAA with solid surfaces and stronger edges.
 */
export const CONTRAST_LEVELS = ['faithful', 'standard', 'high'] as const
export type ContrastLevel = (typeof CONTRAST_LEVELS)[number]

export type Syntax = { keyword: HueName; string: HueName; number: HueName; title: HueName; attr: HueName; comment: HueName }
export const DEFAULT_SYNTAX: Syntax = { keyword: 'red', string: 'green', number: 'blue', title: 'purple', attr: 'orange', comment: 'gray' }

/** A token value an override may set: a colour string, a `{ref}`, or a DTCG colour/shadow object. */
export type OverrideValue = string | number | Record<string, unknown> | unknown[]
export type Override = OverrideValue | { value: OverrideValue; why: string }

export type Seed = {
	$description?: string
	/** The resolver context this seed writes (`synthwave` → semantic/color.synthwave.json). */
	id: string
	scheme: 'light' | 'dark'
	/** The contrast level (CONTRAST_LEVELS). Left out: `standard`. */
	contrast?: ContrastLevel
	colors: {
		/** The page: surface.bg-0. */
		background: string
		/** Cards, sidebar (surface.bg-1). Optional: stepped from background. */
		surface1?: string
		/** Wells (surface.bg-2). Optional: stepped from background. */
		surface2?: string
		/** The hover surface. Optional: stepped from background. */
		hover?: string
		/** The ink: the most contrasting text colour. Text roles are solved between it and the background. */
		foreground: string
		accent: string
		danger: string
		warning: string
		success: string
		info: string
		/** Tag, highlight and chart hues. Missing ones are filled in (fillHues). */
		hues: Partial<Record<HueName, string>>
	}
	/** Code syntax colours by hue (merged over DEFAULT_SYNTAX). */
	syntax?: Partial<Syntax>
	/** Token path → value. Applied last; each should say why (`{ value, why }`). */
	overrides?: Record<string, Override>
}

export type ParsedSeed = Omit<Seed, 'colors' | 'syntax' | 'contrast'> & {
	contrast: ContrastLevel
	colors: Record<'background' | 'foreground' | 'accent' | 'danger' | 'warning' | 'success' | 'info', Color> & {
		surface1?: Color
		surface2?: Color
		hover?: Color
		hues: Record<HueName, Color>
	}
	/** Hues the seed didn't give, and what they were filled from. */
	filled: Partial<Record<HueName, string>>
	syntax: Syntax
}

const REQUIRED = ['background', 'foreground', 'accent', 'danger', 'warning', 'success', 'info'] as const

/** Check a seed and parse its colours. Throws one error that lists every problem. */
export function parseSeed(seed: Seed, where = 'seed'): ParsedSeed {
	const problems: string[] = []
	const colour = (key: string, value: unknown): Color | undefined => {
		if (typeof value !== 'string') {
			problems.push(`${key}: expected a colour string, got ${JSON.stringify(value)}`)
			return undefined
		}
		const c = parseColor(value)
		if (!c || c.a !== 1) problems.push(`${key}: "${value}" isn't an opaque #hex or rgb() colour`)
		return c ?? undefined
	}
	if (!seed || typeof seed !== 'object') throw new Error(`${where}: not an object`)
	if (typeof seed.id !== 'string' || !/^[a-z][a-zA-Z0-9]*$/.test(seed.id)) problems.push(`id: expected a camelCase name like "synthwave", got ${JSON.stringify(seed.id)}`)
	if (seed.scheme !== 'light' && seed.scheme !== 'dark') problems.push(`scheme: expected "light" or "dark", got ${JSON.stringify(seed.scheme)}`)
	if (seed.contrast !== undefined && !(CONTRAST_LEVELS as readonly string[]).includes(seed.contrast)) {
		problems.push(`contrast: expected ${CONTRAST_LEVELS.map((l) => `"${l}"`).join(', ')} or left out, got ${JSON.stringify(seed.contrast)}`)
	}
	const colors = seed.colors ?? ({} as Seed['colors'])
	const parsed: Record<string, Color | undefined> = {}
	for (const key of REQUIRED) {
		if (colors[key] === undefined) problems.push(`colors.${key} is required`)
		else parsed[key] = colour(`colors.${key}`, colors[key])
	}
	for (const key of ['surface1', 'surface2', 'hover'] as const) if (colors[key] !== undefined) parsed[key] = colour(`colors.${key}`, colors[key])
	const hues: Partial<Record<HueName, Color>> = {}
	for (const [name, value] of Object.entries(colors.hues ?? {})) {
		if (!(HUE_NAMES as readonly string[]).includes(name)) problems.push(`colors.hues.${name}: unknown hue (use ${HUE_NAMES.join(', ')})`)
		else hues[name as HueName] = colour(`colors.hues.${name}`, value)
	}
	for (const [role, hue] of Object.entries(seed.syntax ?? {})) {
		if (!(role in DEFAULT_SYNTAX)) problems.push(`syntax.${role}: unknown role (use ${Object.keys(DEFAULT_SYNTAX).join(', ')})`)
		if (!(HUE_NAMES as readonly string[]).includes(hue as string)) problems.push(`syntax.${role}: unknown hue "${hue}"`)
	}
	for (const [path, o] of Object.entries(seed.overrides ?? {})) {
		if (o && typeof o === 'object' && !Array.isArray(o) && 'value' in o && typeof (o as { why?: unknown }).why !== 'string') problems.push(`overrides.${path}: { value, why } needs a why`)
	}
	if (problems.length) throw new Error(`${where}:\n  - ${problems.join('\n  - ')}`)

	const bg = parsed.background!
	const fg = parsed.foreground!
	const lum = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
	if ((seed.scheme === 'dark') !== lum(bg) < lum(fg)) {
		throw new Error(`${where}: scheme is "${seed.scheme}" but the background is ${lum(bg) < lum(fg) ? 'darker' : 'lighter'} than the foreground`)
	}
	const filled: ParsedSeed['filled'] = {}
	const full = fillHues(hues, { accent: parsed.accent!, danger: parsed.danger!, warning: parsed.warning!, success: parsed.success!, info: parsed.info!, background: bg, foreground: fg }, filled)
	return {
		...seed,
		contrast: seed.contrast ?? 'standard',
		colors: { ...(parsed as ParsedSeed['colors']), hues: full },
		filled,
		syntax: { ...DEFAULT_SYNTAX, ...seed.syntax },
	}
}

/** Fill the hues a seed left out: from the status colours first, then from a neighbour. */
function fillHues(
	hues: Partial<Record<HueName, Color>>,
	seed: Record<'accent' | 'danger' | 'warning' | 'success' | 'info' | 'background' | 'foreground', Color>,
	filled: Partial<Record<HueName, string>>,
): Record<HueName, Color> {
	const out = { ...hues }
	const take = (name: HueName, from: string, value: Color | undefined) => {
		if (out[name] || !value) return
		out[name] = value
		filled[name] = from
	}
	take('red', 'danger', seed.danger)
	take('orange', 'warning', seed.warning)
	take('green', 'success', seed.success)
	take('cyan', 'info', seed.info)
	take('blue', 'accent', seed.accent)
	take('yellow', 'orange', out.orange)
	take('purple', 'blue', out.blue)
	take('pink', 'red', out.red)
	// Brown: orange, darker and greyer. Grey: halfway from the background to the ink.
	if (!out.brown && out.orange) {
		const o = out.orange
		out.brown = { r: o.r * 0.7, g: o.g * 0.62, b: o.b * 0.55, a: 1 }
		filled.brown = 'orange, darkened'
	}
	take('gray', 'background/foreground midpoint', {
		r: (seed.background.r + seed.foreground.r) / 2,
		g: (seed.background.g + seed.foreground.g) / 2,
		b: (seed.background.b + seed.foreground.b) / 2,
		a: 1,
	})
	return out as Record<HueName, Color>
}
