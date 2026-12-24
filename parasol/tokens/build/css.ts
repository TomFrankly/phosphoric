/**
 * tokens.css and aliases.css.
 *
 * tokens.css: theme-independent tokens on `:root`; themed ones on each theme's selectors (a token
 * that only *refers* to a themed one is repeated there too, because `var()` resolves where it is
 * declared); springs as their bezier with a `linear()` override under `@supports`, plus a
 * `-duration` companion (the settle time); a `prefers-reduced-motion` block that zeroes durations,
 * and the same zeroes under `:root[data-parasol-motion='reduced']` (the app's own switch).
 *
 * aliases.css: the older names. A `root` alias is `var(--token)` wherever the token is declared;
 * a `mode` alias (the --color-mode-* layer) is each theme's value on that theme's mode class.
 *
 * A high-contrast theme (resolver `contrast: "high"`) also gets HIGH_CONTRAST_CSS on its selectors, and the set then gets
 * the forced-colours block too (forcedColorsCss). Every theme sets its inactive icon filter (inactiveIconCss).
 */
import { cssOf, formatCss } from './format'
import { HEADER_TEXT, selectorsOf, springOf } from './shared'
import { TokenError, type Alias, type AliasDoc, type BuildOptions, type ScopedValue, type Token, type TokenSet } from './types'

type Decl = [name: string, value: string]

class Blocks {
	private order: string[] = []
	private map = new Map<string, { selectors: string[]; decls: Decl[] }>()
	add(selectors: string[], decl: Decl) {
		const key = selectors.join(',')
		if (!this.map.has(key)) {
			this.order.push(key)
			this.map.set(key, { selectors, decls: [] })
		}
		this.map.get(key).decls.push(decl)
	}
	get empty() {
		return this.order.length === 0
	}
	render(indent = '', selector: (s: string) => string = (s) => s): string {
		return this.order
			.map((k) => {
				const { selectors, decls } = this.map.get(k)
				const head = selectors.map((s) => indent + selector(s)).join(',\n')
				return `${head} {\n${decls.map(([n, v]) => `${indent}\t${n}: ${v};\n`).join('')}${indent}}\n`
			})
			.join('\n')
	}
}

const unique = (list: string[]) => [...new Set(list)]

/** The app's own reduced-motion switch: `:root` gains the attribute; any other selector sits under it. */
export const MOTION_REDUCED_ROOT = `:root[data-parasol-motion='reduced']`
function motionReducedSelector(s: string): string {
	return s.startsWith(':root') ? `${MOTION_REDUCED_ROOT}${s.slice(':root'.length)}` : `${MOTION_REDUCED_ROOT} ${s}`
}

function themeSelectors(set: TokenSet, options: BuildOptions, theme: string): string[] {
	const s = selectorsOf(options, set.themes).themes[theme]
	if (!s?.length) throw new TokenError(`no CSS selectors for theme ${theme} (options.selectors.themes)`)
	return s
}

/** CSS text of `token` in `theme`: refs as `var()` (default) or resolved. */
export function cssValue(set: TokenSet, token: Token, theme: string, options: BuildOptions = {}): string {
	const where = `${token.path}${set.themes.length > 1 ? ` (${theme})` : ''}`
	if (options.refs === 'resolve') return cssOf(token.type, token.values[theme], where)
	return formatCss(token.type, token.raw[theme], where, (p) => `var(${set.byPath.get(p).cssName})`)
}

/** CSS text of a token's value in a scope context: refs as `var()` (default) or resolved. */
function scopedCss(set: TokenSet, token: Token, v: ScopedValue, options: BuildOptions): string {
	if (options.refs === 'resolve') return cssOf(token.type, v.value, token.path)
	return formatCss(token.type, v.raw, token.path, (p) => `var(${set.byPath.get(p).cssName})`)
}

/**
 * Which part of the set a file carries (the per-theme files, themeFiles): `base` the theme-independent tokens and the
 * rules every theme shares, `themes` the themes whose blocks it holds. Undefined: everything (tokens.css, aliases.css).
 */
