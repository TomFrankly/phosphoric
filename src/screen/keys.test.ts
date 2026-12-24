import { expect, test } from 'vitest'
import { type Kind, placeOf, strike } from './keys'

const RATE = 48000
const loudest = (wave: Float32Array, from = 0, to = wave.length) => wave.slice(from, to).reduce((most, v) => Math.max(most, Math.abs(v)), 0)

test.each<Kind>(['down', 'wide', 'up'])('a %s stroke is sharp, never clips and dies away', (kind) => {
	for (let seed = 0; seed < 5; seed++) {
		const wave = strike(kind, seed, RATE)
		expect(wave.every(Number.isFinite)).toBe(true)
		expect(loudest(wave)).toBeLessThanOrEqual(0.901)
		// All but silent after a tenth of a second, and wholly so at its end, so it stops with no click.
		expect(loudest(wave, RATE * 0.1)).toBeLessThan(loudest(wave) * 0.05)
		expect(wave.at(-1)).toBeCloseTo(0)
	}
})

test('coming up is quieter than going down', () => {
	expect(loudest(strike('up', 1, RATE))).toBeLessThan(loudest(strike('down', 1, RATE)) / 2)
})

test('keys sound from where they are', () => {
	expect(placeOf('KeyA')).toBeLessThan(placeOf('KeyG'))
	expect(placeOf('KeyG')).toBeLessThan(placeOf('KeyL'))
	expect(placeOf('Space')).toBe(0)
})
