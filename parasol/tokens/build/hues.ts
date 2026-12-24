/**
 * Categorical hues (tokens/hues.json → hues.css, hues.ts) and the viewport size classes
 * (tokens/viewport.json → viewport.ts).
 *
 * A hue is an OKLCH angle and chroma. Its three roles come from one rule per colour scheme:
 *
 *   --parasol-hue-<n>        oklch(solidLightness  chroma               angle)   a dot, a bar, a fill
 *   --parasol-hue-<n>-text   oklch(textLightness   chroma × textChroma  angle)   text and icons
 *   --parasol-hue-<n>-tint   <solid> mixed tintMix% into --background            a soft backdrop
 *
 * Every theme gets them: a light-scheme theme (its `scheme` in resolver.json) takes the `light`
 * rule, a dark-scheme theme the `dark` one. The roles are declared again on each theme's selectors
 * because `var()` resolves where a custom property is declared (a scoped theme column needs its
 * own). Contrast in every theme: hues.test.ts.
 */
import { baseThemesOf, THEME_BASE_FILE, themeFileOf, type Part } from './css'
import { themeInfoOf } from './resolver'
import { HEADER_TEXT, selectorsOf, tsLiteral } from './shared'
import { TokenError, type BuildOptions, type ResolverDoc } from './types'

export interface HueScheme {
	/** OKLCH lightness of `-text`. */
	textLightness: number
	/** OKLCH lightness of the solid. */
	solidLightness: number
	/** `-text`'s chroma as a share of the hue's own. */
	textChroma: number
	/** How much of the solid the tint mixes into the page, in %. */
	tintMix: number
}

export interface HuesDoc {
	$description?: string
	hues: Record<string, { angle: number; chroma: number }>
	schemes: { light: HueScheme; dark: HueScheme }
	/** Chart series: hue names in their fixed order, and the series lightness per scheme. */
	charts?: { $description?: string; series: string[]; light: { lightness: number }; dark: { lightness: number } }
}

export interface ViewportDoc {
	$description?: string
	breakpoints: { phone: number; compact: number }
}

export const HUE_FILES = ['hues.css', 'hues.ts'] as const
export const VIEWPORT_FILES = ['viewport.ts'] as const

const NAME = /^[a-z][a-z0-9-]*$/
/** The hue with no hue of its own: a one-hue theme's `neutral` gives it the theme's. */
export const NEUTRAL = 'gray'

/** What a theme can set of its hues (resolver.json, the theme's `hues`). */
export type ThemeHues = Partial<Pick<HueScheme, 'solidLightness' | 'textLightness'>> & {
	/** A one-hue theme's own hue, which gray takes in it (an angle and a chroma, as in hues.json). */
	neutral?: { angle: number; chroma: number }
}
const LEVELS: [keyof HueScheme, string][] = [
	['textLightness', '--parasol-hue-l-text'],
	['solidLightness', '--parasol-hue-l-solid'],
	['textChroma', '--parasol-hue-c-text'],
	['tintMix', '--parasol-hue-tint-mix'],
]

function check(doc: HuesDoc) {
	const names = Object.keys(doc.hues ?? {})
	if (!names.length) throw new TokenError('hues.json: no hues')
	for (const n of names) {
		const h = doc.hues[n]
		if (!NAME.test(n)) throw new TokenError(`hues.json: ${n}: a hue name is lowercase letters, digits and dashes`)
		if (typeof h?.angle !== 'number' || typeof h.chroma !== 'number') throw new TokenError(`hues.json: ${n} needs an angle and a chroma (numbers)`)
	}
	for (const s of ['light', 'dark'] as const)
		for (const [k] of LEVELS) if (typeof doc.schemes?.[s]?.[k] !== 'number') throw new TokenError(`hues.json: schemes.${s}.${k} must be a number`)
	if (doc.charts) {
		const { series, light, dark } = doc.charts
		if (!Array.isArray(series) || !series.length) throw new TokenError('hues.json: charts.series must list hue names')
		for (const n of series) if (!doc.hues[n]) throw new TokenError(`hues.json: charts.series names ${n}, which isn't a hue`)
		if (typeof light?.lightness !== 'number' || typeof dark?.lightness !== 'number') throw new TokenError('hues.json: charts.light.lightness and charts.dark.lightness must be numbers')
	}
}