export type Part = { base: boolean; themes: string[] }

/** Where each theme's declaration of `token` goes: one entry for base tokens, one per theme otherwise. */
function placements(set: TokenSet, token: Token, options: BuildOptions, part?: Part): { theme: string; selectors: string[] }[] {
	if (!token.themed) return part && !part.base ? [] : [{ theme: set.defaultTheme, selectors: selectorsOf(options).base }]
	return (part ? set.themes.filter((t) => part.themes.includes(t)) : set.themes).map((theme) => ({ theme, selectors: themeSelectors(set, options, theme) }))
}

/** A token's Solid fallback (`$extensions.solid`), as CSS: refs as `var()` unless resolving. */
function solidCss(set: TokenSet, token: Token, options: BuildOptions): string {
	const at = `${token.path} (solid)`
	if (options.refs === 'resolve') return formatCss(token.type, token.extras.solid, at, (p) => cssOf(set.byPath.get(p).type, set.byPath.get(p).values[set.defaultTheme], at))
	return formatCss(token.type, token.extras.solid, at, (p) => {
		const target = set.byPath.get(p)
		if (!target) throw new TokenError(`${at}: {${p}} isn't a token`)
		return `var(${target.cssName})`
	})
}

const zeroesUnderReducedMotion = (t: Token) => t.tier !== 'primitive' && t.extras.reducedMotion !== 'keep'

/**
 * What a duration needs under reduced motion: `0ms`, its own value back (a `keep` duration that
 * is a `var()` of one that zeroes), or nothing (it already follows its target through `var()`).
 */
function reducedDecl(set: TokenSet, token: Token, theme: string, options: BuildOptions): string | undefined {
	const target = options.refs === 'resolve' ? undefined : token.aliasOf[theme]
	const isZero = (t: Token): boolean => {
		if (t.type !== 'duration') return false
		if (zeroesUnderReducedMotion(t)) return true
		const next = options.refs === 'resolve' ? undefined : t.aliasOf[theme]
		return next ? t.extras.reducedMotion !== 'keep' && isZero(set.byPath.get(next)) : false
	}
	const follows = target !== undefined && isZero(set.byPath.get(target))
	if (zeroesUnderReducedMotion(token)) return follows ? undefined : '0ms'
	if (follows && token.extras.reducedMotion === 'keep') return cssOf(token.type, token.values[theme], token.path)
	return undefined
}

