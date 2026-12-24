/**
 * Theme combination, after the DTCG resolver module: a resolver document names *sets* (files that
 * apply to every theme) and one *modifier* whose *contexts* are the themes (one file per theme for
 * the themed tiers). Each theme's view is every source in `resolutionOrder`, later ones winning,
 * with the modifier replaced by that theme's context. Then refs resolve per theme.
 *
 * Tier: a set named primitive / semantic / component is that tier; otherwise (and for the
 * modifier, default semantic) `$extensions["com.parasolui"].tier` says.
 */
import { parseTokens } from './parse'
import { refPath, refsIn, resolveRefs, type Resolved } from './refs'
import { EXT, TIERS, TokenError, type BuildOptions, type ResolverDoc, type ResolverSource, type ScopeModifier, type ThemeCategory, type ThemeInfo, type Tier, type Token, type TokenDef, type TokenSet } from './types'

/** Token documents by the path the resolver's `$ref`s use (`primitive/color.json`). */
export type TokenFiles = Record<string, unknown>

const isRef = (s: ResolverSource): s is { $ref: string } => typeof (s as { $ref?: unknown }).$ref === 'string'

function tierOf(name: string, ext: Record<string, any> | undefined, fallback: Tier | undefined): Tier {
	const own = ext?.[EXT]?.tier
	if (own !== undefined) {
		if (!TIERS.includes(own)) throw new TokenError(`resolver: ${name} has an unknown tier ${own}`)
		return own
	}
	if ((TIERS as readonly string[]).includes(name)) return name as Tier
	if (fallback) return fallback
	throw new TokenError(`resolver: say which tier set ${name} is (name it primitive, semantic or component, or set $extensions["${EXT}"].tier)`)
}

/** Every file the resolver refers to, in order: what a host has to load before `resolveTokens`. */
export function resolverFiles(resolver: ResolverDoc): string[] {
	const out: string[] = []
	const add = (list: ResolverSource[]) => list.filter(isRef).forEach((s) => out.includes(s.$ref) || out.push(s.$ref))
	for (const set of Object.values(resolver.sets ?? {})) add(set.sources ?? [])
	for (const mod of Object.values(resolver.modifiers ?? {})) for (const ctx of Object.values(mod.contexts ?? {})) add(ctx)
	return out
}

type Step = { kind: 'set'; name: string } | { kind: 'modifier'; name: string }

function order(resolver: ResolverDoc): Step[] {
	if (!resolver.resolutionOrder) {
		return [
			...Object.keys(resolver.sets ?? {}).map((name) => ({ kind: 'set' as const, name })),
			...Object.keys(resolver.modifiers ?? {}).map((name) => ({ kind: 'modifier' as const, name })),
		]
	}
	return resolver.resolutionOrder.map(({ $ref }) => {
		const m = /^#\/(sets|modifiers)\/(.+)$/.exec($ref ?? '')
		if (!m) throw new TokenError(`resolver: resolutionOrder entries are { "$ref": "#/sets/<name>" } or "#/modifiers/<name>", got ${JSON.stringify($ref)}`)
		const kind = m[1] === 'sets' ? 'set' : 'modifier'
		const exists = kind === 'set' ? resolver.sets?.[m[2]] : resolver.modifiers?.[m[2]]
		if (!exists) throw new TokenError(`resolver: ${$ref} doesn't exist`)
		return { kind, name: m[2] }
	})
}

function load(sources: ResolverSource[], files: TokenFiles, tier: Tier, label: string): TokenDef[] {
	return sources.flatMap((s, i) => {
		if (!isRef(s)) return parseTokens(s, { source: `${label}[${i}]`, tier })
		if (!(s.$ref in files)) throw new TokenError(`resolver: ${label} needs ${s.$ref}, which wasn't loaded`)
		return parseTokens(files[s.$ref], { source: s.$ref, tier })
	})
}

