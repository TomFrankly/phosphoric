// Tactility (tact.css) is an opt-in sheet: an app imports it by package path and turns it on with
// data-parasol-tact on <html>. Without the attribute, or with "off", it styles nothing.
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const css = readFileSync(resolve(root, 'styles/tact.css'), 'utf8')
	.replace(/\/\*[\s\S]*?\*\//g, '')
	// Keyframe steps (from, 50%, to) aren't selectors.
	.replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')

/** Splits a selector list at its top-level commas. */
function split(list: string): string[] {
	const out: string[] = []
	let depth = 0
	let start = 0
	for (let i = 0; i < list.length; i++) {
		const c = list[i]
		if (c === '(') depth++
		else if (c === ')') depth--
		else if (c === ',' && depth === 0) {
			out.push(list.slice(start, i))
			start = i + 1
		}
	}
	out.push(list.slice(start))
	return out.map((s) => s.replace(/\s+/g, ' ').trim())
}

describe('tact.css', () => {
	it('is exported as @parasolui/ui/styles/tact.css', () => {
		const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
		expect(pkg.exports['./styles/tact.css']).toBe('./styles/tact.css')
	})

	it('is listed in COMPONENTS.md', () => {
		expect(readFileSync(resolve(root, 'COMPONENTS.md'), 'utf8')).toContain('| `tact.css` | `@parasolui/ui/styles/tact.css` |')
	})

	it('styles nothing unless <html> sets data-parasol-tact to something other than off', () => {
		const all: string[] = []
		for (const m of css.matchAll(/([^{};]+)\{/g)) {
			const prelude = m[1]!.trim()
			if (!prelude.startsWith('@')) all.push(...split(prelude))
		}
		expect(all.length).toBeGreaterThan(20)
		for (const s of all) expect(s, s).toMatch(/^:root\[data-parasol-tact[^\]]*\]/)
	})
})
