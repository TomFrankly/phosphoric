/**
 * A content table's edge and column rules (--parasol-editor-table-edge) are the same line as its
 * rows (--border, border.1) in every theme. Dark themes once drew the edge with tone.edge
 * (border.2), a step quieter, so the box was fainter than the lines inside it.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

const read = (name: string) => readFileSync(resolve(__dirname, '../generated', name), 'utf8')
const css = read('tokens.css')

it('every theme draws a content table edge with its rows’ line', () => {
	const values = [...css.matchAll(/--parasol-editor-table-edge:\s*([^;]+);/g)].map((m) => m[1].trim())
	expect(values.length).toBeGreaterThan(30)
	expect(new Set(values)).toEqual(new Set(['var(--color-parasol-border-1)']))
	expect(read('aliases.css')).toMatch(/--border:\s*var\(--color-parasol-border-1\)/)
})