export function emitCss(set: TokenSet, options: BuildOptions = {}, part?: Part): string {
	const main = new Blocks()
	const springs = new Blocks()
	const reduced = new Blocks()
	const solid = new Blocks()

	for (const token of set.tokens) {
		const spring = token.type === 'cubicBezier' ? springOf(set, token, options) : undefined
		for (const { theme, selectors } of placements(set, token, options, part)) {
			main.add(selectors, [token.cssName, cssValue(set, token, theme, options)])
			if (spring) {
				const own = spring.owner === token
				const duration = own || options.refs === 'resolve' ? `${spring.settleMs}ms` : `var(${spring.owner.cssName}-duration)`
				main.add(selectors, [`${token.cssName}-duration`, duration])
				if (own || options.refs === 'resolve') springs.add(selectors, [token.cssName, spring.linear])
				if (zeroesUnderReducedMotion(token) && (own || options.refs === 'resolve')) reduced.add(selectors, [`${token.cssName}-duration`, '0ms'])
			}
			if (token.extras.solid !== undefined) solid.add(selectors, [token.cssName, solidCss(set, token, options)])
			const zero = token.type === 'duration' ? reducedDecl(set, token, theme, options) : undefined
			if (zero !== undefined) reduced.add(selectors, [token.cssName, zero])
		}
	}

	// Scope contexts (density: desktop) after the themes, so on the same element they win.
	for (const scope of part && !part.base ? [] : set.scopes) {
		for (const ctx of scope.contexts) {
			for (const token of set.tokens) {
				const v = token.scoped?.[scope.name]?.[ctx]
				if (v) main.add(scope.info[ctx].selectors, [token.cssName, scopedCss(set, token, v, options)])
			}
		}
	}

	const parts = [`/* ${HEADER_TEXT} */\n`]
	if (!main.empty) parts.push(main.render())
	const isHigh = (theme: string) => set.themeInfo[theme]?.contrast === 'high'
	const high = set.themes.filter((theme) => isHigh(theme) && (!part || part.themes.includes(theme)))
	// A set with a high contrast theme draws states with an edge; forced colours get the same edges in system colours.
	if (high.length) parts.push(highContrastCss(high.flatMap((theme) => themeSelectors(set, options, theme))))
	if ((!part || part.base) && set.themes.some(isHigh)) parts.push(forcedColorsCss())
	// In a set with a one-hue theme, every theme says how an inactive window greys its icons; the one-hue one's keep their hue.
	const here = set.themes.filter((theme) => !part || part.themes.includes(theme))
	const mono = (theme: string) => !!set.themeInfo[theme]?.monochrome
	const selectorsOf = (themes: string[]) => themes.flatMap((theme) => themeSelectors(set, options, theme))
	if (here.length && set.themes.some(mono)) parts.push(inactiveIconCss(selectorsOf(here.filter((t) => !mono(t))), selectorsOf(here.filter(mono))))
	if (!springs.empty) parts.push(`/* Springs: the bezier above is the fallback where linear() isn't supported. */\n@supports (transition-timing-function: linear(0, 1)) {\n${springs.render('\t')}}\n`)
	if (!reduced.empty) {
		parts.push(`/* Reduced motion from the app (design rule 74): the same zeroes under <html data-parasol-motion="reduced">, which @parasolui/ui's setMotion() sets. */\n${reduced.render('', motionReducedSelector)}`)
		parts.push(`@media (prefers-reduced-motion: reduce) {\n${reduced.render('\t')}}\n`)
	}
	if (!solid.empty) parts.push(`/* Solid fallbacks (design rule 33): no glass where the user asked for less transparency or plain colours. */\n@media (prefers-reduced-transparency: reduce), (forced-colors: active) {\n${solid.render('\t')}}\n`)
	return parts.join('\n')
}

/**
 * The filter on an inactive window's sidebar icons (DesktopShell), set by every theme so a theme's
 * own file draws as all themes together do: grayscale, except in a one-hue theme (resolver
 * `monochrome`, Hacker), where it would take away the one hue every icon is drawn in; there they
 * only fade, as its text does.
 */
export function inactiveIconCss(grey: string[], mono: string[]): string {
	const block = (selectors: string[], value: string) => (selectors.length ? `${selectors.join(',\n')} {\n\t--parasol-inactive-icon-filter: ${value};\n}\n` : '')
	return `/* An inactive window's icons: grey, but a one-hue theme's keep their hue (DesktopShell). */\n${block(grey, 'grayscale(1)')}${block(mono, 'none')}`
}

/**
 * What can be pressed: only these draw the selected edge for `aria-current`. A current marker on plain text (the page name
 * at the end of a breadcrumb, a heading) says where you are, for a screen reader; it isn't a control, so no box.
 */
const CONTROLS = 'a, button, summary, [tabindex], [role="button"], [role="link"], [role="tab"], [role="option"], [role="treeitem"], [role="row"], [role^="menuitem"], [data-hoverable]'
/**
 * What a high-contrast theme adds beyond its colours (WCAG AAA, docs/authoring/adding-a-theme.md):
 * a 3px focus ring with a 2px gap, and selected, pressed and current states drawn with an inset
 * edge in the strong text colour, so a state is never shown by colour alone. Checkboxes, switches
 * and menu items already show theirs with a shape (a tick, the thumb), so they don't get the edge;
 * a focused control shows the focus ring instead.
 */
