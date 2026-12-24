// @vitest-environment node
/**
 * Design rule 71: in a dark theme a code block sits one step above the page (surface.raised-1),
 * never below it; a near-black page (OKLCH L < NEAR_BLACK_L) keeps the page colour and shows the
 * block by its edge. Light themes keep their bg-1 code well.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { themeInfo, themes } from '../../generated/themes'
import { contrast, format, over, toOklch, type Color } from './color'
import { resolvedColors, tokensOf } from './derive'
import { NEAR_BLACK_L, RAISED_1_DL } from './rules'

const root = resolve(__dirname, '../../tokens')
const json = (p: string) => JSON.parse(readFileSync(resolve(root, p), 'utf8'))
const primitives = new Map([...tokensOf(json('primitive/color.json'))].map(([p, n]) => [p, n.$value]))

function theme(id: string) {
	const colors = resolvedColors(json(`semantic/color.${id}.json`), [], primitives)
	const get = (p: string): Color => {
		const c = colors.get(p)
		if (!c || typeof c === 'string') throw new Error(`${id} ${p}: no colour (${c})`)
		return c
	}
	const seed = existsSync(resolve(root, `themes/${id}.json`)) ? json(`themes/${id}.json`) : undefined
	return { get, raw: (p: string) => colors.get(p), overridden: (p: string) => Boolean(seed?.overrides?.[p]) }
}

const dark = themes.filter((t) => themeInfo[t].scheme === 'dark')
const light = themes.filter((t) => themeInfo[t].scheme === 'light')

describe('code blocks in dark themes', () => {
	it.each(dark)('%s: the code fill is never darker than the page', (id) => {
		const t = theme(id)
		const page = toOklch(t.get('surface.bg-0')).l
		expect(toOklch(t.get('code.bg')).l).toBeGreaterThanOrEqual(page - 0.002)
		expect(toOklch(t.get('code.well')).l).toBeGreaterThanOrEqual(page - 0.002)
	})

	it.each(dark)('%s: one step above the page, or the page and an edge when near-black', (id) => {
		const t = theme(id)
		if (t.overridden('code.bg')) return // the seed chose its own fill (and says why)
		const page = t.get('surface.bg-0')
		const code = t.get('code.bg')
		if (toOklch(page).l < NEAR_BLACK_L) {
			expect(format(code)).toBe(format(page))
			// The edge carries the block: it must be visible on the page (3:1 isn't asked of a
			// hairline, but it must clearly differ).
			const edge = t.get('code.edge')
			expect(contrast(edge.a < 1 ? over(edge, page) : edge, page)).toBeGreaterThan(1.2)
			expect(format(t.get('code.well-edge'))).toBe(format(edge))
			expect(format(t.get('code.inline-edge'))).toBe(format(edge))
		} else {
			expect(format(code)).toBe(format(t.get('surface.raised-1')))
			expect(toOklch(code).l - toOklch(page).l).toBeCloseTo(RAISED_1_DL, 2)
			expect(t.raw('code.inline-edge')).toBe('transparent')
		}
		expect(format(t.get('code.well'))).toBe(format(code))
	})

	// The Reader block's border is code.edge, the chat block's hairline: Dark's tone.edge (#252424)
	// all but vanished on its #262626 fill (Oct 2026).
	it.each(dark)('%s: the Reader code block border shows on its fill', (id) => {
		const t = theme(id)
		const fill = t.get('code.well')
		const edge = t.get('code.well-edge')
		expect(format(edge)).toBe(format(t.get('code.edge')))
		expect(contrast(edge.a < 1 ? over(edge, fill) : edge, fill)).toBeGreaterThan(1.3)
	})

	it.each(dark)('%s: code text keeps 4.5:1 on the fill', (id) => {
		const t = theme(id)
		const bg = t.get('code.bg')
		for (const p of ['code.fg', 'code.syntax-keyword', 'code.syntax-string', 'code.syntax-number', 'code.syntax-comment', 'code.syntax-title', 'code.syntax-attr'])
			expect(contrast(t.get(p), bg), p).toBeGreaterThanOrEqual(4.5)
	})
})

describe('code wells in light themes', () => {
	it.each(light)('%s: Reader and chat code keep the bg-1 well, with no ring on inline code', (id) => {
		const t = theme(id)
		expect(format(t.get('code.well'))).toBe(format(t.get('surface.bg-1')))
		expect(t.raw('code.inline-edge')).toBe('transparent')
	})
})
