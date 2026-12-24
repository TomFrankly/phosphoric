import { afterEach, describe, expect, it } from 'vitest'
import { flourishOn, setFlourishFlags, type FlourishFlagHandle } from './flag.svelte'

afterEach(() => setFlourishFlags({}))

describe('flourishOn', () => {
	it('is the registry default without an override', () => {
		expect(typeof __PARASOL_FLOURISH_DEFAULTS__).toBe('object')
		for (const id of Object.keys(__PARASOL_FLOURISH_DEFAULTS__)) expect(flourishOn(id)).toBe(__PARASOL_FLOURISH_DEFAULTS__[id])
		expect(flourishOn('not-a-piece')).toBe(false)
	})

	it('follows the dev override, and goes back to the default when it is cleared', () => {
		// sliding-tabs and copy-morph are on by default (2026-10-24, 2026-11-24).
		setFlourishFlags({ 'sliding-tabs': false, 'copy-morph': false })
		expect(flourishOn('sliding-tabs')).toBe(false)
		expect(flourishOn('copy-morph')).toBe(false)
		setFlourishFlags({})
		expect(flourishOn('sliding-tabs')).toBe(true)
		expect(flourishOn('copy-morph')).toBe(true)
	})

	it('keeps only true/false values', () => {
		setFlourishFlags({ a: true, b: 'yes' as unknown as boolean })
		expect(flourishOn('a')).toBe(true)
		expect(flourishOn('b')).toBe(false)
	})

	it('gives the Canvas stage a handle on the window', () => {
		const handle = (window as { __parasolFlourish?: FlourishFlagHandle }).__parasolFlourish
		handle?.set({ x: true })
		expect(flourishOn('x')).toBe(true)
	})
})

describe('setFlourishFlags and the CSS pieces', () => {
	it('lists the pieces set to false on <html>, so their stylesheets switch off, and clears it', () => {
		setFlourishFlags({ 'press-scale': false, 'edge-fade': false, 'copy-morph': true })
		expect(document.documentElement.getAttribute('data-parasol-flourish-off')).toBe('press-scale edge-fade')
		setFlourishFlags({})
		expect(document.documentElement.hasAttribute('data-parasol-flourish-off')).toBe(false)
	})
})
