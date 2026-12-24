/**
 * The token generator: DTCG 2025.10 JSON → tokens.css, aliases.css, shadcn.css, tokens.ts, themes.ts, native.ts.
 *
 *   load (parse.ts) → combine per-theme files (resolver.ts) → resolve refs (refs.ts) → emit
 *
 * Pure TS with no Node built-ins, DOM or imports from outside this package (rule R1), so the UI
 * Canvas can run it in the browser on edited JSON and preview exactly what `npm run tokens:build`
 * (cli.mjs, the only file here that touches the disk) writes.
 */
import { baseThemesOf, emitAliasesCss, emitCss, emitShadcnCss, emitThemeFiles, parseAliases } from './css'
import { emitNative, pageColorsOf } from './native'
import { resolveTokens, type TokenFiles } from './resolver'
import { emitIndex, emitThemes, emitTs } from './ts'
import { HEADER_TEXT } from './shared'
import type { AliasDoc, BuildOptions, ResolverDoc, TokenSet } from './types'

export interface TokenSources {
	/** resolver.json: the sets, the theme modifier and their order. */
	resolver: ResolverDoc
	/** Every token file the resolver names, by its `$ref` path. `resolverFiles(resolver)` lists them. */
	files: TokenFiles
	/** aliases.json, if there is one. */
	aliases?: AliasDoc
}

export const OUTPUT_FILES = ['tokens.css', 'aliases.css', 'shadcn.css', 'tokens.ts', 'themes.ts', 'native.ts', 'index.ts'] as const
export type OutputFile = (typeof OUTPUT_FILES)[number]

export interface BuildResult {
	set: TokenSet
	/** File name → contents, in OUTPUT_FILES order. */
	files: Record<OutputFile, string>
	/** The same CSS cut by theme (css.ts emitThemeFiles): `base.css` and `themes/<id>.css`, beside `files`. */
	themeFiles: Record<string, string>
}

/**
 * theme-sheets.ts: each theme's own file (themes/<id>.css) as the URL the app's bundler serves it at, for @parasolui/ui's
 * theme state. The base themes have none: they are in base.css. Vite's `import.meta.glob` with `?url` only puts the URLs
 * in the bundle; no theme's CSS loads until it is shown.
 */
export function emitThemeSheetsTs(set: TokenSet): string {
	const base = baseThemesOf(set)
	return `/* ${HEADER_TEXT} */

/**
 * Each theme's token file (themes/<id>.css) as a URL, for an app that loads only the theme on screen: one that imports
 * base.css (\`@parasolui/tokens/base.css\`: the theme-independent tokens, ${base.join(' and ')}) in place of tokens.css and
 * aliases.css. @parasolui/ui's theme state loads them on its own when the page has base.css in place of every theme.
 *
 * ${base.join(' and ')} have no file: they are in base.css.
 */
const urls = import.meta.glob<string>('./themes/*.css', { query: '?url', import: 'default', eager: true })

export const themeSheets: Record<string, string> = Object.fromEntries(Object.entries(urls).map(([path, url]) => [path.slice('./themes/'.length, -'.css'.length), url]))
`
}

/**
 * theme-boot.json: what a page's first script needs to put the saved theme on <html> before anything else loads
 * (@parasolui/ui's themeBootScript): every theme, the dark ones, the ones in base.css, and each theme's page colours.
 */
export function emitThemeBoot(set: TokenSet, options: BuildOptions = {}): string {
	const boot = {
		themes: set.themes,
		dark: set.themes.filter((t) => set.themeInfo[t]?.scheme === 'dark'),
		base: baseThemesOf(set),
		page: pageColorsOf(set, options),
	}
	return `${JSON.stringify(boot, null, '\t')}\n`
}

/** The whole pipeline. Throws a TokenError naming the token and file on any problem. */
export function buildTokens(sources: TokenSources, options: BuildOptions = {}): BuildResult {
	const set = resolveTokens(sources.resolver, sources.files, options)
	const aliases = parseAliases(sources.aliases)
	return {
		set,
		files: {
			'tokens.css': emitCss(set, options),
			'aliases.css': emitAliasesCss(set, aliases, options),
			'shadcn.css': emitShadcnCss(),
			'tokens.ts': emitTs(set, aliases, options),
			'themes.ts': emitThemes(set),
			'native.ts': emitNative(set, options),
			'index.ts': emitIndex(),
		},
		themeFiles: { ...emitThemeFiles(set, aliases, options), 'theme-sheets.ts': emitThemeSheetsTs(set), 'theme-boot.json': emitThemeBoot(set, options) },
	}
}

export { checkAliases, cssValue, emitAliasesCss, emitCss, emitShadcnCss, baseThemesOf, emitThemeFiles, parseAliases, THEME_BASE_FILE, THEME_FILES_MARKER, themeFileOf, type Part } from './css'
export { cssOf, formatCss, nativeOf } from './format'
export { emitNative, pageColorsOf } from './native'
export { parseTokens } from './parse'
export { refPath, refsIn, resolveRefs } from './refs'
export { combineThemes, resolveTokens, resolverFiles, themeCategoriesOf, themeInfoOf, type TokenFiles } from './resolver'
export { DEFAULT_SELECTORS, HEADER_TEXT } from './shared'
export { springAt, springSettleMs, springStops, springToLinear, toSpring } from './spring'
export { emitIndex, emitThemes, emitTs } from './ts'
export { buildEffects, EFFECT_FILES, EFFECT_RULES, effectCssFiles, emitEffectsCss, emitEffectsTs, resolveEffects, type Effect, type EffectFile, type EffectSet, type EffectSources, type EffectsDoc, type ThemeEffects } from './effects'
export { buildHues, emitHuesCss, emitHuesThemeParts, emitHuesTs, emitViewportTs, HUE_FILES, VIEWPORT_FILES, type HueScheme, type HuesDoc, type ViewportDoc } from './hues'
export { generateSeededThemes, REFERENCE_FILES, seedOutputs, type SeededThemes } from './theme'
export * from './types'
