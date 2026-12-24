// Raised edges (flourish raised-edges): the edge options are loaded with the kit but stay
// off until <html> asks for one, so no surface changes by default.
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const styles = resolve(dirname(fileURLToPath(import.meta.url)), '../styles')
const css = readFileSync(resolve(styles, 'raised-edges.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

/** Every style rule's selector list (at-rule preludes left out). */
function selectors(source: string): string[] {
	const out: string[] = []
	for (const m of source.matchAll(/([^{};]+)\{/g)) {
		const prelude = m[1].trim()
		if (prelude.startsWith('@')) continue
		out.push(...prelude.split(/,(?![^(]*\))/).map((s) => s.trim()))
	}
	return out
}

describe('raised edges', () => {
	it('is loaded by the kit', () => {
		expect(readFileSync(resolve(styles, 'parasol.css'), 'utf8')).toContain("@import './raised-edges.css';")
	})

	it('changes nothing unless <html> sets data-parasol-raised-edge or data-parasol-well-edge', () => {
		const all = selectors(css)
		expect(all.length).toBeGreaterThan(5)
		for (const s of all) expect(s, s).toMatch(/^:root(\[data-parasol-(raised|well)-edge[^\]]*\]|:is\(\[data-parasol-raised-edge\], \[data-parasol-well-edge\]\))/)
	})

	it('steps aside for a Look’s edges and keeps Tactility’s rim', () => {
		for (const s of selectors(css).filter((s) => s.startsWith(':root[data-parasol-raised-edge]') && s.includes(' '))) {
			expect(s, s).toContain(':not([data-parasol-edges])')
		}
		expect(css.match(/var\(--parasol-tact-panel-rim\)/g)?.length).toBe(2)
	})

	it('draws only with theme tokens', () => {
		// No literal colours: every line colour is a theme token, and shadow ink takes the theme's alpha.
		expect(css).not.toMatch(/#(?!0000\b)[0-9a-f]{3,8}\b/i)
		for (const m of css.matchAll(/rgba?\(([^)]*)\)/g)) expect(m[1], m[0]).toMatch(/var\(--parasol-/)
	})
})
