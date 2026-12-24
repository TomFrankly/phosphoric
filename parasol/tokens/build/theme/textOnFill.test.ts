// @vitest-environment node
/**
 * The text-on-fill contract (design rule 72): every pair in TEXT_ON_FILL keeps its floor in every
 * theme file, hand-made or generated, at that theme's contrast level. A new theme (a Pro theme, a
 * seed) where any text reads under its floor on any fill a component paints it on fails here and
 * doesn't build. The generator solves the same pairs (derive.ts), so a seed gets this for free.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { themeInfo, themes } from '../../generated/themes'
import { tokenList } from '../../generated/tokens'
import { contrast, format, type Color } from './color'
import { LEVEL_FLOORS, resolvedColors, tokensOf } from './derive'
import { STATUS_TINT, TEXT_ON_FILL, expandSpec, layerColor, parseWash, specPaths, usesSelf } from './textOnFill'

const root = resolve(__dirname, '../../tokens')
const json = (p: string) => JSON.parse(readFileSync(resolve(root, p), 'utf8'))
const primDoc = json('primitive/color.json')
const primitives = new Map([...tokensOf(primDoc)].map(([p, n]) => [p, n.$value]))
const primColors = resolvedColors(primDoc)
const aliases: Record<string, string> = json('aliases.json')
const byName = new Map<string, string>([...tokenList.map((t) => [t.name, t.path] as [string, string]), ...Object.entries(aliases).filter(([k]) => k.startsWith('--'))])

/** Every colour of a theme file, washes (color-mix with transparent) read as a translucent colour. */
export function themeColors(id: string) {
	const colors = resolvedColors(json(`semantic/color.${id}.json`), [], primitives)
	const get = (p: string, depth = 0): Color => {
		const c = colors.get(p) ?? primColors.get(p)
		if (c && typeof c !== 'string') return c
		if (typeof c === 'string' && depth < 4) {
			const wash = parseWash(c, (name) => {
				const path = byName.get(name)
				return path ? get(path, depth + 1) : undefined
			})
			if (wash) return wash
		}
		throw new Error(`${id} ${p}: no colour (${c})`)
	}
	return get
}

const level = (id: string) => ((themeInfo as Record<string, { contrast?: string }>)[id]?.contrast ?? 'standard') as 'standard' | 'faithful' | 'high'
const floorAt = (id: string, min: number) => (level(id) === 'standard' ? min : LEVEL_FLOORS[level(id) as 'faithful' | 'high'][String(min)])

/** Each pair under its floor in a theme: `text on fill: got < floor`. */
export function failures(id: string): string[] {
	const get = themeColors(id)
	const page = get('surface.bg-0')
	const out: string[] = []
	for (const pair of TEXT_ON_FILL) {
		const text = get(pair.text)
		const fg = text.a < 1 ? over1(text, page) : text
		const min = floorAt(id, pair.min)
		for (const spec of pair.on.flatMap(expandSpec)) {
			const bg = layerColor(spec, get, page, usesSelf(spec) ? fg : undefined)
			const got = contrast(fg, bg)
			if (got < min) out.push(`${pair.text} ${format(fg)} on ${spec} ${format(bg)}: ${got.toFixed(2)} < ${min} (${pair.where})`)
		}
	}
	return out
}
const over1 = (c: Color, under: Color): Color => ({ r: under.r + (c.r - under.r) * c.a, g: under.g + (c.g - under.g) * c.a, b: under.b + (c.b - under.b) * c.a, a: 1 })

describe('text on fill', () => {
	it.each(themes)('%s: every text keeps its floor on every fill it sits on', (id) => {
		expect(failures(id)).toEqual([])
	})

	it('models the fills the components paint: StatusBadge\'s pill and the kit\'s hovers', () => {
		const repo = resolve(__dirname, '../../../..')
		const read = (p: string) => readFileSync(resolve(repo, p), 'utf8')
		const badge = read('packages/ui/src/desktop/StatusBadge.svelte')
		expect(badge).toContain(`color-mix(in oklab, var(--tone) ${STATUS_TINT * 100}%, transparent)`)
		for (const tone of ['ok', 'warn', 'error', 'info', 'neutral']) expect(badge).toContain(`--tone: var(--color-parasol-status-${tone})`)
		const kit = read('packages/ui/styles/kit.css')
		const specs = TEXT_ON_FILL.flatMap((p) => p.on)
		expect(kit).toContain('--parasol-badge-secondary-hover: color-mix(in oklch, var(--secondary), var(--foreground) 8%)')
		expect(specs).toContain('button.secondary~text.foreground*0.08')
		expect(kit).toContain('--parasol-badge-secondary-link-hover: color-mix(in oklab, var(--secondary) 80%, transparent)')
		expect(specs).toContain('button.secondary*0.8@surfaces')
		const button = read('packages/ui/src/components/button/button.variants.ts')
		expect(button).toContain('hover:bg-parasol-btn-secondary-hover')
		expect(button).toContain('active:bg-parasol-btn-secondary-pressed')
		expect(specs).toContain('button.secondary-hover')
		expect(specs).toContain('button.secondary-pressed')
	})

	it('mixes in OKLCH the way color-mix() does', () => {
		const grey = (v: number): Color => ({ r: v, g: v, b: v, a: 1 })
		const get = (p: string) => (p === 'a' ? grey(0.32) : grey(0.886))
		const out = layerColor('a~b*0.08', get, grey(0))
		// A grey mixed toward a grey stays grey, a little lighter (Chromium: #5c5c5c for #525252 + 8% #e2e2e2).
		expect(format(out)).toBe('#5c5c5c')
		expect(usesSelf('a~self*0.1')).toBe(true)
	})

	it('names only tokens every theme has', () => {
		const get = themeColors('light')
		for (const pair of TEXT_ON_FILL) {
			expect(() => get(pair.text)).not.toThrow()
			for (const spec of pair.on.flatMap(expandSpec))
				for (const path of specPaths(spec)) if (path !== 'self') expect(() => get(path), `${pair.text} on ${spec}`).not.toThrow()
		}
	})
})
