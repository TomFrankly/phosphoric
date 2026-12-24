/**
 * Seeded themes: each tokens/themes/<id>.json seed becomes semantic/color.<id>.json and
 * semantic/elevation.<id>.json before the token build reads them (cli.mjs). The generated files are
 * committed, so `npm run tokens:check` catches a seed edited without a rebuild, and a diff review
 * shows exactly what a seed change did.
 */
import { generateTheme, type GeneratedTheme, type Halo, type References } from './derive'
import type { Seed } from './seed'

type Json = Record<string, any>

/** Where the generator takes its token structure from: Light's files for light seeds, Dark's for dark. */
export const REFERENCE_FILES = {
	light: { color: 'semantic/color.light.json', elevation: 'semantic/elevation.light.json' },
	dark: { color: 'semantic/color.dark.json', elevation: 'semantic/elevation.dark.json' },
} as const

/** A theme's shape file (docs/pro-themes.md): hand-written, never generated. */
export const shapeFile = (id: string) => `semantic/shape.${id}.json`

/** A theme's tactility file (semantic/tact.json's slots, Aqua's gel): hand-written, never generated. */
export const tactFile = (id: string) => `semantic/tact.${id}.json`
export const glassFile = (id: string) => `semantic/glass.${id}.json`

export const seedOutputs = (id: string) => ({ color: `semantic/color.${id}.json`, elevation: `semantic/elevation.${id}.json` })

export type SeededThemes = {
	/** `semantic/color.<id>.json` → contents, for every seed. */
	files: Record<string, string>
	themes: Record<string, GeneratedTheme>
}

const text = (doc: Json) => JSON.stringify(doc, null, '\t') + '\n'

/** The stroke width the halo model assumes beside a glyph (effects-contrast.test.ts STROKE_PX). */
const STROKE_PX = 1.2

/**
 * The strongest halo a theme's glow can draw (effects.json glow levels), or none when the theme
 * doesn't offer glow: each level's strength times the share of a Gaussian (sigma = radius / 2) a
 * stroke covers.
 */
export function glowHalo(offers: string[] | undefined, effects: Json | undefined): Halo | undefined {
	const glow = effects?.effects?.glow
	if (!offers?.includes('glow') || !glow) return undefined
	let halo: Halo | undefined
	for (const level of Object.values(glow.levels ?? {}) as { vars: Record<string, string> }[]) {
		const sigma = Number.parseFloat(level.vars.radius) / 2
		const coverage = Math.min(1, STROKE_PX / (sigma * Math.sqrt(2 * Math.PI)))
		const alpha = (Number.parseFloat(level.vars.strength) / 100) * coverage
		const from = Number(level.vars['lit-from'] ?? 0)
		const to = Number(level.vars['lit-to'] ?? 1)
		if (!halo || alpha > halo.alpha) halo = { alpha, from, to }
	}
	return halo
}

/**
 * Generate every seed, checking each against the resolver: the theme needs a context that lists
 * exactly its two generated files, and the scheme its metadata gives.
 */
export function generateSeededThemes(seeds: Record<string, Seed>, read: (ref: string) => Json, resolver: Json): SeededThemes {
	const files: Record<string, string> = {}
	const themes: Record<string, GeneratedTheme> = {}
	if (!Object.keys(seeds).length) return { files, themes }
	const refs: References = {
		light: { color: read(REFERENCE_FILES.light.color), elevation: read(REFERENCE_FILES.light.elevation) },
		dark: { color: read(REFERENCE_FILES.dark.color), elevation: read(REFERENCE_FILES.dark.elevation) },
	}
	const contexts: Json = resolver?.modifiers?.theme?.contexts ?? {}
	const info: Json = resolver?.modifiers?.theme?.$extensions?.['com.parasolui']?.themes ?? {}
	for (const [where, seed] of Object.entries(seeds)) {
		const id = seed?.id
		if (where !== `themes/${id}.json`) throw new Error(`${where}: its id is ${JSON.stringify(id)}; name the file themes/<id>.json`)
		const out = seedOutputs(id)
		const listed = (contexts[id] ?? []).map((r: Json) => r.$ref)
		// After its two generated files, a theme may list its hand-written shape file (docs/pro-themes.md),
		// its tactility file and its glass file, each at most once and in that order.
		const extras = listed.slice(2)
		const allowed = [shapeFile(id), tactFile(id), glassFile(id)]
		const extrasOk = extras.every((f: string, i: number) => allowed.includes(f) && (i === 0 || allowed.indexOf(f) > allowed.indexOf(extras[i - 1])))
		if (!extrasOk || listed[0] !== out.color || listed[1] !== out.elevation) {
			throw new Error(`${where}: resolver.json's theme modifier needs a "${id}" context listing exactly ${out.color} and ${out.elevation} (then, for a theme that changes shape, ${shapeFile(id)}, for one with its own tactility, ${tactFile(id)}, and for one with its own glass, ${glassFile(id)})`)
		}
		const scheme = info[id]?.scheme ?? 'light'
		if (scheme !== seed.scheme) throw new Error(`${where}: scheme is ${seed.scheme} but resolver.json gives ${id} the ${scheme} scheme`)
		if (id === 'light' || id === 'dark') throw new Error(`${where}: light and dark are the reference themes the generator copies its structure from; they can't be seeded`)
		const level = info[id]?.contrast ?? 'standard'
		if (level !== (seed.contrast ?? 'standard')) throw new Error(`${where}: contrast is ${seed.contrast ?? 'standard'} but resolver.json gives ${id} ${level} contrast; set the same level in both`)
		const offers = info[id]?.effects?.offers
		const theme = generateTheme(seed, refs, where, { halo: glowHalo(offers, offers?.includes('glow') ? read('effects.json') : undefined) })
		themes[id] = theme
		files[out.color] = text(theme.color)
		files[out.elevation] = text(theme.elevation)
	}
	return { files, themes }
}

export { generateTheme, type Halo, resolvedColors, tokensOf, type GeneratedTheme, type ThemeReport } from './derive'
export { parseSeed, HUE_NAMES, type Seed } from './seed'
