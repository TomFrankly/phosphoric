/** Theme effects (effects.ts): the registry's checks, the CSS and TS it writes, and generated/ up to date. */
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildEffects, effectCssFiles, type EffectsDoc, type EffectSources } from './index'
import type { ResolverDoc } from './types'

const TOKENS = resolve(__dirname, '../tokens')

const resolver = (themes: Record<string, unknown> = {}): ResolverDoc => ({
	modifiers: {
		theme: {
			contexts: { light: [], dark: [], hacker: [] },
			$extensions: { 'com.parasolui': { themes } },
		},
	},
})

const glow = { label: 'Glow', what: 'It glows.', kind: 'level' as const, levels: { subtle: { vars: { radius: '3px' } }, strong: { vars: { radius: '6px' } } }, css: 'glow.css' }
const soft = {
	label: 'Soft',
	what: 'It blurs.',
	kind: 'level' as const,
	levels: { a: { vars: { blur: '0.2px' } }, b: { vars: { blur: '0.3px' } } },
	css: 'soft.css',
	waives: [{ rule: 'no-text-blur', why: 'On purpose.', limit: { blur: '0.35px' } }],
}
const CSS = {
	'glow.css': ':root[data-parasol-fx-glow] body { text-shadow: 0 0 var(--parasol-fx-glow-radius) red; }',
	'soft.css': ':root[data-parasol-fx-soft] #parasol-fx-screen::before { backdrop-filter: blur(var(--parasol-fx-soft-blur)); }',
}

function build(effects: EffectsDoc['effects'], themes: Record<string, unknown> = {}, css: Record<string, string> = CSS) {
	const sources: EffectSources = { resolver: resolver(themes), effects: { effects }, css }
	return buildEffects(sources)
}

const hacker = (effects: unknown) => ({ hacker: { label: 'Hacker', scheme: 'dark', effects } })

describe('the registry', () => {
	it('writes each level as variables on its attribute, and the rules in @layer effect, screen only', () => {
		const { files } = build({ glow })
		const css = files['effects.css']
		expect(css).toContain("@layer effect {\n\t@media screen and (forced-colors: none) {")
		expect(css).toContain("\t\t:root[data-parasol-fx-glow='subtle'] {\n\t\t\t--parasol-fx-glow-radius: 3px;\n\t\t}")
		expect(css).toContain(CSS['glow.css'])
		expect(css).toContain("@media (prefers-reduced-motion: reduce) {\n\t\t.parasol-fx-moving {")
		expect(css).toContain(":root[data-parasol-motion='reduced'] .parasol-fx-moving {")
	})

	it('refuses levels that disagree, too many levels, and a toggle that isn’t on', () => {
		expect(() => build({ glow: { ...glow, levels: { subtle: { vars: { radius: '3px' } }, strong: { vars: {} } } } })).toThrow('strong is missing var radius')
		expect(() => build({ glow: { ...glow, levels: { a: {}, b: {}, c: {}, d: {} } } })).toThrow('two or three levels')
		expect(() => build({ glow: { ...glow, kind: 'toggle' } })).toThrow('a toggle has one level, on')
		expect(() => build({ glow: { ...glow, levels: { off: {}, on: {} } } })).toThrow("off is every effect's first level")
	})

	it('makes CSS that moves name its moving parts', () => {
		const css = { ...CSS, 'glow.css': '@keyframes flick { to { opacity: 0 } } .x { animation: flick 1s; }' }
		expect(() => build({ glow }, {}, css)).toThrow('must name its moving parts')
		expect(build({ glow: { ...glow, moving: ['flicker'] } }, {}, css).set.effects[0].moving).toEqual(['flicker'])
	})

	it('allows blur only under a no-text-blur waiver with a limit no level passes', () => {
		expect(build({ soft }).set.effects[0].waives[0]).toMatchObject({ rule: 'no-text-blur', limit: { blur: '0.35px' } })
		expect(() => build({ soft: { ...soft, waives: [] } })).toThrow('needs a no-text-blur waiver')
		expect(() => build({ soft: { ...soft, waives: [{ ...soft.waives[0], limit: { blur: '0.25px' } }] } })).toThrow('b: blur 0.3px is over its no-text-blur limit 0.25px')
		expect(() => build({ soft: { ...soft, waives: [{ ...soft.waives[0], limit: {} }] } })).toThrow('needs a limit')
		expect(() => build({ soft: { ...soft, waives: [{ ...soft.waives[0], rule: 'any-blur' }] } })).toThrow("waives any-blur, which isn't a rule")
	})

	it('tells glass (a panel blurring its backdrop) from text blur (design rule 33)', () => {
		const frost = { label: 'Frost', what: 'Frosted panels.', kind: 'toggle' as const, levels: { on: { vars: { blur: '12px' } } }, css: 'frost.css' }
		const panel = ':root[data-parasol-fx-frost] .parasol-popup { backdrop-filter: blur(var(--parasol-fx-frost-blur)); }'
		const solid = `${panel}\n@media (prefers-reduced-transparency: reduce) {\n\t:root[data-parasol-fx-frost] .parasol-popup { backdrop-filter: none; }\n}`
		// Glass needs no waiver, only its Solid fallback.
		expect(build({ frost }, {}, { 'frost.css': solid }).set.effects[0].waives).toEqual([])
		expect(() => build({ frost }, {}, { 'frost.css': panel })).toThrow('needs a Solid fallback')
		expect(build({ frost }, {}, { 'frost.css': ':root[data-parasol-fx-frost] .parasol-popup { backdrop-filter: var(--parasol-glass-media-filter); }' }).set.effects).toHaveLength(1)
		// Blurring text itself, or the backdrop of the overlay that lies over all text, still needs the waiver.
		expect(() => build({ frost }, {}, { 'frost.css': ':root[data-parasol-fx-frost] p { filter: blur(var(--parasol-fx-frost-blur)); }' })).toThrow('blurs text (:root[data-parasol-fx-frost] p { filter })')
		expect(() => build({ soft: { ...soft, waives: [] } })).toThrow('#parasol-fx-screen::before { backdrop-filter }')
	})

	it('marks effects that draw in the screen overlay', () => {
		const { set } = build({ glow, soft })
		expect(set.effects.map((e) => [e.id, e.screen])).toEqual([['glow', false], ['soft', true]])
	})
})

