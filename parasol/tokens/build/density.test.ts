// @vitest-environment node
/**
 * t071 density: the popup stays compact (the base tokens), and `.parasol-desktop` /
 * `[data-parasol-density='desktop']` switches a subtree to the desktop spacing. Since 2026-12-13 the
 * two share one control-height scale and one type ramp; only spacing and dialog widths differ.
 */
import { describe, expect, it } from 'vitest'
import { scopes, tokenList, tokens } from '../generated/tokens'

const px = (v: string) => parseFloat(v) * (v.endsWith('rem') ? 16 : 1)
const compact = (path: keyof typeof tokens) => px(tokens[path].values.light)
const desktop = (path: keyof typeof tokens) => px((tokens[path] as { scoped?: { density?: { desktop?: string } } }).scoped?.density?.desktop ?? tokens[path].values.light)

describe('density', () => {
	it('is a scope modifier: compact by default, desktop on a class or attribute', () => {
		expect(scopes.density.default).toBe('compact')
		expect(scopes.density.contexts.desktop.selectors).toEqual(['.parasol-desktop', "[data-parasol-density='desktop']"])
	})

	it('changes only the density-aware sizes', () => {
		const scoped = tokenList.filter((t) => t.scoped).map((t) => t.path)
		// The kit Dialog's widths follow size.dialog (component/modal.json).
		// font.floor.min follows the caption, which Large raises to 13 (flourish 88), and Tailwind's
		// text-xs / sm / base follow the steps they name.
		expect(scoped.filter((p) => !p.startsWith('size.') && !p.startsWith('font.role.') && !p.startsWith('font.leading.') && p !== 'font.floor.min')).toEqual(['font.text.xs', 'font.text.sm', 'font.text.base', 'modal.width-sm', 'modal.width-md', 'modal.width-lg', 'modal.height-lg'])
	})

	it('gives dialogs a window\'s widths on the desktop, and leaves the popup\'s alone', () => {
		expect(compact('modal.width-sm')).toBe(320)
		expect(compact('modal.width-md')).toBe(384)
		expect(['sm', 'md', 'lg', 'lg-height'].map((k) => desktop(`size.dialog.${k}` as keyof typeof tokens))).toEqual([400, 512, 896, 704])
	})

	it('shares the control heights and the type ramp between compact and desktop', () => {
		const controls = ['xs', 'sm', 'md', 'lg'] as const
		for (const k of controls) expect(compact(`size.control.${k}`)).toBe(compact(`button.height.${k}`))
		// 20 / 28 / 32 / 36 at both: the sm control is the 28px icon button (size.icon-button.md), so a
		// button and the icon buttons beside it share a height (until 2026-12-13 compact was 20 / 24 / 36 / 40).
		expect(controls.map((k) => compact(`size.control.${k}`))).toEqual([20, 28, 32, 36])
		expect(controls.map((k) => desktop(`size.control.${k}`))).toEqual(controls.map((k) => compact(`size.control.${k}`)))
		expect(compact('size.control.sm')).toBe(compact('size.icon-button.md'))
		// Design rule 62: 12 / 13 / 14 / 16 / 20. Caption is the floor (rule 92, 2026-11-20).
		const roles = ['caption', 'label', 'body', 'title', 'heading']
		expect(roles.map((k) => compact(`font.role.${k}` as keyof typeof tokens))).toEqual([12, 13, 14, 16, 20])
		expect(roles.map((k) => desktop(`font.role.${k}` as keyof typeof tokens))).toEqual(roles.map((k) => compact(`font.role.${k}` as keyof typeof tokens)))
		// Every step has a whole-pixel line height.
		expect(roles.map((k) => compact(`font.leading.${k}` as keyof typeof tokens))).toEqual([16, 18, 20, 22, 28])
		// The floor is the smallest step, at both densities.
		expect(compact('font.floor.min' as keyof typeof tokens)).toBe(12)
		expect(desktop('font.floor.min' as keyof typeof tokens)).toBe(12)
	})

	// Beside Notion the popup's sizes read small and cramped on a desktop, so the desktop
	// reads a step over the popup: Notion's 14px rows, properties and sidebar, and 32px rows.
	it('is a step up on the desktop: 32px controls and rows, a 14px body, roomier page edges', () => {
		expect(['xs', 'sm', 'md', 'lg'].map((k) => desktop(`size.control.${k}` as keyof typeof tokens))).toEqual([20, 28, 32, 36])
		expect(desktop('size.row')).toBe(32)
		expect(['caption', 'label', 'body', 'title', 'heading'].map((k) => desktop(`font.role.${k}` as keyof typeof tokens))).toEqual([12, 13, 14, 16, 20])
		// Each step's line is a whole pixel, about 1.4 of its size.
		expect(['caption', 'label', 'body', 'title', 'heading'].map((k) => desktop(`font.leading.${k}` as keyof typeof tokens))).toEqual([16, 18, 20, 22, 28])
		// The floor stays 12 (rule 92).
		expect(desktop('font.role.caption')).toBe(compact('font.floor.min' as keyof typeof tokens))
		expect(desktop('size.gutter')).toBeGreaterThan(compact('size.gutter'))
		// Every step keeps its order, so a layout built on the roles reads the same at either density.
		const ramp = ['caption', 'label', 'body', 'title', 'heading'].map((k) => desktop(`font.role.${k}` as keyof typeof tokens))
		expect([...ramp].sort((a, b) => a - b)).toEqual(ramp)
	})

	it('orders the spacing roles from the inside out at each density: gap < inset <= section <= page', () => {
		for (const get of [compact, desktop]) {
			const [gap, inset, section, page] = ['gap', 'inset', 'section-gap', 'page-pad'].map((k) => get(`size.${k}` as keyof typeof tokens))
			expect(gap).toBeLessThan(inset)
			expect(inset).toBeLessThanOrEqual(section)
			expect(section).toBeLessThanOrEqual(page)
			expect(get('size.gutter')).toBeLessThanOrEqual(page)
		}
	})
})