export const HIGH_CONTRAST_SELECTED = ['[aria-selected="true"]', '[aria-pressed="true"]', `:is(${CONTROLS})[aria-current]:not([aria-current="false"])`, '[aria-checked="true"]', '[data-state="active"]', '[data-active]', '[data-selected="true"]', '[data-selected=""]']
/**
 * What a High Contrast theme outlines on hover (1px, inset, no fill change: the fills stay within the 14:1 and 18:1 text floors).
 * One rule for the kit and the app: buttons, links, tabs, options, rows and menu items, and a menu item the arrow keys are on
 * (`data-highlighted`, one highlight for pointer and keyboard). Anything selected keeps its 2px edge; a focused control its ring.
 * A list whose `aria-selected` row only follows the pointer or arrow keys (the launcher, filter choices, draft and destination
 * pickers, mentions: ARIA's active descendant, not a chosen value) marks that row `data-highlight`, so it gets the hover outline.
 */
export const HIGH_CONTRAST_HOVER = ['button', 'a[href]', 'summary', '[role="button"]', '[role="link"]', '[role="tab"]', '[role="option"]', '[role="treeitem"]', '[role="row"][tabindex]', '[role^="menuitem"]', '[data-hoverable]']
const HIGH_CONTRAST_HOVER_EXCEPT = ['[disabled]', '[aria-disabled="true"]', '[data-disabled]', ':focus-visible']
/** A kit menu the pointer has (pointer-intent.ts sets data-pointer-idle while the keys have it). */
const POINTER_MENU = '[data-parasol-menu]:not([data-pointer-idle]), [data-parasol-menu][data-pointer-idle="scroll"]'
const HIGH_CONTRAST_EXCEPT = ['[role="checkbox"]', '[role="switch"]', '[role^="menuitem"]', '[data-highlight]', ':focus-visible']

/**
 * The selected edge and the hover edge, under `scope` (a theme's selectors, or none for forced colours): `strong` draws
 * the 2px selected edge, `edge` the 1px hover one.
 */
function stateEdges(scope: string, strong: string, edge: string): string[] {
	return [
		`${scope}:is(${HIGH_CONTRAST_SELECTED.join(', ')}):not(${HIGH_CONTRAST_EXCEPT.join(', ')}) {`,
		`\toutline: 2px solid ${strong};`,
		'\toutline-offset: -2px;',
		'}',
		`${scope}:is(${HIGH_CONTRAST_HOVER.map((h) => `${h}:hover`).join(', ')}, [data-highlighted]):not(${[...HIGH_CONTRAST_SELECTED, ...HIGH_CONTRAST_HOVER_EXCEPT].join(', ')}),`,
		`${scope}[data-highlight]:not(${HIGH_CONTRAST_HOVER_EXCEPT.join(', ')}),`,
		// A kit menu row the pointer focused (the menu has no data-pointer-idle): twglobal.css drops
		// its ring, since the pointer has the menu; here it gets the hover edge instead.
		`${scope}:is(${POINTER_MENU}) :is([role^="menuitem"], [role="option"])[data-highlighted]:focus-visible:not(${HIGH_CONTRAST_HOVER_EXCEPT.slice(0, -1).join(', ')}) {`,
		`\toutline: 1px solid ${edge};`,
		'\toutline-offset: -1px;',
		'}',
	]
}

function highContrastCss(selectors: string[]): string {
	const themes = selectors.join(', ')
	return [
		'/* High contrast themes: a thicker focus ring, and states shown by an edge as well as colour. */',
		`${selectors.join(',\n')} {`,
		'\t--parasol-focus-ring-width: 3px;',
		'\t--parasol-focus-ring-offset: 2px;',
		'\t--parasol-focus-ring-offset-inset: -3px;',
		'}',
		...stateEdges(`:is(${themes}) `, 'var(--foreground-strong)', 'var(--foreground)'),
		'',
	].join('\n')
}

/**
 * Floating surfaces whose only edge is a shadow (a menu, a popover, a dialog, a toast). Forced colours drop every shadow
 * and paint the surface the same Canvas as the page, so they get a 1px outline there instead.
 */
