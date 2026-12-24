/**
 * Focus rings are defined by the theme (design rules 8 and 24): every theme sets the control
 * ring (focus.ring, --parasol-focus-ring-color) and the text field's halo (focus.field-ring,
 * --parasol-focus-field-ring); the monochrome themes Yin and Yang set them without hue; and the
 * default theme keeps the look it had before the rings moved onto theme tokens.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { themes } from '../generated/themes'
import { tokens } from '../generated/tokens'
import { parseColor, toOklch } from './theme/color'

const root = join(__dirname, '..', 'tokens')
const json = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8'))
const RINGS = ['focus.ring', 'focus.field-ring'] as const

/** The colour inside a value: a hex or rgba(), or the colour a `color-mix(… <colour> N%, transparent)` washes. */
function colourOf(value: string) {
	const mixed = /color-mix\(in srgb,\s*(#[0-9a-f]{3,8}|rgba?\([^)]*\))\s+[\d.]+%,\s*transparent\)/i.exec(value)
	return parseColor(mixed ? mixed[1] : value)
}

describe('focus rings come from the theme', () => {
	it.each(themes)('%s sets both rings in its colour file', (theme) => {
		const file = json(`semantic/color.${theme}.json`)
		expect(file.focus?.ring?.$value, `semantic/color.${theme}.json focus.ring`).toBeTruthy()
		expect(file.focus?.['field-ring']?.$value, `semantic/color.${theme}.json focus.field-ring`).toBeTruthy()
		for (const path of RINGS) expect(tokens[path].values[theme as keyof (typeof tokens)[typeof path]['values']], `${path} in ${theme}`).toBeTruthy()
	})

	it('names the rings --parasol-focus-ring-color and --parasol-focus-field-ring, and keeps --input-ring as the older name', () => {
		expect(tokens['focus.ring'].name).toBe('--parasol-focus-ring-color')
		expect(tokens['focus.field-ring'].name).toBe('--parasol-focus-field-ring')
		expect(json('aliases.json')['--input-ring']).toBe('focus.field-ring')
	})

	it.each(['yin', 'yang'])('%s states monochrome rings in its seed, with no hue', (theme) => {
		const seed = json(`themes/${theme}.json`)
		for (const path of RINGS) {
			expect(seed.overrides?.[path], `themes/${theme}.json overrides.${path}`).toBeTruthy()
			const value = String(tokens[path].values[theme as 'yin'])
			const colour = colourOf(value)
			expect(colour, `${path} in ${theme}: ${value}`).not.toBeNull()
			expect(toOklch(colour!).c, `${path} in ${theme} (${value}) has chroma`).toBeLessThan(0.001)
		}
	})

	it('keeps the default theme as it was: the brand tone on controls, a neutral halo on fields', () => {
		const ring = tokens['focus.ring']
		const field = tokens['focus.field-ring']
		expect(ring.values.light).toBe(tokens['text.primary-text'].values.light)
		expect(ring.values.dark).toBe(tokens['text.primary-text'].values.dark)
		expect(ring.values.light).toBe('#2a5fc4')
		expect(field.values.light).toBe('color-mix(in srgb, var(--color-parasol-gray-950) 8%, transparent)')
		expect(field.values.dark).toBe('color-mix(in srgb, var(--color-parasol-gray-50) 14%, transparent)')
	})

	it('keeps the ring geometry kit-wide: width, offsets and the field halo width', () => {
		for (const [path, px] of [['focus-ring.width', '2px'], ['focus-ring.field-width', '3px']] as const) {
			expect(tokens[path].themed, path).toBe(false)
			expect(new Set(Object.values(tokens[path].values)), path).toEqual(new Set([px]))
		}
	})
})
