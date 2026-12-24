/**
 * tokens.ts: every token with its CSS variable and resolved value per theme, for the UI Lab, the
 * Canvas and tests. index.ts re-exports it as `@parasolui/tokens`.
 */
import { baseThemesOf, cssValue } from './css'
import { cssOf } from './format'
import { HEADER_TEXT, springOf, tsLiteral } from './shared'
import type { Alias, BuildOptions, TokenSet } from './types'

/** Extension keys the generator consumes itself; the rest go to `meta`. */
const OWN_KEYS = new Set(['css', 'native', 'spring', 'reducedMotion'])

const ENTRY_TYPE = `/** One design token: its CSS variable and its value in each theme. */
export interface TokenEntry {
	/** The CSS custom property, \`--muted-foreground\`. */
	readonly name: string
	/** \`var(--muted-foreground)\`, for inline styles. */
	readonly css: string
	/** DTCG \`$type\`. */
	readonly type: string
	readonly tier: 'primitive' | 'semantic' | 'component'
	/** True when the value differs by theme, or depends on a token that does. */
	readonly themed: boolean
	/** The resolved CSS value in each theme. */
	readonly values: { readonly [T in Theme]: string }
	/** Per theme, the CSS text with refs kept as \`var()\`, as tokens.css declares it. Only when it isn't \`values\`. */
	readonly cssValues?: { readonly [T in Theme]: string }
	/** Per theme, the token this one points at when it's a pure alias. */
	readonly aliasOf?: { readonly [T in Theme]?: string }
	/** The source JSON that declares it (the default theme's), relative to the token folder: \`semantic/color.light.json\`. */
	readonly file: string
	/** Per theme, the source JSON, when the themes come from different files. */
	readonly files?: { readonly [T in Theme]: string }
	readonly description?: string
	readonly deprecated?: boolean | string
	/** Springs: the spring, its CSS \`linear()\` and its settle time (the CSS duration). */
	readonly spring?: { readonly stiffness: number; readonly damping: number; readonly mass: number }
	readonly linear?: string
	readonly settleMs?: number
	/** Scope modifiers (density): modifier → context → the resolved CSS value there, when it differs from the default. */
	readonly scoped?: { readonly [modifier: string]: { readonly [context: string]: string } }
	/** Other \`$extensions["com.parasolui"]\` fields, such as contrast floors. */
	readonly meta?: { readonly [key: string]: unknown }
}`

