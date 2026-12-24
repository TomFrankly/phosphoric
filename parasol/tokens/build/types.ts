/**
 * Types shared by the generator. Pure TS (rule R1): the same modules run in Node (cli.mjs) and in
 * the browser (the UI Canvas previews the generator's own output).
 */

export type Tier = 'primitive' | 'semantic' | 'component'
export const TIERS: readonly Tier[] = ['primitive', 'semantic', 'component']

/** The kit's own `$extensions` key. */
export const EXT = 'com.parasolui'

/** A spring as the iOS app passes it to Reanimated `withSpring`. */
export interface Spring {
	stiffness: number
	damping: number
	mass: number
}

/** What may sit under `$extensions["com.parasolui"]` on a token or a group. */
export interface ParasolExtensions {
	/**
	 * The CSS custom property. On a token: its full name (`--muted-foreground`). On a group: the
	 * prefix its children append `-<key>` to (`--parasol-duration` → `--parasol-duration-fast`); `--`
	 * drops the group from the name (`text` with `--` → `--muted-foreground`).
	 */
	css?: string
	/** The key in native.ts (`mutedForeground`), or false to leave the token out. */
	native?: string | false
	/** On a cubicBezier token: the spring it stands in for. The bezier is the CSS fallback. */
	spring?: { stiffness: number; damping: number; mass?: number }
	/** On a duration: `keep` leaves it alone under reduced motion (crossfades). Default zeroes it. */
	reducedMotion?: 'zero' | 'keep'
	/**
	 * Its Solid fallback: the value it takes under `prefers-reduced-transparency: reduce` and
	 * `forced-colors: active` (a glass fill made opaque, a backdrop blur made `none`). Design rule 33.
	 */
	solid?: unknown
	/** Anything else (contrast floors, notes) is passed through to tokens.ts as `meta`. */
	[key: string]: unknown
}

/** One token as a single source file defines it, before refs are resolved. */
export interface TokenDef {
	/** Dot path, `text.muted-foreground`. */
	path: string
	/** The token's own `$type`. */
	type: string | undefined
	/** The nearest group's `$type`. DTCG order: own type, then a pure alias's target type, then this. */
	groupType: string | undefined
	/** `$value` as written: may hold `{refs}` anywhere. */
	value: unknown
	description?: string
	deprecated?: boolean | string
	/** `$extensions["com.parasolui"]`, merged down from groups for `css` only. */
	extras: ParasolExtensions
	/** The CSS custom property name. */
	cssName: string
	/** Where it came from, for error messages: `semantic/color.dark.json`. */
	source: string
	tier: Tier
}

/** A token after theme combination and ref resolution. */
export interface Token {
	path: string
	cssName: string
	type: string
	tier: Tier
	description?: string
	deprecated?: boolean | string
	extras: ParasolExtensions
	/** True when any theme defines it differently or it depends on a token that does. */
	themed: boolean
	/** Per theme: the definition as written (refs kept). */
	raw: Record<string, unknown>
	/** Per theme: the value with every ref replaced, normalized (see normalize.ts). */
	values: Record<string, unknown>
	/** Per theme: the path this token is a pure alias of, if it is one. */
	aliasOf: Record<string, string | undefined>
	/** Per theme: every token path the definition references directly. */
	refs: Record<string, string[]>
	/** Per theme: the file that declares the winning definition, `semantic/color.dark.json`. */
	sources: Record<string, string>
	/**
	 * Scope modifiers (density): modifier → context → this token's definition there, for each
	 * non-default context that changes its value (it overrides it, or refers to one that does).
	 * Only theme-independent tokens can have one.
	 */
	scoped?: Record<string, Record<string, ScopedValue>>
}

/** A token's value in a scope modifier's context (density: desktop). */
export interface ScopedValue {
	/** As written (refs kept). */
	raw: unknown
	/** Resolved. */
	value: unknown
	/** The file that declares it there, or the token's own file when it only follows a ref. */
	source: string
}

/**
 * A modifier other than the theme: a scope a subtree opts into with a class or attribute
 * (density: compact by default, desktop under `.parasol-desktop`). Its default context is part of the
 * base tokens; each other context overrides some theme-independent tokens under its selectors.
 */
export interface ScopeModifier {
	name: string
	default: string
	/** In resolver order. */
	contexts: string[]
	/** Per context: its name in the tools and the selectors its overrides go on (none for the default). */
	info: Record<string, { label: string; selectors: string[] }>
}

