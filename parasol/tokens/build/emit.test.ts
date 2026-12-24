// @vitest-environment node
/**
 * The emitters' exact output. `__fixtures__/basic.expected/` is what `buildTokens` makes of
 * `__fixtures__/basic/`; after a deliberate change to the output, regenerate it with
 *   npm run tokens:build -- --in packages/tokens/build/__fixtures__/basic --out packages/tokens/build/__fixtures__/basic.expected
 * and review the diff. The small cases below spell their output out in full.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { sources } from './__fixtures__/load.test-helper'
import { buildTokens, cssOf, emitAliasesCss, emitCss, emitNative, HEADER_TEXT, nativeOf, OUTPUT_FILES, parseAliases, resolveTokens } from './index'
import type { ResolverDoc } from './types'

const expected = (name: string) => readFileSync(resolve(__dirname, '__fixtures__/basic.expected', name), 'utf8')
const CSS_HEADER = `/* ${HEADER_TEXT} */\n`
const TS_HEADER = `// ${HEADER_TEXT}\n`

/** A one-set, two-theme resolver around inline token documents. */
function tiny(light: Record<string, unknown>, dark: Record<string, unknown>, base: Record<string, unknown> = {}): ResolverDoc {
	return {
		sets: { primitive: { sources: [base] } },
		modifiers: { theme: { contexts: { light: [light], dark: [dark] } } },
	}
}

describe('buildTokens on the basic fixture', () => {
	const result = buildTokens(sources('basic'))

	it('writes every output file exactly', () => {
		expect(Object.keys(result.files)).toEqual([...OUTPUT_FILES])
		for (const name of OUTPUT_FILES) expect(result.files[name], name).toBe(expected(name))
	})

	it('is deterministic: same input, same bytes; no paths or timestamps', () => {
		const again = buildTokens(sources('basic'))
		expect(again.files).toEqual(result.files)
		for (const [name, text] of Object.entries(result.files)) {
			expect(text.startsWith(name.endsWith('.css') ? CSS_HEADER : TS_HEADER), name).toBe(true)
			expect(text, name).not.toMatch(/\/Users\/|\d{4}-\d{2}-\d{2}T|[A-Z]:\\/)
		}
	})
})

describe('tokens.css', () => {
	it('puts base tokens on :root and themed ones on the theme selectors, refs as var()', () => {
		const set = resolveTokens(
			tiny(
				{ $type: 'color', fg: { $value: '{gray.9}' }, accent: { $value: '#2a6bd1' } },
				{ $type: 'color', fg: { $value: '{gray.1}' }, accent: { $value: '#2a6bd1' } },
				{ gray: { $type: 'color', 1: { $value: '#eeeeee' }, 9: { $value: '#111111' } }, pad: { $type: 'dimension', $value: { value: 0.5, unit: 'rem' } } },
			),
			{},
		)
		expect(emitCss(set)).toBe(
			`${CSS_HEADER}
:root {
	--gray-1: #eeeeee;
	--gray-9: #111111;
	--pad: 0.5rem;
	--accent: #2a6bd1;
}

:root,
:where(.light-mode) {
	--fg: var(--gray-9);
}

:root:where(.dark, .dark-mode),
:root.parasol-dark,
.ui-lab-dark {
	--fg: var(--gray-1);
}
`,
		)
		// Resolved instead of var(), and custom selectors. Light shares the base selector, so one block.
		expect(emitCss(set, { refs: 'resolve', selectors: { base: [':host'], themes: { light: [':host'], dark: [':host(.dark)'] } } })).toBe(
			`${CSS_HEADER}
:host {
	--gray-1: #eeeeee;
	--gray-9: #111111;
	--pad: 0.5rem;
	--fg: #111111;
	--accent: #2a6bd1;
}

:host(.dark) {
	--fg: #eeeeee;
}
`,
		)
		expect(() => emitCss(set, { selectors: { themes: { light: [':root'] } } })).toThrow('no CSS selectors for theme dark')
	})

	it('has only the header when there are no tokens', () => {
		expect(emitCss(resolveTokens({}, {}))).toBe(CSS_HEADER)
	})
})

