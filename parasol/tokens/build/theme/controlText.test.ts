// @vitest-environment node
/**
 * Text on a control fill (rules.ts onFill, roomForText). The text ladder is solved on the page
 * surfaces, but a secondary select's placeholder and value sit on tone.button and a segmented
 * switcher's unpicked labels on control.track, which in a dark theme are lighter than every
 * surface (Nord Dark's placeholder was 2.97:1 on its select, 2026-10-26, J9). So:
 *   - control.placeholder, control.value and control.track-foreground keep their floor on the
 *     fill they sit on, and stay the ladder rung wherever that rung already does;
 *   - the value stays a ladder step (CONTROL_STEP) over the placeholder on the select's fill;
 *   - tone.button is the secondary button's fill unless that leaves body text no room for that
 *     step, which is only so in Nord Dark.
 * And the switcher's other two labels (J10): the chosen one, control.raised-foreground on
 * control.raised (Nord Dark's strong text was 4.31:1 on its pill, Everforest Dark's 4.02:1), and an
 * unpicked one under the pointer, control.track-hover-foreground on control.track-hover (4.24:1 in
 * Everforest Light, 4.32:1 in Everforest Dark). Same floor; the pill itself moves toward the page only where no lightness of
 * the strong text reaches it (Nord Dark, roomForLabel).
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { themes } from '../../generated/themes'
import { contrast, format, mix, toOklch, type Color } from './color'
import { resolvedColors, tokensOf } from './derive'
import { glowHalo } from './index'
import { CONTROL_STEP } from './rules'

const root = resolve(__dirname, '../../tokens')
const json = (p: string) => JSON.parse(readFileSync(resolve(root, p), 'utf8'))
const primitives = new Map([...tokensOf(json('primitive/color.json'))].map(([p, n]) => [p, n.$value]))
const generated = (id: string) => existsSync(resolve(root, `themes/${id}.json`))

function theme(id: string) {
	const doc = json(`semantic/color.${id}.json`)
	const colors = resolvedColors(doc, [], primitives)
	const nodes = tokensOf(doc)
	const get = (p: string): Color => {
		const c = colors.get(p)
		if (!c || typeof c === 'string') throw new Error(`${id} ${p}: no colour (${c})`)
		return c
	}
	const floor = (p: string): number => (nodes.get(p)?.$extensions?.['com.parasolui'] as { contrast?: { min: number } })?.contrast?.min ?? NaN
	// The generator solves a theme that offers glow under the glow's halo (derive.ts minContrast),
	// so "the rung already keeps its floor" is judged the same way.
	const offers = (json('resolver.json').modifiers.theme.$extensions['com.parasolui'].themes[id]?.effects?.offers ?? []) as string[]
	const halo = glowHalo(offers, offers.includes('glow') ? json('effects.json') : undefined)
	const seen = (text: Color, bg: Color) => {
		if (!halo) return contrast(text, bg)
		const a = halo.alpha * Math.min(1, Math.max(0, (toOklch(text).l - halo.from) / (halo.to - halo.from)))
		return contrast(text, mix(bg, text, a))
	}
	return { get, floor, seen }
}

/** Themes whose select fill moved toward the page so body text has room on it (Everforest Light's control text sits a tier apart, design rule 118; Everforest Dark's quieter secondary button, rule 117). */
const ROOM_MOVED = ['everforestDark', 'everforestLight']
/** Themes whose chosen pill had to move toward the page (white is 4.31:1 on Nord Dark's #727a8c). */
const PILL_MOVED = ['nordDark']
/** The switcher's labels on its fills: [label, fill, the ladder rung it starts from]. */
const SWITCHER: [string, string, string][] = [
	['control.track-foreground', 'control.track', 'text.muted-foreground'],
	['control.raised-foreground', 'control.raised', 'text.foreground-strong'],
	['control.track-hover-foreground', 'control.track-hover', 'text.foreground'],
]