/** How a theme presents itself: its name in the app, and whether it's a light or a dark scheme. */
export interface ThemeInfo {
	/** `Sepia`, as Appearance and the design tools show it. */
	label: string
	/** `dark` themes get the dark class, Tailwind's `dark:` variant and `color-scheme: dark`; the rest count as light. */
	scheme: 'light' | 'dark'
	/** Its icon in theme pickers (an Iconify name the app bundles, `lucide:sun`). */
	icon?: string
	/**
	 * `insider`: only insider and dev builds (and the Canvas) list it. `dev`: only dev builds and the
	 * Canvas list it (a theme still being built). Elsewhere a stored choice shows its scheme's base theme.
	 */
	channel?: 'insider' | 'dev'
	/** Who the palette comes from, for a theme based on someone else's (`Synthwave '84 by Robb Owen, MIT`). */
	credit?: string
	/**
	 * A one-colour theme (Hacker): every icon is drawn on its text ramp, from the page to its
	 * brightest text (the app's tint script), and Monochrome images tints pictures the
	 * same way instead of greying them. It sets `--parasol-inactive-icon-filter: none` (an
	 * inactive window's icons keep the hue), and its `hues.neutral` gives gray its hue.
	 */
	monochrome?: true
	/**
	 * The theme's contrast level, when it isn't `standard` (the seed's `contrast`; docs/authoring/adding-a-theme.md).
	 * `faithful` keeps a palette's own text over the WCAG AA floors; `high` is WCAG AAA, and also gets
	 * the thicker focus ring and edged selected states (css.ts, HIGH_CONTRAST_CSS).
	 */
	contrast?: 'faithful' | 'high'
	/** The group the theme gallery files it under: one of the resolver's `categories`. */
	category?: string
	/** `pro`: only Pro users can apply it (everyone can preview it). Left out, it's free. */
	tier?: 'free' | 'pro'
}

/** A theme gallery heading. The resolver lists them in the order the gallery shows them. */
export interface ThemeCategory {
	id: string
	label: string
}

export interface TokenSet {
	themes: string[]
	defaultTheme: string
	/** Per theme, from the theme modifier's `$extensions["com.parasolui"].themes`. */
	themeInfo: Record<string, ThemeInfo>
	/** The gallery's headings, in order (`$extensions["com.parasolui"].categories`). */
	themeCategories: ThemeCategory[]
	/** In resolution order: sets and contexts as the resolver lists them, then declaration order. */
	tokens: Token[]
	byPath: Map<string, Token>
	/** The scope modifiers (density), in resolver order. Empty when the resolver has none. */
	scopes: ScopeModifier[]
}

/** A DTCG resolver document (2025.10 resolver module, the subset we use). */
export interface ResolverDoc {
	name?: string
	version?: string
	sets?: Record<string, { sources: ResolverSource[]; $extensions?: Record<string, any> }>
	modifiers?: Record<
		string,
		{ contexts: Record<string, ResolverSource[]>; default?: string; $extensions?: Record<string, any> }
	>
	/** `{ "$ref": "#/sets/<name>" }` or `{ "$ref": "#/modifiers/<name>" }`, first to last. */
	resolutionOrder?: { $ref: string }[]
}

/** A file reference (`{ "$ref": "primitive/color.json" }`) or an inline token document. */
export type ResolverSource = { $ref: string } | Record<string, unknown>

export type AliasScope = 'root' | 'mode'

export interface Alias {
	/** The older custom property, `--color-parasol-text-2`. */
	name: string
	/** The token it maps to, `text.muted-foreground`. */
	token: string
	/**
	 * `root` (default): `var(--token)`, declared wherever the token is.
	 * `mode`: the per-theme value on the mode classes (`.light-mode` / `.dark-mode`), the
	 * `--color-mode-*` layer.
	 */
	scope: AliasScope
}

/** aliases.json: `{ "--old-name": "token.path" | { "token": "token.path", "scope": "mode" } }`. */
export type AliasDoc = Record<string, string | { token: string; scope?: AliasScope }>

export interface Selectors {
	/** Where theme-independent tokens go. */
	base: string[]
	/** Per theme: where its values go. */
	themes: Record<string, string[]>
	/** Per theme: the mode classes for `mode`-scope aliases. */
	modes: Record<string, string[]>
}

export interface BuildOptions {
	/** Name of the resolver modifier that holds the themes. Default `theme`. */
	themeModifier?: string
	/** Themes when the resolver has no theme modifier. Default `['light', 'dark']`. */
	themes?: string[]
	selectors?: Partial<Selectors>
	/** `var` (default): a ref is emitted as `var(--target)`, so the cascade (and UI Lab knobs) carry. `resolve`: literal values. */
	refs?: 'var' | 'resolve'
	/** Refuse refs to a higher tier (primitive → semantic). Default true. */
	strictTiers?: boolean
	/** Spring sampling: how far the `linear()` may stray from the spring (default 0.002). */
	springTolerance?: number
	/** px per rem for native dimensions. Default 16. */
	remPx?: number
}

export class TokenError extends Error {
	constructor(message: string) {
		super(message)
		this.name = 'TokenError'
	}
}