describe('aliases.css', () => {
	const set = resolveTokens(sources('basic').resolver, sources('basic').files)

	it('reads aliases.json', () => {
		expect(
			parseAliases({
				$description: 'skipped',
				'--a': 'text.muted-foreground',
				'--b': '{fill.primary-solid}',
				'--c': { token: 'surface.bg-0', scope: 'mode' },
			}),
		).toEqual([
			{ name: '--a', token: 'text.muted-foreground', scope: 'root' },
			{ name: '--b', token: 'fill.primary-solid', scope: 'root' },
			{ name: '--c', token: 'surface.bg-0', scope: 'mode' },
		])
		expect(parseAliases(undefined)).toEqual([])
		expect(() => parseAliases({ 'color-x': 'a' })).toThrow("color-x isn't a CSS custom property")
		expect(() => parseAliases({ '--x': { token: 'a', scope: 'page' as 'root' } })).toThrow('unknown scope page')
		expect(() => parseAliases({ '--x': 4 as unknown as string })).toThrow('must map to a token path')
	})

	it('declares root aliases where their token is, and the mode layer per theme', () => {
		const aliases = parseAliases({
			'--color-parasol-text-2': 'text.muted-foreground',
			'--text-secondary': 'text.muted-foreground',
			'--primary': 'fill.primary-solid',
			'--color-mode-text-2': { token: 'text.muted-foreground', scope: 'mode' },
		})
		expect(emitAliasesCss(set, aliases)).toBe(
			`${CSS_HEADER}
:root,
:where(.light-mode),
:root:where(.dark, .dark-mode),
:root.parasol-dark,
.ui-lab-dark {
	--color-parasol-text-2: var(--muted-foreground);
	--text-secondary: var(--muted-foreground);
}

:root {
	--primary: var(--primary-solid);
}

:root:where(.light-mode),
:where(.light-mode) {
	--color-mode-text-2: #4a4a4a;
}

:root:where(.dark-mode),
:where(.dark-mode) {
	--color-mode-text-2: #c4c4c4;
}
`,
		)
		expect(emitAliasesCss(set, aliases.slice(0, 1), { refs: 'resolve' })).toBe(
			`${CSS_HEADER}
:root,
:where(.light-mode) {
	--color-parasol-text-2: #4a4a4a;
}

:root:where(.dark, .dark-mode),
:root.parasol-dark,
.ui-lab-dark {
	--color-parasol-text-2: #c4c4c4;
}
`,
		)
	})

	it('refuses aliases that point nowhere or take a token name', () => {
		expect(() => emitAliasesCss(set, parseAliases({ '--x': 'text.nope' }))).toThrow("--x → text.nope, which doesn't exist")
		expect(() => emitAliasesCss(set, parseAliases({ '--gray-700': 'gray.0' }))).toThrow('--gray-700 is already the name of gray.700')
	})
})

describe('tokens.ts', () => {
	it('names the JSON file that declares each token, and keeps its var() text', () => {
		const ts = buildTokens(sources('basic')).files['tokens.ts']
		// A primitive: one file, and its value is already the CSS text.
		expect(ts).toMatch(/'gray\.700': \{[^}]*values: \{ light: '#4a4a4a', dark: '#4a4a4a' \},\n\t\tfile: 'primitive\/color\.json',\n\t\},/)
		// A themed alias: each theme's file, and the var() it is declared with.
		expect(ts).toContain(
			[
				"\t\tcssValues: { light: 'var(--gray-700)', dark: 'var(--gray-300)' },",
				"\t\taliasOf: { light: 'gray.700', dark: 'gray.300' },",
				"\t\tfile: 'semantic/color.light.json',",
				"\t\tfiles: { light: 'semantic/color.light.json', dark: 'semantic/color.dark.json' },",
			].join('\n'),
		)
		expect(ts).toContain('export function tokenFile(path: TokenPath, theme: Theme = defaultTheme): string {')
	})
})