// Flourish 88: a Large step over the desktop, on [data-parasol-density='large'] only; the default stays compact.
describe('Large density', () => {
	const large = (path: keyof typeof tokens) => px((tokens[path] as { scoped?: { density?: { large?: string } } }).scoped?.density?.large ?? tokens[path].values.light)
	const roles = ['caption', 'label', 'body', 'title', 'heading']

	it('is its own context on an attribute, and the default is still compact', () => {
		expect(scopes.density.default).toBe('compact')
		// The second reaches inside a DesktopShell, whose root sets the desktop density itself.
		expect(scopes.density.contexts.large.selectors).toEqual(["[data-parasol-density='large']", "[data-parasol-density='large'] .parasol-desktop"])
	})

	it('is a step over the desktop: 24 / 32 / 36 / 40 controls, 36px rows, a 16px body', () => {
		expect(['xs', 'sm', 'md', 'lg'].map((k) => large(`size.control.${k}` as keyof typeof tokens))).toEqual([24, 32, 36, 40])
		expect(large('size.row')).toBe(36)
		expect(roles.map((k) => large(`font.role.${k}` as keyof typeof tokens))).toEqual([13, 14, 16, 18, 20])
		for (const k of roles) expect(large(`font.role.${k}` as keyof typeof tokens)).toBeGreaterThanOrEqual(desktop(`font.role.${k}` as keyof typeof tokens))
	})

	it('gives every step a line at least 1.25 of its size, and keeps the desktop dialogs', () => {
		for (const k of roles) expect(large(`font.leading.${k}` as keyof typeof tokens) / large(`font.role.${k}` as keyof typeof tokens)).toBeGreaterThanOrEqual(1.25)
		for (const k of ['sm', 'md', 'lg', 'lg-height']) expect(large(`size.dialog.${k}` as keyof typeof tokens)).toBe(desktop(`size.dialog.${k}` as keyof typeof tokens))
	})

	it('keeps the spacing roles in order', () => {
		const [gap, inset, section, page] = ['gap', 'inset', 'section-gap', 'page-pad'].map((k) => large(`size.${k}` as keyof typeof tokens))
		expect(gap).toBeLessThan(inset)
		expect(inset).toBeLessThanOrEqual(section)
		expect(section).toBeLessThanOrEqual(page)
	})
})

// Design rule 62: five steps, five sizes. Two steps of one size (the popup's caption and label were
// both 12 until 2026-12-13) leave the ramp a step short, and Tailwind's text-xs / sm / base / xl are
// the steps under other names, so markup copied from elsewhere lands on the scale at every density.
describe('type ramp at every density', () => {
	const at = {
		compact: (path: keyof typeof tokens) => px(tokens[path].values.light),
		desktop: (path: keyof typeof tokens) => px((tokens[path] as { scoped?: { density?: { desktop?: string } } }).scoped?.density?.desktop ?? tokens[path].values.light),
		large: (path: keyof typeof tokens) => px((tokens[path] as { scoped?: { density?: { large?: string } } }).scoped?.density?.large ?? tokens[path].values.light),
	}
	const roles = ['caption', 'label', 'body', 'title', 'heading'] as const
	const tailwind = { xs: 'caption', sm: 'body', base: 'title', xl: 'heading' } as const

	for (const [name, get] of Object.entries(at)) {
		it(`gives each step its own size, smallest to largest (${name})`, () => {
			const sizes = roles.map((k) => get(`font.role.${k}` as keyof typeof tokens))
			for (let i = 1; i < sizes.length; i++) expect(sizes[i], roles[i]).toBeGreaterThan(sizes[i - 1])
		})

		it(`makes Tailwind's text sizes the steps (${name})`, () => {
			for (const [tw, role] of Object.entries(tailwind)) {
				const size = get(`font.text.${tw}` as keyof typeof tokens)
				expect(size, `text-${tw}`).toBeGreaterThanOrEqual(12)
				expect(size, `text-${tw}`).toBe(get(`font.role.${role}` as keyof typeof tokens))
			}
		})
	}
})