/** Per theme, every token definition after the resolver's overrides, in resolution order. */
/**
 * Each theme's name and colour scheme, from the theme modifier's
 * `$extensions["com.parasolui"].themes` (`{ "sepia": { "label": "Sepia", "scheme": "light", "icon": "lucide:book" } }`).
 * A theme it doesn't list is named after its context and is light unless it's called `dark`.
 */
export function themeCategoriesOf(ext: Record<string, any> | undefined): ThemeCategory[] {
	const given = ext?.[EXT]?.categories ?? []
	if (!Array.isArray(given)) throw new TokenError(`resolver: $extensions["${EXT}"].categories must be a list of { id, label }`)
	const seen = new Set<string>()
	return given.map((c: any) => {
		if (!c || typeof c.id !== 'string' || !c.id || typeof c.label !== 'string' || !c.label) throw new TokenError(`resolver: every theme category needs an id and a label`)
		if (seen.has(c.id)) throw new TokenError(`resolver: theme category ${c.id} is listed twice`)
		seen.add(c.id)
		return { id: c.id, label: c.label }
	})
}

export function themeInfoOf(themes: string[], ext: Record<string, any> | undefined): Record<string, ThemeInfo> {
	const given = ext?.[EXT]?.themes ?? {}
	if (typeof given !== 'object' || Array.isArray(given)) throw new TokenError(`resolver: $extensions["${EXT}"].themes must be an object of theme → { label, scheme }`)
	for (const name of Object.keys(given)) if (!themes.includes(name)) throw new TokenError(`resolver: $extensions["${EXT}"].themes names ${name}, which isn't a theme context`)
	const categories = themeCategoriesOf(ext)
	return Object.fromEntries(
		themes.map((theme) => {
			const info = given[theme] ?? {}
			const label = info.label ?? theme.charAt(0).toUpperCase() + theme.slice(1)
			const scheme = info.scheme ?? (theme === 'dark' ? 'dark' : 'light')
			if (typeof label !== 'string' || !label) throw new TokenError(`resolver: theme ${theme} needs a label (a string)`)
			if (scheme !== 'light' && scheme !== 'dark') throw new TokenError(`resolver: theme ${theme} has scheme ${scheme}; it must be light or dark`)
			if (info.icon !== undefined && (typeof info.icon !== 'string' || !info.icon)) throw new TokenError(`resolver: theme ${theme}'s icon must be an icon name (lucide:sun)`)
			if (info.channel !== undefined && info.channel !== 'insider' && info.channel !== 'dev') throw new TokenError(`resolver: theme ${theme} has channel ${info.channel}; the channels are insider and dev`)
			if (info.channel && theme === 'light') throw new TokenError('resolver: light is every build\'s base theme; it can\'t be insider-only or dev-only')
			if (info.credit !== undefined && (typeof info.credit !== 'string' || !info.credit)) throw new TokenError(`resolver: theme ${theme}'s credit must be a string`)
			if (info.monochrome !== undefined && info.monochrome !== true) throw new TokenError(`resolver: theme ${theme}'s monochrome must be true or left out`)
			if (info.contrast !== undefined && !['faithful', 'standard', 'high'].includes(info.contrast)) throw new TokenError(`resolver: theme ${theme} has contrast ${info.contrast}; it must be faithful, standard or high`)
			const contrast = info.contrast === 'faithful' || info.contrast === 'high' ? { contrast: info.contrast as 'faithful' | 'high' } : {}
			if (info.category !== undefined && !categories.some((c) => c.id === info.category)) throw new TokenError(`resolver: theme ${theme}'s category ${info.category} isn't one of ${categories.map((c) => c.id).join(', ')}`)
			if (info.tier !== undefined && info.tier !== 'free' && info.tier !== 'pro') throw new TokenError(`resolver: theme ${theme} has tier ${info.tier}; it must be free or pro`)
			return [theme, { label, scheme, ...(info.category ? { category: info.category } : {}), ...(info.tier ? { tier: info.tier } : {}), ...(info.icon ? { icon: info.icon } : {}), ...(info.channel ? { channel: info.channel } : {}), ...(info.credit ? { credit: info.credit } : {}), ...(info.monochrome ? { monochrome: true as const } : {}), ...contrast }]
		}),
	)
}

