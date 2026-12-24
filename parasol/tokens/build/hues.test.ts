/**
 * The categorical hues keep their contrast (tokens/hues.json → generated/hues.css) in every theme:
 * each hue's text reads at 4.5:1 on the page and on its own tint, and its solid at 3:1 on the page.
 * The page is each theme's surface.bg-0 (--background), and a theme uses its scheme's rule. The
 * maths is OKLCH → sRGB with the CSS gamut mapping (chroma is reduced until the colour fits).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HUES, hueSchemes, hueSources } from '../generated/hues'
import { themeInfo, themes } from '../generated/themes'
import { tokens } from '../generated/tokens'
import resolver from '../tokens/resolver.json'
import { emitHuesCss, emitHuesTs, NEUTRAL, type HuesDoc, type ThemeHues } from './hues'

type Lab = [number, number, number]
type Rgb = [number, number, number]

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

function oklabToLinear([L, a, b]: Lab): Rgb {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
	return [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	]
}

function linearToOklab([r, g, b]: Rgb): Lab {
	const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
	const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
	const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
	return [
		0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
		1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
		0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
	]
}

const fits = (rgb: Rgb) => rgb.every((c) => c >= -1e-4 && c <= 1 + 1e-4)

/** oklch(L C h) in sRGB (linear), with chroma reduced until it fits the gamut. */
function oklch(L: number, C: number, h: number): Lab {
	const lab = (c: number): Lab => [L, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)]
	if (fits(oklabToLinear(lab(C)))) return lab(C)
	let lo = 0
	let hi = C
	for (let i = 0; i < 30; i++) {
		const mid = (lo + hi) / 2
		if (fits(oklabToLinear(lab(mid)))) lo = mid
		else hi = mid
	}
	return lab(lo)
}

