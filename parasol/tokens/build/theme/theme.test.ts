import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrast as engineContrast, oklchToRgb, rgbToOklch } from './oklch.test-helper'
import { contrast, format, fromOklch, over, parseColor, toOklch } from './color'
import { generateTheme, LADDER_STEP, MARGIN, tokensOf, type References } from './derive'
import { TIER_STEP } from './states'
import { generateSeededThemes, glowHalo } from './index'
import { LADDER } from './rules'
import { parseSeed, type Seed } from './seed'

const TOKENS = resolve(__dirname, '../../tokens')
const read = (ref: string) => JSON.parse(readFileSync(join(TOKENS, ref), 'utf8'))
const refs: References = {
	light: { color: read('semantic/color.light.json'), elevation: read('semantic/elevation.light.json') },
	dark: { color: read('semantic/color.dark.json'), elevation: read('semantic/elevation.dark.json') },
}
const seedFiles = readdirSync(join(TOKENS, 'themes')).filter((f) => f.endsWith('.json'))
const seeds = Object.fromEntries(seedFiles.map((f) => [`themes/${f}`, read(`themes/${f}`) as Seed]))

const minimal = (over: Partial<Seed['colors']> = {}, rest: Partial<Seed> = {}): Seed => ({
	id: 'test',
	scheme: 'dark',
	colors: { background: '#1e1e2e', foreground: '#f5f5f5', accent: '#89b4fa', danger: '#f38ba8', warning: '#fab387', success: '#a6e3a1', info: '#94e2d5', hues: {}, ...over },
	...rest,
})

describe('colour maths', () => {
	it('matches the design-system engine (same OKLab matrices)', () => {
		for (const hex of ['#000000', '#ffffff', '#268bd2', '#fdf6e3', '#ff7edb', '#262335', '#859900']) {
			const c = parseColor(hex)!
			const ours = toOklch(c)
			const theirs = rgbToOklch(c)
			expect(ours.l).toBeCloseTo(theirs.l, 6)
			expect(ours.c).toBeCloseTo(theirs.c, 6)
			if (ours.c > 1e-4) expect(ours.h).toBeCloseTo(theirs.h, 4)
			const back = oklchToRgb(ours)
			expect(format(fromOklch(ours))).toBe(format({ ...back, a: 1 }))
			expect(contrast(c, parseColor('#808080')!)).toBeCloseTo(engineContrast(c, parseColor('#808080')!), 9)
		}
	})

	it('fits out-of-gamut colours by lowering chroma, keeping hue and lightness', () => {
		const wanted = { l: 0.7, c: 0.4, h: 150 }
		const got = toOklch(fromOklch(wanted))
		expect(got.c).toBeLessThan(0.4)
		expect(got.l).toBeCloseTo(0.7, 2)
		expect(got.h).toBeCloseTo(150, 0)
	})

	it('parses the forms the theme files use', () => {
		expect(parseColor('#abc')).toEqual(parseColor('#aabbcc'))
		expect(parseColor('rgba(255, 0, 0, 0.5)')).toEqual({ r: 1, g: 0, b: 0, a: 0.5 })
		expect(parseColor('#ff000080')!.a).toBeCloseTo(0.502, 3)
		expect(parseColor('var(--x)')).toBeNull()
		expect(format({ r: 1, g: 0, b: 0, a: 0.5 })).toBe('rgba(255, 0, 0, 0.5)')
	})
})