/**
 * A scope modifier's contexts, default and per-context label and selectors, from its
 * `$extensions["com.parasolui"].contexts` (`{ "desktop": { "label": "Desktop", "selectors": [".parasol-desktop"] } }`).
 * Every context but the default needs selectors: that's where its overrides go.
 */
export function scopeOf(name: string, mod: NonNullable<ResolverDoc['modifiers']>[string]): ScopeModifier {
	const contexts = Object.keys(mod.contexts ?? {})
	if (!contexts.length) throw new TokenError(`resolver: the ${name} modifier has no contexts`)
	const def = mod.default ?? contexts[0]
	if (!contexts.includes(def)) throw new TokenError(`resolver: the ${name} modifier's default ${def} isn't one of ${contexts.join(', ')}`)
	const given = mod.$extensions?.[EXT]?.contexts ?? {}
	for (const ctx of Object.keys(given)) if (!contexts.includes(ctx)) throw new TokenError(`resolver: $extensions["${EXT}"].contexts of ${name} names ${ctx}, which isn't a context`)
	const info = Object.fromEntries(
		contexts.map((ctx) => {
			const g = given[ctx] ?? {}
			const label = g.label ?? ctx.charAt(0).toUpperCase() + ctx.slice(1)
			const selectors: string[] = g.selectors ?? []
			if (!Array.isArray(selectors) || selectors.some((x) => typeof x !== 'string' || !x)) throw new TokenError(`resolver: ${name} ${ctx}'s selectors must be a list of CSS selectors`)
			if (ctx !== def && !selectors.length) throw new TokenError(`resolver: ${name} ${ctx} needs selectors ($extensions["${EXT}"].contexts.${ctx}.selectors): where its tokens go`)
			if (ctx === def && selectors.length) throw new TokenError(`resolver: ${name} ${ctx} is the default, so its tokens go with the base ones; drop its selectors`)
			return [ctx, { label, selectors }]
		}),
	)
	return { name, default: def, contexts, info }
}