export function emitTs(set: TokenSet, aliases: Alias[] = [], options: BuildOptions = {}): string {
	const entries: Record<string, unknown> = {}
	for (const t of set.tokens) {
		const spring = t.type === 'cubicBezier' ? springOf(set, t, options) : undefined
		const aliasOf = Object.fromEntries(set.themes.filter((th) => t.aliasOf[th]).map((th) => [th, t.aliasOf[th]]))
		const meta = Object.fromEntries(Object.entries(t.extras).filter(([k]) => !OWN_KEYS.has(k)))
		const values = Object.fromEntries(set.themes.map((th) => [th, cssOf(t.type, t.values[th], `${t.path} (${th})`)]))
		const cssValues = Object.fromEntries(set.themes.map((th) => [th, cssValue(set, t, th, { ...options, refs: 'var' })]))
		const files = Object.fromEntries(set.themes.map((th) => [th, t.sources[th]]))
		entries[t.path] = {
			name: t.cssName,
			css: `var(${t.cssName})`,
			type: t.type,
			tier: t.tier,
			themed: t.themed,
			values,
			cssValues: set.themes.some((th) => cssValues[th] !== values[th]) ? cssValues : undefined,
			aliasOf: Object.keys(aliasOf).length ? aliasOf : undefined,
			file: t.sources[set.defaultTheme],
			files: new Set(Object.values(files)).size > 1 ? files : undefined,
			description: t.description,
			deprecated: t.deprecated,
			...(spring ? { spring: spring.spring, linear: spring.linear, settleMs: spring.settleMs } : {}),
			scoped: t.scoped
				? Object.fromEntries(Object.entries(t.scoped).map(([mod, ctxs]) => [mod, Object.fromEntries(Object.entries(ctxs).map(([c, v]) => [c, cssOf(t.type, v.value, `${t.path} (${mod} ${c})`)]))]))
				: undefined,
			meta: Object.keys(meta).length ? meta : undefined,
		}
	}
	const scopes = Object.fromEntries(set.scopes.map((s) => [s.name, { default: s.default, contexts: s.info }]))
	const aliasMap = Object.fromEntries(aliases.map((a) => [a.name, { token: a.token, scope: a.scope }]))
	return `// ${HEADER_TEXT}

import { defaultTheme, type Theme } from './themes'
export { defaultTheme, themeCategories, themeInfo, themes, type Theme } from './themes'

${ENTRY_TYPE}

export const tokens = ${tsLiteral(entries)} as const satisfies { readonly [path: string]: TokenEntry }
export type Tokens = typeof tokens
export type TokenPath = keyof Tokens

/** The same tokens as a list, in the generator's order. */
export const tokenList = (Object.keys(tokens) as TokenPath[]).map((path) => ({ path, ...(tokens[path] as TokenEntry) }))

/** The source JSON that declares \`path\` in \`theme\`, relative to the token folder (\`semantic/color.dark.json\`). */
export function tokenFile(path: TokenPath, theme: Theme = defaultTheme): string {
	const entry = tokens[path] as TokenEntry
	return entry.files?.[theme] ?? entry.file
}

/**
 * Scope modifiers (density): each one's default context and, per context, its name and the
 * selectors that turn it on (\`.parasol-desktop\`). The default context has none: it's the base.
 */
export const scopes = ${tsLiteral(scopes)} as const satisfies { readonly [modifier: string]: { readonly default: string; readonly contexts: { readonly [context: string]: { readonly label: string; readonly selectors: readonly string[] } } } }

/** Older custom property → the token it now means. \`mode\` ones are the --color-mode-* layer. */
export const aliases = ${tsLiteral(aliasMap)} as const satisfies { readonly [name: string]: { readonly token: TokenPath; readonly scope: 'root' | 'mode' } }
`
}

/**
 * themes.ts: the theme list on its own, so code that only needs the names (the popup's early
 * splash, Appearance, the Canvas) doesn't pull in every token. tokens.ts re-exports it.
 */
export function emitThemes(set: TokenSet): string {
	return `// ${HEADER_TEXT}

/** The themes, in resolver.json's order (the theme modifier's contexts). */
export const themes = ${tsLiteral(set.themes)} as const
export type Theme = (typeof themes)[number]
export const defaultTheme: Theme = ${tsLiteral(set.defaultTheme)}

/** The themes every page has (base.css): the default and the default of the other colour scheme. Every other theme has its own file. */
export const baseThemes = ${tsLiteral(baseThemesOf(set))} as const satisfies readonly Theme[]

/** Each theme's name in the app and its colour scheme (the theme modifier's \`$extensions\`). */
export const themeInfo = ${tsLiteral(set.themeInfo)} as const satisfies { readonly [T in Theme]: { readonly label: string; readonly scheme: 'light' | 'dark'; readonly icon?: string; readonly channel?: 'insider' | 'dev'; readonly credit?: string; readonly monochrome?: true; readonly category?: string; readonly tier?: 'free' | 'pro'; readonly contrast?: 'faithful' | 'high' } }

/** The theme gallery's headings, in the order it shows them (the theme modifier's \`categories\`). */
export const themeCategories = ${tsLiteral(set.themeCategories)} as const satisfies readonly { readonly id: string; readonly label: string }[]
`
}

export const emitIndex = () => `// ${HEADER_TEXT}\n\nexport * from './tokens'\n`
