// @vitest-environment node
/**
 * A text field in a menu or popover shows its edge at rest, in every built-in theme (design rule 8).
 * Fields have no fill, so the edge alone draws them: a search field's `--border-subtle`
 * (`border.subtle`) and the kit Input's `--input` (`border.1`), each against the popover surface
 * it sits on (`menu.bg`, `--popover`).
 *
 * The floor, 1.12:1, comes from the themes whose fields read right today: the faintest of them,
 * Warm Studio Dark's search line, is 1.14:1 and Warm Studio Light's 1.16:1. Yin's was 1.04:1, a
 * field that read as loose text with an icon.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { themes } from '../../generated/themes'
import { contrast, over, type Color } from './color'
import { resolvedColors, tokensOf } from './derive'

/** The least a field's edge differs from the popover it sits on. */
const FIELD_EDGE_MIN = 1.12

const root = resolve(__dirname, '../../tokens')
const json = (p: string) => JSON.parse(readFileSync(resolve(root, p), 'utf8'))
const primitives = new Map([...tokensOf(json('primitive/color.json'))].map(([p, n]) => [p, n.$value]))

function theme(id: string) {
	const colors = resolvedColors(json(`semantic/color.${id}.json`), [], primitives)
	return (p: string): Color => {
		const c = colors.get(p)
		if (!c || typeof c === 'string') throw new Error(`${id} ${p}: no colour (${c})`)
		return c
	}
}

describe('a field on a popover', () => {
	for (const [what, edge] of [
		['a search field’s line (--border-subtle)', 'border.subtle'],
		['an input’s border (--input)', 'border.1'],
	] as const)
		it.each(themes)(`%s: ${what} shows on the popover surface`, (id) => {
			const get = theme(id)
			const surface = get('menu.bg')
			const line = get(edge)
			expect(contrast(line.a < 1 ? over(line, surface) : line, surface)).toBeGreaterThanOrEqual(FIELD_EDGE_MIN)
		})
})
