// A pill adds back the width its round ends take, (1 − π/4) × r, to the padding on both
// sides. Buttons are rounded rectangles (decided 2026-12-14), so a button only reads its
// pill edge in a capsule theme (shape.css), which sets --parasol-pill-r for it.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buttonVariants } from './button.variants'

const kit = readFileSync(resolve(__dirname, '../../../styles/kit.css'), 'utf8')
const EDGE = 'var(--parasol-pill-edge,0px)'
const TEXT_SIZES = ['xs', 'sm', 'default', 'lg'] as const

describe('Pill padding', () => {
	it('computes the edge from the corner and half the height', () => {
		expect(kit).toContain('--parasol-pill-edge: calc((1 - pi / 4) * min(var(--parasol-pill-r), var(--parasol-pill-half)));')
		// Not inherited, so a pill never widens a part inside it.
		expect(kit).toMatch(/@property --parasol-pill-r \{[^}]*inherits: false/)
		expect(kit).toMatch(/@property --parasol-pill-half \{[^}]*inherits: false/)
	})

	it('adds the edge to both sides of every text size, with or without an icon', () => {
		for (const size of TEXT_SIZES) {
			const classes = buttonVariants({ size, variant: 'default' })!
			expect(classes, size).toMatch(new RegExp(`(^| )px-\\[calc\\(--spacing\\([\\d.]+\\)\\+var\\(--parasol-pill-edge,0px\\)\\)\\]`))
			expect(classes, size).toContain(`has-data-[icon=inline-start]:pl-[calc(`)
			expect(classes, size).toContain(`has-data-[icon=inline-end]:pr-[calc(`)
			expect(classes.match(new RegExp(EDGE.replace(/[()]/g, '\\$&'), 'g'))?.length, size).toBe(3)
			expect(classes, size).toMatch(/\[--parasol-pill-half:--spacing\([\d.]+\)\]/)
		}
	})

	it('leaves the pill edge to capsule themes', () => {
		const shape = readFileSync(resolve(__dirname, '../../../styles/shape.css'), 'utf8')
		expect(shape).toMatch(/@container style\(--parasol-shape-pill: 1\)[\s\S]*--parasol-pill-r: var\(--parasol-radius-full\)/)
	})
})

// Buttons are rounded rectangles at every variant and size: pills are for chips, badges, tags and
// floating notices, never a Button (design-tokens.md, Radius).
describe('Button corners', () => {
	const VARIANTS = ['default', 'secondary', 'destructive', 'outline', 'ghost', 'link'] as const
	const SIZES = ['default', 'xs', 'sm', 'lg', 'icon', 'icon-xs', 'icon-sm', 'icon-bar', 'icon-lg'] as const
	it('never rounds a button into a pill or a circle', () => {
		for (const variant of VARIANTS)
			for (const size of SIZES) {
				const classes = buttonVariants({ variant, size })!
				expect(classes, `${variant} ${size}`).not.toMatch(/rounded-(full|4xl|3xl|\(--parasol-action-radius\))|9999px|--parasol-pill-r:/)
				expect(classes, `${variant} ${size}`).toMatch(/(^| )rounded-(lg|\[min\(var\(--radius-md\),1[02]px\)\])( |$)/)
			}
	})
})
