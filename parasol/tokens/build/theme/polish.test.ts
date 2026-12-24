/**
 * The polish checks (states, layers, tiers, status, lines) on a made-up dark theme: each passes as built,
 * and each catches the fault it exists for.
 */
import { describe, expect, it } from 'vitest'
import { checkTheme, type CheckId, type ThemeInput } from './checks'
import { parseColor, type Color } from './color'

const BASE: Record<string, string> = {
	'surface.bg-0': '#1f1f1f',
	'surface.hover': '#2e2e2e',
	'surface.tint-hover': 'rgba(230, 230, 230, 0.045)',
	'surface.tint-active': 'rgba(230, 230, 230, 0.08)',
	'fill.primary-solid': '#3a73e8',
	'menu.bg': '#2b2b2b',
	'text.foreground-strong': '#ffffff',
	'text.foreground': '#e6e6e6',
	'text.muted-foreground': '#b3b3b3',
	'text.subtle-foreground': '#8c8c8c',
	'text.disabled-foreground': '#6b6b6b',
	'text.destructive-text': '#f97d7d',
	'text.primary-text': '#7aa7ff',
	'text.warning-text': '#e0a35a',
	'text.success-text': '#6cc070',
	'text.info-text': '#82aee2',
	'control.placeholder': '#8c8c8c',
	'button.secondary': '#333333',
	'button.secondary-hover': '#3b3b3b',
	'button.secondary-pressed': '#424242',
	'dialog.scrim': 'rgba(0, 0, 0, 0.55)',
	'border.1': '#383838',
	'border.subtle': '#353535',
	'surface.selection': '#2f3d50',
}
const MIX: Record<string, string> = { 'state.opened-mix': '18%', 'state.selected-mix': '27%' }

const theme = (over: Record<string, string> = {}, floors: ThemeInput['floors'] = []): ThemeInput => {
	const all = { ...BASE, ...MIX, ...over }
	return {
		scheme: 'dark',
		level: 'standard',
		get: (p) => (all[p] ? (parseColor(all[p]) as Color) : undefined),
		floors,
		value: (p) => all[p],
	}
}
const failing = (t: ThemeInput, check: CheckId) => checkTheme(t).filter((f) => f.check === check && !f.pass)

describe('polish checks', () => {
	it('pass a theme in its bands', () => {
		for (const check of ['states', 'layers', 'tiers', 'status', 'lines'] as const) expect(failing(theme(), check)).toEqual([])
	})

	it('catch a pressed state no stronger than the hover', () => {
		const bad = failing(theme({ 'surface.tint-active': 'rgba(230, 230, 230, 0.05)' }), 'states')
		expect(bad.map((f) => f.token)).toContain('surface.tint-active')
	})

	it('catch a selected row that shouts', () => {
		expect(failing(theme({ 'state.selected-mix': '40%' }), 'states').map((f) => f.token)).toContain('state.selected-mix')
	})

	it('catch a hover fill the page hides', () => {
		expect(failing(theme({ 'surface.hover': '#212121' }), 'states').map((f) => f.token)).toContain('surface.hover')
	})

	it('catch a dark menu the color of the page', () => {
		expect(failing(theme({ 'menu.bg': '#1f1f1f' }), 'layers').map((f) => f.token)).toEqual(['menu.bg'])
	})

	it('catch two text tiers that paint the same gray', () => {
		expect(failing(theme({ 'text.muted-foreground': '#e0e0e0' }), 'tiers').map((f) => f.token)).toContain('text.foreground')
	})

	it('catch an info that matches the error', () => {
		const bad = failing(theme({ 'text.info-text': '#f88080' }), 'status')
		expect(bad.map((f) => `${f.token} ${f.on}`)).toContain('text.info-text text.destructive-text')
	})

	it('catch a dark secondary button that outshouts the light one', () => {
		expect(failing(theme({ 'button.secondary': '#525252', 'button.secondary-hover': '#5e5e5e', 'button.secondary-pressed': '#6a6a6a' }), 'states').map((f) => f.token)).toEqual(['button.secondary'])
	})

	it('catch a pressed button that steps back toward the page', () => {
		expect(failing(theme({ 'button.secondary-pressed': '#2a2a2a' }), 'states').map((f) => f.token)).toEqual(['button.secondary-pressed'])
	})

	it('catch a scrim that blacks out the page', () => {
		expect(failing(theme({ 'dialog.scrim': 'rgba(0, 0, 0, 0.85)' }), 'layers').map((f) => f.token)).toEqual(['dialog.scrim'])
	})

	it('catch a placeholder as bright as the muted text', () => {
		expect(failing(theme({ 'control.placeholder': '#b3b3b3' }), 'tiers').map((f) => f.token)).toEqual(['control.placeholder'])
	})

	it('catch colored text that reads as near-white', () => {
		expect(failing(theme({ 'text.success-text': '#d0eed2', 'text.primary-text': '#b4ccff' }), 'tiers').map((f) => f.token)).toEqual(['text.primary-text', 'text.success-text'])
	})

	it('leave a grey status to its icon', () => {
		expect(failing(theme({ 'text.info-text': '#bdbdbd' }), 'status')).toEqual([])
	})

	it('catch a pressed row darker than a dark page', () => {
		// High Contrast Dark's pressed fill was bg-2 (#030303 on #0a0a0a): a step away from the ink.
		const bad = failing(theme({ 'surface.tint-active': 'rgba(0, 0, 0, 0.5)' }), 'states')
		expect(bad.filter((f) => f.token === 'surface.tint-active').map((f) => f.detail).join(' ')).toContain('toward the light')
	})

	it('catch a data view line the page hides', () => {
		// Warm Studio Light's was 1.16:1.
		expect(failing(theme({ 'border.subtle': '#2a2a2a' }), 'lines').map((f) => `${f.token} ${f.on}`)).toEqual(['border.subtle surface.bg-0'])
	})

	it('catch a quiet line louder than the main one', () => {
		// Dark's border.1 (#333333, 1.31:1) sat under its border.subtle (#353535, 1.35:1).
		expect(failing(theme({ 'border.1': '#333333' }), 'lines').map((f) => `${f.token} ${f.on}`)).toEqual(['border.subtle border.1'])
	})

	it('catch a text selection that hides its links', () => {
		// Dark's #3a4a5e (1.83:1) left links at 3.79:1.
		const bad = failing(theme({ 'surface.selection': '#3a4a5e' }), 'on-fill').filter((f) => f.on === 'surface.selection')
		expect(bad.map((f) => f.token)).toEqual(['text.primary-text'])
	})

	it('catch a text selection the page hides', () => {
		expect(failing(theme({ 'surface.selection': '#222428' }), 'lines').map((f) => f.token)).toEqual(['surface.selection'])
	})

	it('catch a primary fill (a checked box, the on switch) under 3:1 on the page', () => {
		// Everforest Light's #8da101 was 2.69:1, Solarized Dark's #0072b5 2.91.
		const floor: [string, { min: number; on: string }][] = [['fill.primary-solid', { min: 3, on: 'surface.bg-0' }]]
		expect(failing(theme({}, floor), 'floors')).toEqual([])
		expect(failing(theme({ 'fill.primary-solid': '#1f4f9e' }, floor), 'floors').map((f) => f.token)).toEqual(['fill.primary-solid'])
	})
})