/**
 * Chart series --parasol-chart-<i> (1-based) in one scheme, plus -tint (an area or radar fill), and the
 * chart ink: axis labels, baseline, gridlines, bar tracks, the comparison series (a previous period)
 * and the change colours (--parasol-delta-up / -down and their tints). A theme that nudges its hue
 * solids moves its series by the same step.
 */
function chartRoles(doc: HuesDoc, scheme: 'light' | 'dark', solidNudge = 0): [string, string][] {
	if (!doc.charts) return []
	const out: [string, string][] = [['--parasol-chart-l', String(Math.round((doc.charts[scheme].lightness + solidNudge) * 1000) / 1000)]]
	doc.charts.series.forEach((n, i) => {
		out.push([`--parasol-chart-${i + 1}`, `oklch(var(--parasol-chart-l) var(--parasol-hue-${n}-c) var(--parasol-hue-${n}-h))`])
		out.push([`--parasol-chart-${i + 1}-tint`, `color-mix(in oklab, var(--parasol-chart-${i + 1}) 28%, transparent)`])
	})
	// Ink and surfaces, from the theme's own text and page so every theme gets them.
	out.push(
		['--parasol-chart-axis', 'var(--muted-foreground)'],
		['--parasol-chart-baseline', 'color-mix(in oklab, var(--foreground) 22%, transparent)'],
		['--parasol-chart-grid', 'color-mix(in oklab, var(--foreground) 9%, transparent)'],
		['--parasol-chart-track', 'color-mix(in oklab, var(--foreground) 7%, var(--background))'],
		['--parasol-chart-compare', 'color-mix(in oklab, var(--foreground) 40%, var(--background))'],
		['--parasol-delta-up', 'var(--success-text)'],
		['--parasol-delta-up-tint', 'color-mix(in oklab, var(--success-text) 14%, var(--background))'],
		['--parasol-delta-down', 'var(--destructive-text)'],
		['--parasol-delta-down-tint', 'color-mix(in oklab, var(--destructive-text) 14%, var(--background))'],
	)
	return out
}

function roles(names: string[], scheme: HueScheme): [string, string][] {
	const out: [string, string][] = LEVELS.map(([k, v]) => [v, k === 'tintMix' ? `${scheme[k]}%` : String(scheme[k])])
	for (const n of names) {
		const p = `--parasol-hue-${n}`
		out.push([p, `oklch(var(--parasol-hue-l-solid) var(${p}-c) var(${p}-h))`])
		out.push([`${p}-text`, `oklch(var(--parasol-hue-l-text) calc(var(${p}-c) * var(--parasol-hue-c-text)) var(${p}-h))`])
		out.push([`${p}-tint`, `color-mix(in oklab, var(${p}) var(--parasol-hue-tint-mix), var(--background))`])
	}
	return out
}

/**
 * Surfaces that are light paper in every theme: Paper mode's sheet and the menus opened from it
 * (@parasolui/ui paper.css). They take the light rule again, mixed into their own --background, so a
 * block's color, a highlight and the Color menu's swatches show on them as on a light page,
 * not the dark theme's (the roles resolve where they're declared, so the root's would stay dark).
 */
export const LIGHT_SCOPES = ['[data-parasol-paper-sheet]', '[data-parasol-paper-menu]']

const block = (selectors: string[], decls: [string, string][]) => `${selectors.join(',\n')} {\n${decls.map(([n, v]) => `\t${n}: ${v};\n`).join('')}}\n`

/**
 * hues.css, every theme's hues. With `part` (css.ts Part), only that part's: the base part (base.css) the shared angles,
 * the base themes' roles and the light scopes; a theme's part (themes/<id>.css) its own roles, on its own selectors.
 */
