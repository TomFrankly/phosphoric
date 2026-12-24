// @vitest-environment node
/** Scope modifiers (density): a context that overrides theme-independent tokens under its own selectors. */
import { describe, expect, it } from 'vitest'
import { buildTokens, emitAliasesCss, emitCss, resolveTokens } from './index'
import type { ResolverDoc } from './types'

const DESKTOP = ['.parasol-desktop', "[data-parasol-density='desktop']"]

function doc(desktop: Record<string, unknown>, extra: Record<string, unknown> = {}): ResolverDoc {
	return {
		sets: {
			primitive: { sources: [{ $type: 'dimension', step: { 4: { $value: '4px' }, 7: { $value: '28px' }, 9: { $value: '36px' } } }] },
			semantic: {
				sources: [
					{
						$type: 'dimension',
						control: { $extensions: { 'com.parasolui': { css: '--parasol-control-h' } }, md: { $value: '{step.9}' } },
						row: { $value: '{control.md}' },
						gap: { $value: '{step.4}' },
						...extra,
					},
				],
			},
		},
		modifiers: {
			theme: { contexts: { light: [{ ink: { $type: 'color', $value: '#000000' } }], dark: [{ ink: { $type: 'color', $value: '#ffffff' } }] } },
			density: {
				default: 'compact',
				contexts: { compact: [], desktop: [desktop] },
				$extensions: { 'com.parasolui': { contexts: { desktop: { label: 'Desktop', selectors: DESKTOP } } } },
			},
		},
	}
}

const desktopMd = { $type: 'dimension', control: { $extensions: { 'com.parasolui': { css: '--parasol-control-h' } }, md: { $value: '{step.7}' } } }

describe('scope modifiers', () => {
	it('keeps the default context as the base and records what the other one changes', () => {
		const set = resolveTokens(doc(desktopMd), {})
		expect(set.scopes).toEqual([
			{ name: 'density', default: 'compact', contexts: ['compact', 'desktop'], info: { compact: { label: 'Compact', selectors: [] }, desktop: { label: 'Desktop', selectors: DESKTOP } } },
		])
		expect(set.byPath.get('control.md').values.light).toEqual('36px')
		expect(set.byPath.get('control.md').scoped).toEqual({ density: { desktop: { raw: '{step.7}', value: '28px', source: 'modifiers.density.desktop[0]' } } })
		// row follows control.md, so it changes too; gap doesn't.
		expect(set.byPath.get('row').scoped?.density.desktop.value).toBe('28px')
		expect(set.byPath.get('gap').scoped).toBeUndefined()
	})

	it('writes the overrides, and what refers to them, under the context selectors after the themes', () => {
		const set = resolveTokens(doc(desktopMd), {})
		const css = emitCss(set)
		expect(css).toContain(`:root {\n\t--step-4: 4px;\n\t--step-7: 28px;\n\t--step-9: 36px;\n\t--parasol-control-h-md: var(--step-9);\n\t--row: var(--parasol-control-h-md);\n\t--gap: var(--step-4);\n}`)
		expect(css).toContain(`.parasol-desktop,\n[data-parasol-density='desktop'] {\n\t--parasol-control-h-md: var(--step-7);\n\t--row: var(--parasol-control-h-md);\n}`)
		expect(css.indexOf('.parasol-desktop')).toBeGreaterThan(css.indexOf('.ui-lab-dark'))
		expect(emitCss(set, { refs: 'resolve' })).toContain(`[data-parasol-density='desktop'] {\n\t--parasol-control-h-md: 28px;\n\t--row: 28px;\n}`)
	})

	it('redeclares root aliases of changed tokens there too', () => {
		const set = resolveTokens(doc(desktopMd), {})
		const css = emitAliasesCss(set, [{ name: '--old-row', token: 'row', scope: 'root' }, { name: '--old-gap', token: 'gap', scope: 'root' }])
		expect(css).toContain(`[data-parasol-density='desktop'] {\n\t--old-row: var(--row);\n}`)
		expect(css).not.toMatch(/desktop'\] \{[^}]*--old-gap/)
	})

	it('puts the resolved value per context, and the scopes, in tokens.ts', () => {
		const ts = buildTokens({ resolver: doc(desktopMd), files: {} }).files['tokens.ts']
		expect(ts).toContain("scoped: {\n\t\t\tdensity: { desktop: '28px' },\n\t\t},")
		expect(ts).toMatch(/export const scopes = \{\n\tdensity: \{\n\t\tdefault: 'compact',/)
	})

	it('refuses new tokens, themed tokens and type changes in a context', () => {
		expect(() => resolveTokens(doc({ $type: 'dimension', extra: { $value: '1px' } }), {})).toThrow("extra (density desktop, modifiers.density.desktop[0]): isn't a base token")
		expect(() => resolveTokens(doc({ ink: { $type: 'color', $value: '#123456' } }), {})).toThrow('ink: changes in density desktop but depends on the theme')
		expect(() => resolveTokens(doc({ gap: { $type: 'color', $value: '#123456' } }), {})).toThrow('gap: is dimension but density desktop makes it color')
		// A themed token that refers to a changed one can't follow it.
		const themedRef = doc(desktopMd)
		themedRef.modifiers.theme.contexts.dark = [{ ink: { $type: 'color', $value: '#ffffff' } }, { pad: { $value: '{control.md}' } }]
		themedRef.modifiers.theme.contexts.light = [{ ink: { $type: 'color', $value: '#000000' } }, { pad: { $value: '{gap}' } }]
		expect(() => resolveTokens(themedRef, {})).toThrow('pad: changes in density desktop but depends on the theme')
	})
})
