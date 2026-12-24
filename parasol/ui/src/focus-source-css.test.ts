// The ring follows the keyboard (rule 87): a press after typing flips <html data-focus-source>.
// A rule keyed on that attribute whose last part is a bare pseudo-class (`… :focus-visible`)
// makes the browser restyle every element on the page at that press (a benchmark page: 6,043 elements,
// 26 ms, on the press that closes a page). Each such rule names what it can match.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(__dirname, '..', 'styles', 'app.css'), 'utf8')

describe('data-focus-source rules', () => {
	it('never end in a bare pseudo-class', () => {
		const rules = [...css.matchAll(/([^{}]*data-focus-source[^{}]*)\{/g)].map((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim())
		expect(rules.length).toBeGreaterThan(0)
		for (const rule of rules) for (const sel of rule.split(/,(?![^(]*\))/)) expect(sel.trim()).not.toMatch(/\)\s+:[\w-]+\s*$/)
	})
})