describe('a theme’s offer', () => {
	const offer = { offers: ['glow', 'soft'], default: 'subtle', presets: { subtle: { values: { glow: 'subtle' } }, full: { values: { glow: 'strong', soft: 'a' } } } }

	it('lists Off first and fills every preset with every offered effect', () => {
		const t = build({ glow, soft }, hacker(offer)).set.themes.hacker
		expect(t.presets).toEqual(['off', 'subtle', 'full'])
		expect(t.values.off).toEqual({ glow: 'off', soft: 'off' })
		expect(t.values.subtle).toEqual({ glow: 'subtle', soft: 'off' })
		expect(t.presetLabels.full).toBe('Full')
	})

	it('refuses unknown effects and levels, and a default that turns on a waiver', () => {
		expect(() => build({ glow }, hacker({ ...offer, offers: ['glow', 'soft'] }))).toThrow("offer soft, which effects.json doesn't have")
		expect(() => build({ glow, soft }, hacker({ ...offer, presets: { subtle: { values: { glow: 'loud' } } } }))).toThrow("sets glow to loud, which isn't one of its levels")
		expect(() => build({ glow, soft }, hacker({ ...offer, default: 'full' }))).toThrow('a waiver is never a theme’s default'.replace('’', "'"))
		expect(() => build({ glow, soft }, hacker({ ...offer, default: 'loud' }))).toThrow("default loud isn't a preset")
	})
})