const hex = (h: string): Lab => linearToOklab([1, 3, 5].map((i) => toLinear(parseInt(h.slice(i, i + 2), 16) / 255)) as Rgb)
const mix = (a: Lab, b: Lab, t: number): Lab => [0, 1, 2].map((i) => a[i] * t + b[i] * (1 - t)) as Lab
const luminance = (lab: Lab) => {
	const [r, g, b] = oklabToLinear(lab).map((c) => Math.min(1, Math.max(0, c)))
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (x: Lab, y: Lab) => {
	const [a, b] = [luminance(x), luminance(y)].sort((p, q) => q - p)
	return (a + 0.05) / (b + 0.05)
}

/** A page colour as tokens.ts resolves it: #rrggbb or a grey hsl(0 0% n%). */
function page(value: string): Lab {
	if (value.startsWith('#')) return hex(value)
	const grey = /^hsl\(0 0% ([\d.]+)%\)$/.exec(value)
	if (!grey) throw new Error(`can't read the page colour ${value}`)
	const v = Math.round((Number(grey[1]) / 100) * 255)
	return hex(`#${v.toString(16).padStart(2, '0').repeat(3)}`)
}

describe('categorical hues', () => {
	for (const theme of themes) {
		// A theme may nudge its scheme's lightness (resolver.json, the theme's `hues`).
		const { neutral, ...tuned } = (resolver.modifiers.theme.$extensions['com.parasolui'].themes as Record<string, { hues?: ThemeHues }>)[theme]?.hues ?? {}
		const scheme = { ...hueSchemes[themeInfo[theme].scheme], ...tuned }
		const bg = page(tokens['surface.bg-0'].values[theme])
		for (const hue of HUES) {
			it(`${hue} keeps its contrast in ${theme}`, () => {
				const { angle, chroma } = hue === NEUTRAL && neutral ? neutral : hueSources[hue]
				const solid = oklch(scheme.solidLightness, chroma, angle)
				const text = oklch(scheme.textLightness, chroma * scheme.textChroma, angle)
				const fill = mix(solid, bg, scheme.tintMix / 100)
				expect(contrast(text, bg), 'text on the page').toBeGreaterThanOrEqual(4.5)
				expect(contrast(text, fill), 'text on its tint').toBeGreaterThanOrEqual(4.5)
				expect(contrast(solid, bg), 'solid on the page').toBeGreaterThanOrEqual(3)
			})
		}
	}

	it('eighteen hues, named for the colour', () => {
		expect(HUES).toEqual(['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'teal', 'cyan', 'sky', 'blue', 'indigo', 'violet', 'purple', 'pink', 'rose', 'brown', 'slate', 'gray'])
	})

	it('every hue has its three roles in every theme block', () => {
		const css = readFileSync(join(__dirname, '../generated/hues.css'), 'utf8')
		const blocks = css.split('}').filter((b) => b.includes('--parasol-hue-l-text'))
		// One block per scheme, then one per theme that nudges its scheme's lightness, then the
		// always-light surfaces (Paper mode's sheet and its menus).
		const tuned = Object.values(resolver.modifiers.theme.$extensions['com.parasolui'].themes as Record<string, { hues?: ThemeHues }>).filter((t) => t.hues?.solidLightness !== undefined || t.hues?.textLightness !== undefined).length
		expect(blocks).toHaveLength(3 + tuned)
		for (const b of blocks) for (const hue of HUES) for (const role of ['', '-text', '-tint']) expect(b).toContain(`--parasol-hue-${hue}${role}:`)
		for (const theme of themes) expect(css, theme).toMatch(theme === 'light' ? /:root,\n:where\(\.light-mode\)/ : new RegExp(`parasol-${theme}|where\\(\\.dark`))
	})

	it("Paper mode's sheet and its menus take the light rule last, in every theme", () => {
		const css = readFileSync(join(__dirname, '../generated/hues.css'), 'utf8')
		const last = css.slice(css.lastIndexOf('[data-parasol-paper-sheet]'))
		expect(last).toMatch(/^\[data-parasol-paper-sheet\],\n\[data-parasol-paper-menu\] \{/)
		expect(last).toContain(`--parasol-hue-l-text: ${hueSchemes.light.textLightness};`)
		expect(last).toContain(`--parasol-hue-tint-mix: ${hueSchemes.light.tintMix}%;`)
		for (const hue of HUES) expect(last).toContain(`--parasol-hue-${hue}-tint: color-mix(in oklab, var(--parasol-hue-${hue}) var(--parasol-hue-tint-mix), var(--background));`)
	})

	it('a one-hue theme gives gray its own hue, so an uncolored icon keeps its tint', () => {
		const themesExt = resolver.modifiers.theme.$extensions['com.parasolui'].themes as Record<string, { hues?: ThemeHues; monochrome?: true }>
		for (const [t, info] of Object.entries(themesExt)) if (info.monochrome) expect(info.hues?.neutral, t).toBeDefined()
		for (const t of ['hacker', 'terminalAmber']) {
			const css = readFileSync(join(__dirname, `../generated/themes/${t}.css`), 'utf8')
			const { angle, chroma } = themesExt[t].hues!.neutral!
			expect(css).toContain(`--parasol-hue-gray-h: ${angle};`)
			expect(css).toContain(`--parasol-hue-gray-c: ${chroma};`)
			// DesktopShell's inactive window fades its icons without greying them.
			expect(css).toContain('--parasol-inactive-icon-filter: none;')
		}
		expect(readFileSync(join(__dirname, '../generated/themes/nordDark.css'), 'utf8')).toContain('--parasol-inactive-icon-filter: grayscale(1);')
		expect(() => emitHuesCss(JSON.parse(readFileSync(join(__dirname, '../tokens/hues.json'), 'utf8')), { modifiers: { theme: { contexts: { x: [] }, $extensions: { 'com.parasolui': { themes: { x: { label: 'X', scheme: 'dark', hues: { neutral: { angle: 1 } } } } } } } } } as never)).toThrow(/neutral needs an angle and a chroma/)
	})

	it('refuses a hue without an angle', () => {
		const doc = JSON.parse(readFileSync(join(__dirname, '../tokens/hues.json'), 'utf8')) as HuesDoc
		const bad = { ...doc, hues: { ...doc.hues, mauve: { chroma: 0.1 } } } as unknown as HuesDoc
		expect(() => emitHuesTs(bad)).toThrow(/mauve needs an angle/)
		expect(() => emitHuesCss({ ...doc, hues: { Bad: { angle: 1, chroma: 0 } } }, { modifiers: {} } as never)).toThrow(/lowercase/)
	})
})