export const FORCED_COLORS_SURFACES = [
	'[data-parasol-menu]',
	'[data-slot="popover-content"]',
	'[data-slot="dropdown-menu-content"]',
	'[data-slot="dropdown-menu-sub-content"]',
	'[data-slot="select-content"]',
	'[data-slot="combobox-content"]',
	'[data-slot="tooltip-content"]',
	'[data-slot="dialog-content"]',
	'.parasol-toast',
]

/**
 * Forced colours (Windows contrast themes, flourish 43): the browser repaints every fill in Canvas, so a selected row,
 * tab, segment or card and a menu's highlighted item look like the rest. The same edges as a high contrast theme, in
 * the system's own colours (Highlight for selected, CanvasText for hover), and an outline on shadow-edged surfaces.
 * The focus ring is left to the theme's tokens, which the browser repaints itself.
 */
export function forcedColorsCss(): string {
	const body = [...stateEdges('', 'Highlight', 'CanvasText'), `${FORCED_COLORS_SURFACES.join(', ')} {`, '\toutline: 1px solid CanvasText;', '}']
	return ['/* Forced colours: selected and highlighted states drawn with an edge, and floating surfaces outlined (flourish 43). */', '@media (forced-colors: active) {', ...body.map((l) => `\t${l}`), '}', ''].join('\n')
}

/** aliases.json → aliases, checked for shape. `$`-keys (`$schema`, `$description`) are skipped. */
export function parseAliases(doc: AliasDoc | undefined): Alias[] {
	if (doc === undefined) return []
	if (typeof doc !== 'object' || doc === null || Array.isArray(doc)) throw new TokenError('aliases.json must be an object')
	const out: Alias[] = []
	for (const [name, entry] of Object.entries(doc)) {
		if (name.startsWith('$')) continue
		if (!/^--[a-zA-Z0-9_-]+$/.test(name)) throw new TokenError(`aliases.json: ${name} isn't a CSS custom property`)
		const raw = typeof entry === 'string' ? { token: entry } : entry
		if (typeof raw !== 'object' || raw === null || typeof raw.token !== 'string') throw new TokenError(`aliases.json: ${name} must map to a token path or { "token": … }`)
		const scope = 'scope' in raw && raw.scope !== undefined ? raw.scope : 'root'
		if (scope !== 'root' && scope !== 'mode') throw new TokenError(`aliases.json: ${name} has an unknown scope ${scope}`)
		out.push({ name, token: raw.token.replace(/^\{(.*)\}$/, '$1'), scope })
	}
	return out
}

/** Throws when an alias points nowhere or takes a token's own name. */
export function checkAliases(set: TokenSet, aliases: Alias[]): void {
	const names = new Map(set.tokens.map((t) => [t.cssName, t.path]))
	for (const a of aliases) {
		if (!set.byPath.has(a.token)) throw new TokenError(`aliases.json: ${a.name} → ${a.token}, which doesn't exist`)
		if (names.has(a.name)) throw new TokenError(`aliases.json: ${a.name} is already the name of ${names.get(a.name)}`)
	}
}