describe('the real registry', () => {
	it('generated/effects.* match tokens/effects.json (run `npm run tokens:build`)', () => {
		const doc = JSON.parse(readFileSync(join(TOKENS, 'effects.json'), 'utf8')) as EffectsDoc
		const css = Object.fromEntries(effectCssFiles(doc).map((f) => [f, readFileSync(join(TOKENS, f), 'utf8')]))
		const res = JSON.parse(readFileSync(join(TOKENS, 'resolver.json'), 'utf8')) as ResolverDoc
		const { files } = buildEffects({ resolver: res, effects: doc, css })
		for (const [name, text] of Object.entries(files)) {
			const path = resolve(__dirname, '../generated', name)
			expect(existsSync(path) && readFileSync(path, 'utf8'), name).toBe(text)
		}
	})

	it('every glass token turns solid under reduced transparency and forced colours (rule 33)', () => {
		const css = readFileSync(resolve(__dirname, '../generated/tokens.css'), 'utf8')
		const names = [...new Set([...css.matchAll(/(--parasol-glass-[\w-]+):/g)].map((m) => m[1]))]
		expect(names.length).toBeGreaterThan(0)
		const solid = css.slice(css.indexOf('@media (prefers-reduced-transparency: reduce), (forced-colors: active)'))
		for (const name of names) {
			const v = new RegExp(`${name}: ([^;]+);`).exec(solid)?.[1]
			expect(v, `${name} has no Solid fallback`).toBeDefined()
			if (name.endsWith('-filter')) expect(v).toBe('none')
			else expect(v, name).not.toContain('transparent')
		}
	})

	/** Every approved waiver. A new one is a design decision: add it here once it's agreed. */
	const APPROVED_WAIVERS = ['phosphor:no-text-blur']

	it('waives only approved rules', () => {
		const doc = JSON.parse(readFileSync(join(TOKENS, 'effects.json'), 'utf8')) as EffectsDoc
		const waivers = Object.entries(doc.effects).flatMap(([id, e]) => (e.waives ?? []).map((w) => `${id}:${w.rule}`))
		expect(waivers.filter((w) => !APPROVED_WAIVERS.includes(w))).toEqual([])
	})
})

describe('font effects (design rule 67)', () => {
	const mono = { label: 'Mono', what: 'Mono.', kind: 'toggle' as const, levels: { on: {} }, css: 'mono.css' }
	const monoCss = { ...CSS, 'mono.css': ":root[data-parasol-fx-mono] { --font-family: 'Geist Mono', monospace !important; }" }

	it('makes an effect that sets a font say which font setting it presets', () => {
		expect(() => build({ mono }, {}, monoCss)).toThrow('say which font setting it presets')
		expect(() => build({ mono: { ...mono, font: 'body' as never } }, {}, monoCss)).toThrow("isn't a font setting")
		expect(build({ mono: { ...mono, font: 'app' } }, {}, monoCss).set.effects[0].font).toBe('app')
		expect(() => build({ glow }, {}, { ...CSS, 'glow.css': ':root[data-parasol-fx-glow] p { font-family: serif; }' })).toThrow('design rule 67')
	})

	it('keeps a font effect to fonts only', () => {
		const more = { ...CSS, 'mono.css': ':root[data-parasol-fx-mono] { --font-family: monospace !important; letter-spacing: 1px; }' }
		expect(() => build({ mono: { ...mono, font: 'app' } }, {}, more)).toThrow('sets fonts and nothing else, but sets letter-spacing')
		expect(() => build({ mono: { ...mono, font: 'app' } }, {}, { ...CSS, 'mono.css': ':root[data-parasol-fx-mono] { color: red; }' })).toThrow('sets fonts and nothing else')
		expect(() => build({ mono: { ...mono, font: 'app', levels: { on: { vars: { size: '1px' } } } } }, {}, monoCss)).toThrow('has no vars, script, overlay or moving parts')
	})

	it('writes the layer and controls marks, and refuses marks that clash', () => {
		const withMarks = (layers: string, controls: string) =>
			buildEffects({ resolver: resolver(), effects: { effects: { glow }, layers: { attr: layers }, controls: { attr: controls } }, css: CSS })
		const { set, files } = withMarks('data-parasol-fx-layer', 'data-parasol-fx-controls')
		expect([set.layerAttr, set.controlsAttr]).toEqual(['data-parasol-fx-layer', 'data-parasol-fx-controls'])
		expect(files['effects.ts']).toContain("export const effectLayerAttr = 'data-parasol-fx-layer'")
		expect(files['effects.ts']).toContain("export const effectControlsAttr = 'data-parasol-fx-controls'")
		expect(files['effects.css']).toContain('[data-parasol-fx-layer] {\n\t\t\tdisplay: none !important;')
		expect(() => withMarks('data-layer', 'data-parasol-fx-controls')).toThrow('must be a data-parasol-fx-* attribute')
		expect(() => withMarks('data-parasol-fx-glow', 'data-parasol-fx-controls')).toThrow("is an effect's own attribute")
		expect(() => withMarks('data-parasol-fx-x', 'data-parasol-fx-x')).toThrow('need marks of their own')
	})
})