describe('seeds', () => {
	it('lists every problem in one error', () => {
		const bad = { id: 'Bad Name', scheme: 'dusk', colors: { background: 'red', hues: { teal: '#000' } } } as unknown as Seed
		let message = ''
		try {
			parseSeed(bad)
		} catch (e) {
			message = (e as Error).message
		}
		for (const part of ['id:', 'scheme:', 'colors.background', 'colors.foreground is required', 'colors.accent is required', 'colors.hues.teal']) expect(message).toContain(part)
	})

	it('refuses a scheme that disagrees with the colours', () => {
		expect(() => parseSeed(minimal({}, { scheme: 'light' }))).toThrow(/scheme is "light" but the background is darker/)
	})

	it('fills missing hues and says from what', () => {
		const parsed = parseSeed(minimal())
		expect(parsed.filled.red).toBe('danger')
		expect(parsed.filled.blue).toBe('accent')
		expect(Object.keys(parsed.colors.hues)).toHaveLength(10)
	})

	it('needs a why on a { value } override', () => {
		expect(() => parseSeed(minimal({}, { overrides: { 'code.fg': { value: '#fff' } as never } }))).toThrow(/needs a why/)
	})
})

describe('generateTheme', () => {
	it('keeps every floor in every committed seed', () => {
		for (const [where, seed] of Object.entries(seeds)) {
			const { report } = generateTheme(seed, refs, where)
			expect(report.floors.filter((f) => f.got < f.min), where).toEqual([])
		}
	})

	it('spaces the text ladder at least LADDER_STEP apart on the page (in order, for faithful seeds)', () => {
		for (const [where, seed] of Object.entries(seeds)) {
			const { color } = generateTheme(seed, refs, where)
			const at = (path: string) => path.split('.').reduce((o: any, k) => o[k], color).$value
			const bg = parseColor(at('surface.bg-0'))!
			const ratios = LADDER.map((p) => contrast(parseColor(at(p))!, bg))
			const step = seed.contrast === 'faithful' ? 1 : LADDER_STEP
			for (let i = 1; i < ratios.length; i++) expect(ratios[i - 1] / ratios[i], `${where} ${LADDER[i]}`).toBeGreaterThanOrEqual(step)
		}
	})

	it('solves a low-contrast seed up to its floors', () => {
		// A grey-on-grey seed: every text colour has to move.
		const { report } = generateTheme(minimal({ background: '#222222', foreground: '#9a9a9a', accent: '#5a6a8a' }), refs)
		expect(report.floors.filter((f) => f.got < f.min)).toEqual([])
		expect(report.notes.length).toBeGreaterThan(0)
		expect(MARGIN).toBeGreaterThan(0)
	})

	it('says so when no text colour can reach a floor on the background', () => {
		expect(() => generateTheme(minimal({ background: '#3a3a3a', foreground: '#9a9a9a' }), refs)).toThrow(
			/^test \(standard contrast\) text\.foreground-strong: even #ffffff reaches 11\.37:1 on .*, 0\.68 short of 12\.05\. The page \(surface\.bg-0, #3a3a3a\) is too close/,
		)
	})

	it('applies overrides last and records why', () => {
		const { color, report } = generateTheme(minimal({}, { overrides: { 'code.fg': { value: '{text.subtle-foreground}', why: 'test' } } }), refs)
		expect(color.code.fg.$value).toBe('{text.subtle-foreground}')
		expect(report.overrides).toEqual([{ path: 'code.fg', value: '{text.subtle-foreground}', why: 'test' }])
		expect(() => generateTheme(minimal({}, { overrides: { 'no.such.token': '#fff' } }), refs)).toThrow(/isn't a token/)
	})

	it('gives the same bytes every run, with the same token paths as its reference theme', () => {
		const a = generateTheme(minimal(), refs)
		const b = generateTheme(minimal(), refs)
		expect(JSON.stringify(a.color)).toBe(JSON.stringify(b.color))
		const paths = (doc: any, prefix = ''): string[] =>
			Object.entries(doc).flatMap(([k, v]: [string, any]) => (k.startsWith('$') ? [] : v && typeof v === 'object' && '$value' in v ? [prefix + k] : paths(v, `${prefix}${k}.`)))
		expect(paths(a.color)).toEqual(paths(refs.dark.color))
		expect(paths(a.elevation)).toEqual(paths(refs.dark.elevation))
	})
})

describe('seeded themes in the repo', () => {
	it('match their committed files (run npm run tokens after editing a seed)', () => {
		const { files } = generateSeededThemes(seeds, read, read('resolver.json'))
		for (const [ref, text] of Object.entries(files)) expect(readFileSync(join(TOKENS, ref), 'utf8'), ref).toBe(text)
	})

	it('solve a theme that offers glow under the glow halo', () => {
		const resolver = read('resolver.json')
		const halo = glowHalo(['glow'], read('effects.json'))!
		expect(halo.alpha).toBeGreaterThan(0)
		expect(glowHalo(['crt'], read('effects.json'))).toBeUndefined()
		const { themes } = generateSeededThemes(seeds, read, resolver)
		for (const [id, theme] of Object.entries(themes)) {
			const offers: string[] = resolver.modifiers.theme.$extensions['com.parasolui'].themes[id]?.effects?.offers ?? []
			expect(!!theme.report.halo, id).toBe(offers.includes('glow'))
		}
		// Without the halo, the same seed's body text sits closer to the page.
		const onPage = (color: any) => contrast(parseColor(color.text.foreground.$value)!, parseColor(color.surface['bg-0'].$value)!)
		expect(onPage(themes.synthwave.color)).toBeGreaterThan(onPage(generateTheme(seeds['themes/synthwave.json'], refs).color) + 1)
	})

	it('need a resolver context listing their two files, with a matching scheme', () => {
		const resolver = read('resolver.json')
		const [where, seed] = Object.entries(seeds)[0]
		const missing = structuredClone(resolver)
		delete missing.modifiers.theme.contexts[seed.id]
		expect(() => generateSeededThemes({ [where]: seed }, read, missing)).toThrow(/needs a .* context/)
		expect(() => generateSeededThemes({ 'themes/other.json': seed }, read, resolver)).toThrow(/name the file themes\/<id>.json/)
	})
})

describe('contrast levels', () => {
	const at = (doc: any, path: string) => path.split('.').reduce((o: any, k) => o[k], doc)
	const floorIn = (doc: any, path: string) => at(doc, path).$extensions?.['com.parasolui']?.contrast?.min

	it('checks the level a seed names', () => {
		expect(() => parseSeed(minimal({}, { contrast: 'max' as never }))).toThrow(/contrast: expected "faithful", "standard", "high" or left out, got "max"/)
		expect(parseSeed(minimal()).contrast).toBe('standard')
	})

	it('standard writes the reference floors and no level note', () => {
		const { color, report } = generateTheme(minimal(), refs)
		expect(report.contrast).toBe('standard')
		expect(floorIn(color, 'text.foreground')).toBe(10)
		expect(color.$description).not.toMatch(/Contrast level/)
	})

	it('faithful keeps the seed ink as body text while it holds AA, and writes AA floors', () => {
		const { color, report } = generateTheme(seeds['themes/everforestLight.json'], refs, 'themes/everforestLight.json')
		// Everforest Light's ink #5c6a72 holds AA on the page but not on every fill body text sits on
		// (4.03:1 on the blue option chip, rule 72), so it darkens past that; muted text needs AA on
		// the same fills, so body text darkens on until it stays TIER_STEP over muted.
		expect(at(color, 'text.foreground').$value).toBe('#4e5a61')
		expect(report.notes.find((n) => n.path === 'text.foreground')?.note).toMatch(/#5c6a72 reaches only 4\.\d\d:1 on the fills it sits on/)
		expect(report.notes.some((n) => n.path === 'text.foreground' && /within 1\.1× of text\.muted-foreground/.test(n.note))).toBe(true)
		// An ink that holds AA everywhere it sits stays as it is.
		expect(generateTheme(minimal({ foreground: '#c0c0d0' }, { contrast: 'faithful' }), refs).color.text.foreground.$value).toBe('#c0c0d0')
		expect(floorIn(color, 'text.foreground-strong')).toBe(4.5)
		expect(floorIn(color, 'text.disabled-foreground')).toBe(3)
		expect(floorIn(color, 'ring')).toBe(3)
		expect(report.floors.filter((f) => f.got < f.min)).toEqual([])
		const bg = parseColor(at(color, 'surface.bg-0').$value)!
		const strong = contrast(parseColor(at(color, 'text.foreground-strong').$value)!, bg)
		expect(strong / contrast(parseColor(at(color, 'text.foreground').$value)!, bg)).toBeGreaterThanOrEqual(TIER_STEP)
	})

	it('faithful moves a too-soft ink only as far as AA needs', () => {
		const { color, report } = generateTheme(minimal({ background: '#1e1e2e', foreground: '#6a6a7a' }, { contrast: 'faithful' }), refs)
		const body = parseColor(at(color, 'text.foreground').$value)!
		// Body text also sits on the option chips' fills (textOnFill.ts); the lowest
		// of those and the surfaces is what it was moved for.
		const chip = (h: string) => over(parseColor(at(color, `tag.option.${h}.bg`).$value)!, parseColor(at(color, 'surface.bg-1').$value)!)
		const got = Math.min(
			...['surface.bg-0', 'surface.bg-1', 'surface.bg-2', 'surface.hover'].map((p) => contrast(body, parseColor(at(color, p).$value)!)),
			...['default', 'blue', 'green'].map((h) => contrast(body, chip(h))),
		)
		expect(got).toBeGreaterThanOrEqual(4.5)
		expect(report.notes.some((n) => n.path === 'text.foreground' && /reaches only/.test(n.note))).toBe(true)
		// It stops at AA, or, where muted text needs AA on the same fills, just TIER_STEP over muted.
		const bg = parseColor(at(color, 'surface.bg-0').$value)!
		const step = contrast(body, bg) / contrast(parseColor(at(color, 'text.muted-foreground').$value)!, bg)
		if (got >= 4.8) expect(step).toBeLessThan(TIER_STEP + 0.03)
	})

	it('names the theme, the level and the page when the page leaves no room', () => {
		expect(() => generateTheme(minimal({ background: '#777777', foreground: '#ffffff' }, { contrast: 'faithful' }), refs)).toThrow(
			/^test \(faithful contrast\) text\.foreground: even #ffffff reaches \d\.\d\d:1 on .*short of 4\.55\. The page \(surface\.bg-0, #777777\) is too close to the text: darken the background/,
		)
	})

	it('high solves text to AAA, makes washes solid and holds borders to 4.5:1', () => {
		for (const id of ['highContrastLight', 'highContrastDark']) {
			const { color, elevation, report } = generateTheme(seeds[`themes/${id}.json`], refs, `themes/${id}.json`)
			expect(report.floors.filter((f) => f.got < f.min), id).toEqual([])
			expect(floorIn(color, 'text.subtle-foreground')).toBe(7)
			expect(floorIn(color, 'text.foreground')).toBe(14)
			expect(floorIn(color, 'border.1')).toBe(4.5)
			const translucent = [...tokensOf(color)].filter(([path, node]) => typeof node.$value === 'string' && /^rgba|transparent\)$/.test(node.$value) && !/, 0\)$/.test(node.$value) && !['dialog.scrim', 'tone.text-shadow'].includes(path))
			expect(translucent.map(([p, n]) => `${p} ${n.$value}`), id).toEqual([])
			expect(at(elevation, 'elevation.edge.hair').$value.alpha).toBeUndefined()
			expect(color.$description).toMatch(/Contrast level: high/)
		}
	})

	it("refuses a seed whose level the resolver doesn't give", () => {
		const resolver = read('resolver.json')
		const seed = { ...seeds['themes/synthwave.json'], contrast: 'high' as const }
		expect(() => generateSeededThemes({ 'themes/synthwave.json': seed }, read, resolver)).toThrow(/contrast is high but resolver\.json gives synthwave standard contrast/)
	})
})