export function emitAliasesCss(set: TokenSet, aliases: Alias[], options: BuildOptions = {}, part?: Part): string {
	checkAliases(set, aliases)
	const blocks = new Blocks()
	const sel = selectorsOf(options, set.themes)
	const themes = part ? set.themes.filter((t) => part.themes.includes(t)) : set.themes
	for (const a of aliases) {
		const token = set.byPath.get(a.token)
		if (a.scope === 'mode') {
			if (token.scoped) throw new TokenError(`aliases.json: ${a.name} is a mode alias of ${a.token}, which a scope context changes; make it a root alias`)
			for (const theme of themes) {
				const modes = sel.modes[theme]
				if (!modes?.length) throw new TokenError(`no mode selectors for theme ${theme} (options.selectors.modes), needed by ${a.name}`)
				blocks.add(modes, [a.name, cssOf(token.type, token.values[theme], `${a.name} (${theme})`)])
			}
		} else if (options.refs === 'resolve') {
			for (const { theme, selectors } of placements(set, token, options, part)) blocks.add(selectors, [a.name, cssValue(set, token, theme, options)])
		} else {
			const selectors = token.themed ? unique(themes.flatMap((t) => themeSelectors(set, options, t))) : part && !part.base ? [] : sel.base
			if (selectors.length) blocks.add(selectors, [a.name, `var(${token.cssName})`])
		}
	}
	// A root alias resolves where it's declared, so one of a token a scope context changes is declared there too.
	for (const scope of part && !part.base ? [] : set.scopes) {
		for (const ctx of scope.contexts) {
			for (const a of aliases) {
				const token = set.byPath.get(a.token)
				const v = a.scope === 'root' ? token.scoped?.[scope.name]?.[ctx] : undefined
				if (v) blocks.add(scope.info[ctx].selectors, [a.name, options.refs === 'resolve' ? cssOf(token.type, v.value, a.name) : `var(${token.cssName})`])
			}
		}
	}
	return [`/* ${HEADER_TEXT} */\n`, ...(blocks.empty ? [] : [blocks.render()])].join('\n')
}

/**
 * shadcn.css: one import for a shadcn-svelte app, in place of its stock `:root` / `.dark` block.
 * Light is the default; `.dark` (or `.dark-mode`) on <html> is dark. The app keeps its own
 * `@theme inline` block, which maps the names to Tailwind colours.
 */
export function emitShadcnCss(): string {
	return `/* ${HEADER_TEXT} */\n\n@import './tokens.css';\n@import './aliases.css';\n`
}

/** Where the per-theme files go (themeFiles): the base file, and each theme's beside it. */
export const THEME_BASE_FILE = 'base.css'
export const themeFileOf = (theme: string) => `themes/${theme}.css`

/**
 * What base.css says on :root: the page has the base themes only, so @parasolui/ui's theme state loads any other theme's
 * file when it is shown (an app on every theme's tokens has no such marker, and loads nothing).
 */
export const THEME_FILES_MARKER = `/* The page has these themes only: @parasolui/ui's theme state loads another theme's file (themes/<id>.css) when it is shown. */
:root {
\t--parasol-theme-files: on;
}
`

/**
 * The themes base.css carries: the default, and the first theme of the other colour scheme (Light and Dark), the two a
 * new visitor's System choice shows. Every other theme has its own file.
 */
export function baseThemesOf(set: { themes: string[]; defaultTheme: string; themeInfo: Record<string, { scheme?: string }> }): string[] {
	const scheme = set.themeInfo[set.defaultTheme]?.scheme
	const other = set.themes.find((t) => set.themeInfo[t]?.scheme !== scheme)
	return other ? [set.defaultTheme, other] : [set.defaultTheme]
}

/**
 * tokens.css and aliases.css cut by theme, for an app that loads only the theme on screen (@parasolui/ui's theme sheets).
 * `base.css` is what every page needs: the theme-independent tokens, the default theme (it is `:root`, the fallback
 * under every other) and the default dark one (baseThemesOf), the density contexts and the forced-colours rules.
 * `themes/<id>.css` is one other theme: its tokens and aliases, springs, reduced-motion zeroes, solid fallbacks and, for a
 * high contrast theme, its edges. base.css then a theme's file declare exactly what tokens.css then aliases.css declare
 * for that theme, in the same order.
 */
export function emitThemeFiles(set: TokenSet, aliases: Alias[], options: BuildOptions = {}): Record<string, string> {
	const file = (part: Part) => `${emitCss(set, options, part)}\n${emitAliasesCss(set, aliases, options, part).replace(`/* ${HEADER_TEXT} */\n\n`, '')}`
	const base = baseThemesOf(set)
	const out: Record<string, string> = { [THEME_BASE_FILE]: `${file({ base: true, themes: base })}\n${THEME_FILES_MARKER}` }
	for (const theme of set.themes) if (!base.includes(theme)) out[themeFileOf(theme)] = file({ base: false, themes: [theme] })
	return out
}
