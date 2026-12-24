// @vitest-environment node
/**
 * The image annotator's stage (annotator.stage) sits behind the image, between its toolbar and
 * Backdrop pane and under the floating zoom bar, which are all the page. It is the hover fill,
 * except on a near-black page (OKLCH L < NEAR_BLACK_L), where that step barely reads: there it is
 * the page lifted by ANNOTATOR_STAGE_DL, so the bars stand apart (2026-10-25: Vesper, now Yin).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { themeInfo, themes } from '../../generated/themes'
import { contrast, format, toOklch, type Color } from './color'
import { resolvedColors, tokensOf } from './derive'
import { ANNOTATOR_STAGE_DL, NEAR_BLACK_L } from './rules'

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

const OVERRIDDEN = ['deepSeaDark', 'synthwave']
const nearBlack =(id: string) => themeInfo[id].scheme === 'dark' && toOklch(theme(id)('surface.bg-0')).l < NEAR_BLACK_L

describe('annotator stage', () => {
	it.each(themes.filter((t) => !nearBlack(t) && !OVERRIDDEN.includes(t)))('%s: the hover fill', (id) => {
		const get = theme(id)
		expect(format(get('annotator.stage'))).toBe(format(get('surface.hover')))
	})

	// Seeds whose own hover is barely off the page override the stage (2026-10-26).
	it.each(OVERRIDDEN)('%s (seed override): lighter than the page, near the other dark themes', (id) => {
		const get = theme(id)
		const page = get('surface.bg-0')
		const stage = get('annotator.stage')
		expect(toOklch(stage).l).toBeGreaterThan(toOklch(page).l)
		expect(contrast(stage, page)).toBeGreaterThan(1.13)
		expect(contrast(stage, page)).toBeLessThan(1.21)
	})

	it.each(themes.filter(nearBlack))('%s (near-black): a step up from the page, and clearly apart from it', (id) => {
		const get = theme(id)
		const page = get('surface.bg-0')
		const stage = get('annotator.stage')
		expect(toOklch(stage).l - toOklch(page).l).toBeCloseTo(ANNOTATOR_STAGE_DL, 2)
		expect(contrast(stage, page)).toBeGreaterThan(contrast(get('surface.hover'), page))
		expect(contrast(stage, page)).toBeGreaterThan(1.09)
	})

	it('covers the near-black themes', () => {
		expect(themes.filter(nearBlack).sort()).toEqual(['hacker', 'highContrastDark', 'terminalAmber', 'warmStudioDark', 'yin'])
	})
})