export function emitHuesCss(doc: HuesDoc, resolver: ResolverDoc, options: BuildOptions = {}, part?: Part): string {
	check(doc)
	const names = Object.keys(doc.hues)
	const mod = resolver.modifiers?.theme
	const all = Object.keys(mod?.contexts ?? {})
	const themes = part ? all.filter((t) => part.themes.includes(t)) : all
	const info = themeInfoOf(all, mod?.$extensions)
	const sel = selectorsOf(options, all).themes
	const of = (scheme: 'light' | 'dark') => [...new Set(themes.filter((t) => info[t].scheme === scheme).flatMap((t) => sel[t] ?? []))]
	const base: [string, string][] = names.flatMap((n) => [
		[`--parasol-hue-${n}-h`, String(doc.hues[n].angle)],
		[`--parasol-hue-${n}-c`, String(doc.hues[n].chroma)],
	])
	// A theme whose page sits too close to the scheme's lightness can nudge it (resolver.json,
	// the theme's `hues`); its block comes last, so it wins over the scheme's. A one-hue theme
	// (Hacker) gives its own hue as `neutral`, which gray takes there: an uncolored icon tile or
	// gray text keeps the theme's tint, as its option colors do, rather than turning plain gray.
	const given = (mod?.$extensions?.['com.parasolui']?.themes ?? {}) as Record<string, { hues?: ThemeHues } | undefined>
	const tuned = themes.flatMap((t) => {
		const own = given[t]?.hues
		if (!own) return []
		const { neutral, ...levels } = own
		for (const [k, v] of Object.entries(levels)) {
			if (!(k === 'solidLightness' || k === 'textLightness') || typeof v !== 'number') throw new TokenError(`resolver: theme ${t}'s hues may set solidLightness, textLightness (numbers) and neutral, not ${k}`)
		}
		if (neutral !== undefined && (typeof neutral?.angle !== 'number' || typeof neutral.chroma !== 'number')) throw new TokenError(`resolver: theme ${t}'s hues.neutral needs an angle and a chroma (numbers)`)
		const scheme = info[t].scheme
		const nudge = (levels.solidLightness ?? doc.schemes[scheme].solidLightness) - doc.schemes[scheme].solidLightness
		const decls: [string, string][] = Object.keys(levels).length ? [...roles(names, { ...doc.schemes[scheme], ...levels }), ...chartRoles(doc, scheme, nudge)] : []
		if (neutral) decls.push([`--parasol-hue-${NEUTRAL}-h`, String(neutral.angle)], [`--parasol-hue-${NEUTRAL}-c`, String(neutral.chroma)])
		return [block(sel[t] ?? [], decls)]
	})
	const scheme = (s: 'light' | 'dark') => (of(s).length ? [block(of(s), [...roles(names, doc.schemes[s]), ...chartRoles(doc, s)])] : [])
	const shared = !part || part.base
	return [
		`/* ${HEADER_TEXT} */\n`,
		...(part ? [] : ['/* Categorical hues (tokens/hues.json): --parasol-hue-<name> (solid), -text, -tint, and the chart series --parasol-chart-<n>, in every theme. */\n']),
		...(shared ? [block([':root'], base)] : []),
		...scheme('light'),
		...scheme('dark'),
		...tuned,
		...(shared ? [block(LIGHT_SCOPES, roles(names, doc.schemes.light))] : []),
	].join('\n')
}

/**
 * The hues cut by theme, to go after the tokens in each per-theme file (css.ts emitThemeFiles): `base.css`'s part and each
 * other theme's (`themes/<id>.css`), each without the generated-file header.
 */