describe('native.ts', () => {
	it('writes per-theme colour objects by native key, and motion as numbers', () => {
		const set = resolveTokens(
			tiny(
				{ $type: 'color', bg: { $value: '#ffffff', $extensions: { 'com.parasolui': { native: 'background' } } }, edge: { $value: { colorSpace: 'srgb', components: [0, 0, 0], alpha: 0.11 }, $extensions: { 'com.parasolui': { native: 'border' } } } },
				{ $type: 'color', bg: { $value: '#1f1f1f', $extensions: { 'com.parasolui': { native: 'background' } } }, edge: { $value: { colorSpace: 'srgb', components: [1, 1, 1], alpha: 0.11 }, $extensions: { 'com.parasolui': { native: 'border' } } } },
			),
			{},
		)
		expect(emitNative(set)).toBe(
			`${TS_HEADER}
export const light = { background: '#ffffff', border: 'rgba(0, 0, 0, 0.11)' }
export type Colors = typeof light
export const dark: Colors = { background: '#1f1f1f', border: 'rgba(255, 255, 255, 0.11)' }

export const motion = {
	duration: {},
	easing: {},
	spring: {},
} as const
export type Motion = typeof motion

/** \`motion.duration\` under reduced motion: movement goes to 0, \`keep\` durations stay. */
export const reducedMotion = {
	duration: {},
} as const satisfies { duration: { [K in keyof Motion['duration']]: number } }

export const theme = { light, dark, motion, reducedMotion } as const
export type Theme = typeof theme
`,
		)
	})

	it('refuses clashing keys and bad names', () => {
		const ext = (native: unknown) => ({ $extensions: { 'com.parasolui': { native } } })
		const doc = { $type: 'color', a: { $value: '#000', ...ext('fg') }, b: { $value: '#111', ...ext('fg') } }
		expect(() => emitNative(resolveTokens(tiny(doc, doc), {}))).toThrow('native.ts: b and a both want theme.fg')
		const bad = { $type: 'color', a: { $value: '#000', ...ext('muted-foreground') } }
		expect(() => emitNative(resolveTokens(tiny(bad, bad), {}))).toThrow('native must be a JS identifier or false')
		const p3 = { $type: 'color', a: { $value: { colorSpace: 'display-p3', components: [1, 0, 0] }, ...ext('red') } }
		expect(() => emitNative(resolveTokens(tiny(p3, p3), {}))).toThrow('React Native needs an srgb or hsl colour')
	})
})

describe('value formatting', () => {
	it('writes colours, dimensions, durations, curves, fonts and composites', () => {
		expect(cssOf('color', '#ABC', 'x')).toBe('#aabbcc')
		expect(cssOf('color', '#00000080', 'x')).toBe('rgb(0 0 0 / 0.502)')
		expect(cssOf('color', { colorSpace: 'srgb', components: [1, 0.5, 0] }, 'x')).toBe('#ff8000')
		expect(cssOf('color', { colorSpace: 'oklch', components: [0.62, 0.19, 259.8], alpha: 0.5 }, 'x')).toBe('oklch(0.62 0.19 259.8 / 0.5)')
		expect(cssOf('color', { colorSpace: 'display-p3', components: [1, 0, 'none'] }, 'x')).toBe('color(display-p3 1 0 none)')
		expect(cssOf('color', { colorSpace: 'hsl', components: [210, 50, 40] }, 'x')).toBe('hsl(210 50% 40%)')
		expect(cssOf('color', 'color-mix(in srgb, red 5%, transparent)', 'x')).toBe('color-mix(in srgb, red 5%, transparent)')
		expect(cssOf('dimension', { value: 0.5, unit: 'rem' }, 'x')).toBe('0.5rem')
		expect(cssOf('dimension', '12px', 'x')).toBe('12px')
		expect(cssOf('duration', { value: 0.2, unit: 's' }, 'x')).toBe('200ms')
		expect(cssOf('cubicBezier', [0, 0, 1, 1], 'x')).toBe('linear')
		expect(cssOf('cubicBezier', [0.4, 0, 0.2, 1], 'x')).toBe('cubic-bezier(0.4, 0, 0.2, 1)')
		expect(cssOf('fontFamily', ['Geist', 'Hanken Grotesk', 'system-ui', 'sans-serif'], 'x')).toBe("Geist, 'Hanken Grotesk', system-ui, sans-serif")
		expect(cssOf('fontWeight', 600, 'x')).toBe('600')
		expect(
			cssOf(
				'shadow',
				[
					{ color: '#000', offsetX: '0px', offsetY: '1px', blur: '2px', spread: '0px', inset: true },
					{ color: { colorSpace: 'srgb', components: [0, 0, 0], alpha: 0.2 }, offsetX: '0px', offsetY: '8px', blur: '16px', spread: '-4px' },
				],
				'x',
			),
		).toBe('inset 0px 1px 2px 0px #000000, 0px 8px 16px -4px rgb(0 0 0 / 0.2)')
		expect(cssOf('shadow', 'none', 'x')).toBe('none')
		expect(cssOf('shadow', ['inset 0 1px 0 var(--hi)', { color: '#000', offsetX: '0px', offsetY: '1px', blur: '2px' }], 'x')).toBe('inset 0 1px 0 var(--hi), 0px 1px 2px 0px #000000')
		expect(cssOf('gradient', [{ color: '#a6fff2', position: 0 }, { color: '#17c3b2', position: 0.5 }, { color: '#067a70', position: 1 }], 'x')).toBe('linear-gradient(to bottom, #a6fff2 0%, #17c3b2 50%, #067a70 100%)')
		expect(cssOf('gradient', 'none', 'x')).toBe('none')
		expect(cssOf('transition', { duration: '150ms', timingFunction: [0.2, 0.8, 0.2, 1], delay: '20ms' }, 'x')).toBe('150ms cubic-bezier(0.2, 0.8, 0.2, 1) 20ms')
	})

	it('refuses what it cannot write', () => {
		expect(() => cssOf('dimension', { value: 4, unit: 'em' }, 'pad')).toThrow('pad: expected { value, unit } with unit px or rem')
		expect(() => cssOf('cubicBezier', [2, 0, 0, 1], 'e')).toThrow('cubicBezier x values must be 0–1')
		expect(() => cssOf('typography', {}, 't')).toThrow("$type typography isn't supported by this generator yet")
		expect(() => cssOf('color', 4, 'c')).toThrow('not a colour')
		expect(() => cssOf('gradient', [{ color: '#000', position: 2 }], 'g')).toThrow("g: a gradient stop's position is a number 0–1")
	})

	it('gives React Native plain values', () => {
		expect(nativeOf('color', '#2A6BD1', 'x')).toBe('#2a6bd1')
		expect(nativeOf('dimension', { value: 0.5, unit: 'rem' }, 'x')).toBe(8)
		expect(nativeOf('duration', { value: 0.3, unit: 's' }, 'x')).toBe(300)
		expect(nativeOf('cubicBezier', [0.4, 0, 1, 1], 'x')).toEqual([0.4, 0, 1, 1])
		expect(nativeOf('color', { colorSpace: 'hsl', components: [0, 0, 12] }, 'x')).toBe('#1f1f1f')
		expect(nativeOf('color', { colorSpace: 'hsl', components: [210, 50, 40], alpha: 0.5 }, 'x')).toBe('rgba(51, 102, 153, 0.5)')
	})
})

