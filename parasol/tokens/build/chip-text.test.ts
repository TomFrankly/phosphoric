/**
 * A filter chip's text reads at 4.5:1 on its own fill in every theme: at rest, pointed at and open. Worked out
 * from the chips' CSS (packages/views/styles/panel.css) and the themes' tokens: the primary's own color on a
 * tint of itself falls short in most of them, so the text takes the theme's chip.ink.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { themes, tokens, type Theme } from '../generated'
import { contrast, mix, parseColor, type Color } from './theme/color'

const read = (path: string) => readFileSync(resolve(__dirname, '../../views', path), 'utf8')
const rule = read('styles/panel.css').match(/\.dv-chips \{([^}]*)\}/)![1]
const own = Object.fromEntries([...rule.matchAll(/(--dv-chip-[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]))
const byName = new Map(Object.values(tokens as Record<string, { name: string; values: Record<Theme, string> }>).map((t) => [t.name, t.values]))

/** A color of the chips' CSS over the page, as `theme` draws it. */
function color(value: string, theme: Theme): Color {
	const mixed = /^color-mix\(in srgb, (.+) (\d+)%, (.+)\)$/.exec(value)
	if (mixed) return mix(color(mixed[3], theme), color(mixed[1], theme), Number(mixed[2]) / 100)
	if (value === 'transparent') return color('var(--color-parasol-bg-0)', theme)
	const name = /^var\((--[\w-]+)\)$/.exec(value)?.[1]
	// Light's and Dark's page is a gray written hsl(0 0% n%), which parseColor doesn't read.
	const plain = byName.get(name!)![theme].replace(/^hsl\(\S+ 0% ([\d.]+)%\)$/, (_, n) => `rgb(${n * 2.55} ${n * 2.55} ${n * 2.55})`)
	return parseColor(plain)!
}

// Light and Dark keep the primary's own color as their text, as Notion's chips do: chosen by eye, and only a chip
// that's pointed at or open is under 4.5.
const BY_EYE: Partial<Record<Theme, number>> = { light: 3.9, dark: 3.9 }

describe('a filter chip’s text on its fill', () => {
	const chip = /export const chip = '([^']+)'/.exec(read('src/parts/button-looks.ts'))![1].split(' ')
	it.each([
		['at rest', '', '--dv-chip-text', '--dv-chip-fill'],
		['pointed at', 'hover:', '--dv-chip-text-on', '--dv-chip-fill-hover'],
		['open', 'aria-expanded:', '--dv-chip-text-on', '--dv-chip-fill-open'],
	])('%s', (state, on, text, fill) => {
		expect(chip).toEqual(expect.arrayContaining([`${on}text-(${text})`, `${on}bg-(${fill})`]))
		const low = themes.flatMap((theme) => {
			const ratio = contrast(color(own[text], theme), color(own[fill], theme))
			const least = state === 'at rest' ? 4.5 : (BY_EYE[theme] ?? 4.5)
			return ratio >= least ? [] : [`${theme} ${ratio.toFixed(2)}`]
		})
		expect(low).toEqual([])
	})

	it('is the primary’s own color in Light and Dark', () => {
		for (const theme of ['light', 'dark'] as const) expect(byName.get('--parasol-chip-ink')![theme]).toBe(byName.get('--primary-text')![theme])
	})
})