export function emitHuesThemeParts(doc: HuesDoc, resolver: ResolverDoc, options: BuildOptions = {}): Record<string, string> {
	const mod = resolver.modifiers?.theme
	const themes = Object.keys(mod?.contexts ?? {})
	const info = themeInfoOf(themes, mod?.$extensions)
	const defaultTheme = (mod?.default as string | undefined) ?? themes[0]
	const base = baseThemesOf({ themes, defaultTheme, themeInfo: info })
	const strip = (css: string) => `/* Categorical hues (tokens/hues.json). */\n\n${css.replace(`/* ${HEADER_TEXT} */\n\n`, '')}`
	const out: Record<string, string> = { [THEME_BASE_FILE]: strip(emitHuesCss(doc, resolver, options, { base: true, themes: base })) }
	for (const t of themes) if (!base.includes(t)) out[themeFileOf(t)] = strip(emitHuesCss(doc, resolver, options, { base: false, themes: [t] }))
	return out
}

export function emitHuesTs(doc: HuesDoc): string {
	check(doc)
	const names = Object.keys(doc.hues)
	return `// ${HEADER_TEXT}

/**
 * The categorical hues (tokens/hues.json): colours for a kind of thing (a label, a tag, a
 * calendar, a chart series), never for a status. Each has three CSS roles in every theme:
 * \`--parasol-hue-<hue>\` (a dot, a bar, a fill), \`-text\` (text and icons, 4.5:1 on the page and on its
 * tint) and \`-tint\` (a soft backdrop). Import \`@parasolui/tokens/hues.css\` for the CSS.
 */
export const HUES = ${tsLiteral(names)} as const

export type Hue = (typeof HUES)[number]

/** The three CSS colours of a hue, for inline styles. */
export const hueVars = (hue: Hue) => ({
	solid: \`var(--parasol-hue-\${hue})\`,
	text: \`var(--parasol-hue-\${hue}-text)\`,
	tint: \`var(--parasol-hue-\${hue}-tint)\`,
})

/** Each hue's OKLCH angle and chroma. */
export const hueSources: Record<Hue, { angle: number; chroma: number }> = ${tsLiteral(doc.hues)}

/** The lightness and chroma rule each colour scheme applies to every hue. */
export const hueSchemes = ${tsLiteral(doc.schemes)} as const

/**
 * Chart series in their fixed order (\`--parasol-chart-1\` is the first). Assign them in order and never
 * cycle; a series past the last goes into Other.
 */
export const CHART_SERIES = ${tsLiteral(doc.charts?.series ?? [])} as const

/** The CSS colour of chart series \`i\` (0-based). */
export const chartColor = (i: number) => \`var(--parasol-chart-\${i + 1})\`
`
}

export function emitViewportTs(doc: ViewportDoc): string {
	const { phone, compact } = doc.breakpoints ?? ({} as ViewportDoc['breakpoints'])
	if (!(phone > 0 && compact > phone)) throw new TokenError('viewport.json: breakpoints.phone and breakpoints.compact must be numbers, phone < compact')
	return `// ${HEADER_TEXT}

/**
 * The window size classes (tokens/viewport.json), in CSS px of the window's width:
 *
 *   phone    < ${phone}px   one pane at a time, the sidebar is a drawer
 *   compact  < ${compact}px  panes side by side, the sidebar starts as a rail
 *   wide     the rest     the sidebar starts open
 *
 * In an app, read them through @parasolui/ui's \`viewport\` (reactive), not with your own media queries.
 */
export const BREAKPOINTS = ${tsLiteral(doc.breakpoints)} as const

export type SizeClass = 'phone' | 'compact' | 'wide'

/** The size class of a width in CSS px. */
export const sizeClassOf = (width: number): SizeClass => (width < BREAKPOINTS.phone ? 'phone' : width < BREAKPOINTS.compact ? 'compact' : 'wide')

/** A media query that matches below \`px\` (for matchMedia). */
export const below = (px: number) => \`(max-width: \${px - 0.02}px)\`
`
}

export function buildHues(doc: HuesDoc, resolver: ResolverDoc, options: BuildOptions = {}): Record<(typeof HUE_FILES)[number], string> {
	return { 'hues.css': emitHuesCss(doc, resolver, options), 'hues.ts': emitHuesTs(doc) }
}
