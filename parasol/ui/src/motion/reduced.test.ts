// The kit's one motion switch (reduced.ts): setMotion puts data-parasol-motion on the root, and every
// script helper reads it beside the OS setting.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { motionEnabled } from './flip'
import { appMotionReduced, motionReduced, setMotion } from './reduced'
import { riseDuration } from './rise'
import { travelDuration } from './travel'

afterEach(() => {
	setMotion('full')
	vi.restoreAllMocks()
})

describe('setMotion', () => {
	it('sets and clears data-parasol-motion on the root element', () => {
		setMotion('reduced')
		expect(document.documentElement.getAttribute('data-parasol-motion')).toBe('reduced')
		expect(appMotionReduced()).toBe(true)
		setMotion('full')
		expect(document.documentElement.hasAttribute('data-parasol-motion')).toBe(false)
		expect(appMotionReduced()).toBe(false)
	})

	it('motionReduced is true for the app switch or the OS setting', () => {
		expect(motionReduced()).toBe(false)
		setMotion('reduced')
		expect(motionReduced()).toBe(true)
		setMotion('full')
		vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: true }) as MediaQueryList)
		expect(motionReduced()).toBe(true)
	})

	it('stops the script helpers without passing anything to them', () => {
		expect(travelDuration(400)).toBeGreaterThan(0)
		expect(riseDuration()).toBeGreaterThan(0)
		setMotion('reduced')
		expect(travelDuration(400)).toBe(0)
		expect(riseDuration()).toBe(0)
		expect(motionEnabled()).toBe(false)
	})
})
