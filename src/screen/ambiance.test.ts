import { expect, test } from 'vitest'
import { hum, type Hum } from './ambiance'

test.each<Hum>(['lights', 'monitor'])('the %s hum loops without a click, at an even level', (kind) => {
	const wave = hum(kind)
	let step = 0
	let peak = 0
	for (let i = 1; i < wave.length; i++) {
		step = Math.max(step, Math.abs(wave[i] - wave[i - 1]))
		peak = Math.max(peak, Math.abs(wave[i]))
	}
	expect(Math.abs(wave[0] - wave.at(-1)!)).toBeLessThanOrEqual(step)
	expect(peak).toBeLessThan(0.9)
	const level = (from: number) => Math.sqrt(wave.slice(from, from + 44100).reduce((sum, v) => sum + v * v, 0) / 44100)
	expect(level(0) / level(5 * 44100)).toBeGreaterThan(0.85)
	expect(level(0) / level(5 * 44100)).toBeLessThan(1.18)
})