describe('themes past light and dark (t077)', () => {
	const three = (extra: Record<string, unknown> = {}): ResolverDoc => ({
		sets: { primitive: { sources: [{}] } },
		modifiers: {
			theme: {
				contexts: {
					light: [{ $type: 'color', bg: { $value: '#ffffff' } }],
					dark: [{ $type: 'color', bg: { $value: '#1f1f1f' } }],
					paper: [{ $type: 'color', bg: { $value: '#fbf6ea' } }],
				},
				...extra,
			},
		},
	})

	it('gives a theme no selectors list the page class, container class and UI Lab column, after light', () => {
		const css = emitCss(resolveTokens(three(), {}))
		expect(css).toContain(':root.parasol-paper,\n.paper-mode,\n.ui-lab-paper {\n\t--bg: #fbf6ea;\n}')
		expect(css.indexOf('.paper-mode')).toBeGreaterThan(css.indexOf('.light-mode'))
	})

	it('reads labels and schemes from the theme modifier, defaulting to the context name and light', () => {
		expect(resolveTokens(three(), {}).themeInfo).toEqual({
			light: { label: 'Light', scheme: 'light' },
			dark: { label: 'Dark', scheme: 'dark' },
			paper: { label: 'Paper', scheme: 'light' },
		})
		const named = three({ $extensions: { 'com.parasolui': { themes: { paper: { label: 'Night paper', scheme: 'dark' } } } } })
		expect(resolveTokens(named, {}).themeInfo.paper).toEqual({ label: 'Night paper', scheme: 'dark' })
		expect(() => resolveTokens(three({ $extensions: { 'com.parasolui': { themes: { nope: {} } } } }), {})).toThrow('names nope')
		expect(() => resolveTokens(three({ $extensions: { 'com.parasolui': { themes: { paper: { scheme: 'dim' } } } } }), {})).toThrow('must be light or dark')
	})

	it("the generated output carries sepia next to light and dark", () => {
		const generated = (name: string) => readFileSync(resolve(__dirname, '../generated', name), 'utf8')
		const native = generated('native.ts')
		expect(native).toMatch(/\nexport const light = \{/)
		expect(native).toMatch(/\nexport const dark: Colors = \{/)
		expect(native).toMatch(/\nexport const sepia: Colors = \{[^}]*primaryText: '#8a4b14'/)
		expect(native).toMatch(/export const theme = \{ light, dark, sepia(, \w+)*, motion, reducedMotion \} as const/)
		const ts = generated('themes.ts')
		expect(ts).toMatch(/export const themes = \['light', 'dark', 'sepia'(, '[\w-]+')*\] as const/)
		expect(ts).toContain("sepia: { label: 'Sepia', scheme: 'light', category: 'standard', tier: 'pro', icon: 'lucide:book' }")
		const css = generated('tokens.css')
		expect(css).toContain(':root.parasol-sepia,\n.sepia-mode,\n.ui-lab-sepia,\nhtml.reader-sepia {')
	})
})