export function combineThemes(
	resolver: ResolverDoc,
	files: TokenFiles,
	options: BuildOptions = {},
): { themes: string[]; defaultTheme: string; themeInfo: Record<string, ThemeInfo>; themeCategories: ThemeCategory[]; views: Record<string, Map<string, TokenDef>>; scopes: ScopeModifier[]; scopeDefs: Record<string, Record<string, TokenDef[]>> } {
	const modName = options.themeModifier ?? 'theme'
	const mod = resolver.modifiers?.[modName]
	const themes = mod ? Object.keys(mod.contexts ?? {}) : (options.themes ?? ['light', 'dark'])
	if (!themes.length) throw new TokenError(`resolver: the ${modName} modifier has no contexts`)
	const defaultTheme = mod?.default ?? themes[0]
	if (!themes.includes(defaultTheme)) throw new TokenError(`resolver: default theme ${defaultTheme} isn't one of ${themes.join(', ')}`)

	// Every other modifier is a scope (density): its default context joins the base tokens where
	// it sits in the order; the other contexts are loaded on their own, as overrides.
	const scopes = Object.entries(resolver.modifiers ?? {})
		.filter(([name]) => name !== modName)
		.map(([name, m]) => scopeOf(name, m))
	const scopeDefs: Record<string, Record<string, TokenDef[]>> = {}
	for (const scope of scopes) {
		const m = resolver.modifiers[scope.name]
		const tier = tierOf(scope.name, m.$extensions, 'semantic')
		scopeDefs[scope.name] = Object.fromEntries(
			scope.contexts.filter((c) => c !== scope.default).map((c) => [c, load(m.contexts[c] ?? [], files, tier, `modifiers.${scope.name}.${c}`)]),
		)
	}

	const steps = order(resolver)
	const views: Record<string, Map<string, TokenDef>> = {}
	for (const theme of themes) {
		const view = new Map<string, TokenDef>()
		for (const step of steps) {
			let defs: TokenDef[]
			if (step.kind === 'set') {
				const set = resolver.sets[step.name]
				defs = load(set.sources ?? [], files, tierOf(step.name, set.$extensions, undefined), `sets.${step.name}`)
			} else {
				const m = resolver.modifiers[step.name]
				const ctx = step.name === modName ? theme : scopes.find((x) => x.name === step.name).default
				defs = load(m.contexts[ctx] ?? [], files, tierOf(step.name, m.$extensions, 'semantic'), `modifiers.${step.name}.${ctx}`)
			}
			for (const def of defs) {
				view.delete(def.path) // a later definition also moves to its new place in the order
				view.set(def.path, def)
			}
		}
		views[theme] = view
	}

	// Every theme must define the same tokens.
	const all = new Set(themes.flatMap((t) => [...views[t].keys()]))
	for (const theme of themes) {
		const missing = [...all].filter((p) => !views[theme].has(p))
		if (missing.length) throw new TokenError(`theme ${theme} is missing ${missing.join(', ')} (every theme file must define the same tokens)`)
	}
	return { themes, defaultTheme, themeInfo: themeInfoOf(themes, mod?.$extensions), themeCategories: themeCategoriesOf(mod?.$extensions), views, scopes, scopeDefs }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Resolver + files → the resolved token set: per-theme values, refs, and which tokens are themed. */
export function resolveTokens(resolver: ResolverDoc, files: TokenFiles, options: BuildOptions = {}): TokenSet {
	const { themes, defaultTheme, themeInfo, themeCategories, views, scopes, scopeDefs } = combineThemes(resolver, files, options)
	const resolved = Object.fromEntries(themes.map((t) => [t, resolveRefs(views[t], themes.length > 1 ? t : '')]))
	const first = views[defaultTheme]
	// Order: the default theme's resolution order.
	const paths = [...first.keys()]
	const names = new Map<string, string>()
	const tokens: Token[] = []

	for (const path of paths) {
		const defs = themes.map((t) => views[t].get(path))
		const base = first.get(path)
		const types = themes.map((t) => resolved[t].get(path).type)
		if (new Set(types).size > 1) throw new TokenError(`${path}: its $type differs between themes (${themes.map((t, i) => `${t}: ${types[i]}`).join(', ')})`)
		for (const d of defs) {
			if (d.cssName !== base.cssName) throw new TokenError(`${path}: its CSS name differs between themes (${base.cssName}, ${d.cssName})`)
			if (d.tier !== base.tier) throw new TokenError(`${path}: is ${base.tier} in one theme and ${d.tier} in another`)
		}
		const clash = names.get(base.cssName)
		if (clash) throw new TokenError(`${path} and ${clash} both want ${base.cssName}`)
		names.set(base.cssName, path)

		const refs = Object.fromEntries(themes.map((t) => [t, refsIn(views[t].get(path).value)]))
		if (options.strictTiers !== false) {
			for (const t of themes) {
				for (const r of refs[t]) {
					const target = views[t].get(r)
					if (TIERS.indexOf(target.tier) > TIERS.indexOf(base.tier)) {
						throw new TokenError(`${path} (${base.tier}) refers to ${r} (${target.tier}): tokens refer only to their own tier or a lower one`)
					}
				}
			}
		}
		tokens.push({
			path,
			cssName: base.cssName,
			type: types[0],
			tier: base.tier,
			...(base.description !== undefined ? { description: base.description } : {}),
			...(base.deprecated !== undefined ? { deprecated: base.deprecated } : {}),
			extras: base.extras,
			themed: false,
			raw: Object.fromEntries(themes.map((t) => [t, views[t].get(path).value])),
			values: Object.fromEntries(themes.map((t) => [t, resolved[t].get(path).value])),
			aliasOf: Object.fromEntries(themes.map((t) => [t, refPath(views[t].get(path).value)])),
			refs,
			sources: Object.fromEntries(themes.map((t) => [t, views[t].get(path).source])),
		})
	}

	// Themed: defined differently in some theme, or depends on a token that is. Refs only point
	// down the order or across tiers, so iterate to a fixed point rather than assume an order.
	const byPath = new Map(tokens.map((t) => [t.path, t]))
	for (const t of tokens) t.themed = themes.some((th) => !same(t.raw[th], t.raw[defaultTheme]))
	for (let changed = true; changed; ) {
		changed = false
		for (const t of tokens) {
			if (t.themed) continue
			if (themes.some((th) => t.refs[th].some((r) => byPath.get(r).themed))) changed = t.themed = true
		}
	}
	for (const scope of scopes) for (const [ctx, defs] of Object.entries(scopeDefs[scope.name])) applyScope(scope.name, ctx, defs, views, resolved, { themes, defaultTheme, byPath }, options)
	return { themes, defaultTheme, themeInfo, themeCategories, tokens, byPath, scopes }
}

/**
 * One scope context's overrides (density: desktop) on the resolved set: each token whose value
 * there differs gets `scoped[modifier][context]`. A token the context defines must exist in the
 * base tokens with the same type and name and not depend on the theme; so must every token that
 * changes because it refers to one (it's redeclared under the context's selectors, because
 * `var()` resolves where it's declared).
 */
function applyScope(name: string, ctx: string, defs: TokenDef[], views: Record<string, Map<string, TokenDef>>, resolved: Record<string, Map<string, Resolved>>, set: { themes: string[]; defaultTheme: string; byPath: Map<string, Token> }, options: BuildOptions) {
	const label = `${name} ${ctx}`
	const { byPath, defaultTheme } = set
	for (const def of defs) {
		const token = byPath.get(def.path)
		if (!token) throw new TokenError(`${def.path} (${label}, ${def.source}): isn't a base token; a ${name} context only changes tokens the default one defines`)
		if (def.cssName !== token.cssName) throw new TokenError(`${def.path}: its CSS name differs in ${label} (${token.cssName}, ${def.cssName})`)
		if (def.tier !== token.tier) throw new TokenError(`${def.path}: is ${token.tier}, but ${label} defines it as ${def.tier}`)
	}
	const own = new Set(defs.map((d) => d.path))
	// Every theme's view with the context applied: a themed token that changes in any of them can't be scoped.
	for (const theme of set.themes) {
		const view = new Map(views[theme])
		for (const def of defs) view.set(def.path, def)
		const values = resolveRefs(view, `${theme}, ${label}`)
		for (const [path, r] of values) {
			const token = byPath.get(path)
			if (r.type !== token.type) throw new TokenError(`${path}: is ${token.type} but ${label} makes it ${r.type}`)
			if (same(r.value, resolved[theme].get(path).value) && !own.has(path)) continue
			if (token.themed) throw new TokenError(`${path}: changes in ${label} but depends on the theme; a ${name} context only changes theme-independent tokens`)
			if (token.type === 'duration' || token.type === 'cubicBezier') throw new TokenError(`${path}: a ${name} context can't change motion tokens (${label})`)
			if (theme !== defaultTheme) continue
			if (options.strictTiers !== false && own.has(path)) {
				for (const ref of refsIn(view.get(path).value)) {
					if (TIERS.indexOf(byPath.get(ref).tier) > TIERS.indexOf(token.tier)) throw new TokenError(`${path} (${token.tier}, ${label}) refers to ${ref} (${byPath.get(ref).tier}): tokens refer only to their own tier or a lower one`)
				}
			}
			token.scoped ??= {}
			token.scoped[name] ??= {}
			token.scoped[name][ctx] = { raw: view.get(path).value, value: r.value, source: view.get(path).source }
		}
	}
}