describe('text on control fills', () => {
	it.each(themes)('%s: placeholder, value and segment labels keep their floor on their fill', (id) => {
		const { get, floor } = theme(id)
		const button = get('tone.button')
		expect(contrast(get('control.placeholder'), button)).toBeGreaterThanOrEqual(floor('control.placeholder'))
		expect(contrast(get('control.value'), button)).toBeGreaterThanOrEqual(floor('control.value'))
		expect(contrast(get('control.track-foreground'), get('control.track'))).toBeGreaterThanOrEqual(floor('control.track-foreground'))
		for (const p of ['control.placeholder', 'control.value', 'control.track-foreground'])
			expect(contrast(get(p), get('surface.bg-0'))).toBeGreaterThanOrEqual(floor(p))
	})

	it.each(themes)('%s: the value stays a ladder step over the placeholder on the select', (id) => {
		const { get } = theme(id)
		const button = get('tone.button')
		const step = contrast(get('control.value'), button) / contrast(get('control.placeholder'), button)
		expect(step).toBeGreaterThanOrEqual(CONTROL_STEP - 0.01)
	})

	it.each(themes)('%s: each is the ladder rung wherever that rung already keeps its floor', (id) => {
		const { get, floor, seen } = theme(id)
		const keeps = (rung: string, on: string, p: string) => seen(get(rung), get(on)) >= floor(p) + 0.05
		if (keeps('text.subtle-foreground', 'tone.button', 'control.placeholder'))
			expect(format(get('control.placeholder'))).toBe(format(get('text.subtle-foreground')))
		if (keeps('text.muted-foreground', 'control.track', 'control.track-foreground'))
			expect(format(get('control.track-foreground'))).toBe(format(get('text.muted-foreground')))
	})

	it.each(themes)('%s: the switcher\'s labels keep their floor on the pill, the track and its hover', (id) => {
		const { get, floor } = theme(id)
		for (const [label, fill] of SWITCHER) {
			expect(floor(label)).toBeGreaterThanOrEqual(4.5)
			expect(contrast(get(label), get(fill))).toBeGreaterThanOrEqual(floor(label))
			expect(contrast(get(label), get('surface.bg-0'))).toBeGreaterThanOrEqual(floor(label))
		}
	})

	it.each(themes)('%s: each switcher label is its ladder rung wherever that rung already keeps its floor', (id) => {
		const { get, floor, seen } = theme(id)
		for (const [label, fill, rung] of SWITCHER)
			if (seen(get(rung), get(fill)) >= floor(label) + 0.05) expect(format(get(label))).toBe(format(get(rung)))
	})

	it.each(themes.filter(generated))('%s: the chosen pill keeps its fill unless no strong text can reach its floor on it', (id) => {
		const { get } = theme(id)
		const white = { r: 1, g: 1, b: 1, a: 1 }
		if (!PILL_MOVED.includes(id)) return
		// Moved only as far as it had to: white text sits just over the floor on it.
		expect(contrast(white, get('control.raised'))).toBeGreaterThanOrEqual(4.55)
		expect(contrast(white, get('control.raised'))).toBeLessThan(4.8)
	})

	it.each(themes)('%s: the hover fill is the hover wash painted solid over the track', (id) => {
		// Radio paints control.track-hover in place of the kit's --parasol-tint-hover wash, so the slot is
		// that wash (its share of the body text) over the track, or High Contrast's solid hover wash.
		const { get } = theme(id)
		const share = Number(/([\d.]+)%/.exec(json(`semantic/color.${id}.json`).surface['tint-hover'].$value)?.[1]) / 100
		const want = id.startsWith('highContrast') ? get('surface.tint-hover') : mix(get('control.track'), get('text.foreground'), share)
		const got = get('control.track-hover')
		for (const k of ['r', 'g', 'b'] as const) expect(Math.abs(got[k] - want[k]) * 255).toBeLessThanOrEqual(1)
	})

	it.each(themes.filter(generated))('%s: the select fill is the secondary button, unless body text has no room on it', (id) => {
		const { get } = theme(id)
		if (!ROOM_MOVED.includes(id)) return expect(format(get('tone.button'))).toBe(format(get('button.secondary')))
		expect(contrast(get('text.foreground'), get('tone.button'))).toBeGreaterThan(contrast(get('text.foreground'), get('button.secondary')))
		expect(contrast(get('text.foreground'), get('tone.button'))).toBeGreaterThanOrEqual(4.55 * CONTROL_STEP)
	})
})
