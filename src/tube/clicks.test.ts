import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { TAKES } from './clicks'

const file = readFileSync(new URL('../sounds/case.wav', import.meta.url))
const rate = file.readUInt32LE(24)
const at = file.indexOf('data') + 8
const loudest = (from: number, to: number) => {
	let most = 0
	for (let i = Math.round(from * rate); i < to * rate && at + i * 2 + 1 < file.length; i++) most = Math.max(most, Math.abs(file.readInt16LE(at + i * 2)))
	return most / 32768
}

it('has a sound in each take, starting and ending in silence', () => {
	for (const [name, takes] of Object.entries(TAKES))
		for (const [from, long] of takes) {
			expect(loudest(from, from + long), name).toBeGreaterThan(0.2)
			expect(loudest(from, from + 0.0002), `${name} starts`).toBeLessThan(0.06)
			expect(loudest(from + long - 0.0005, from + long + 0.01), `${name} ends`).toBeLessThan(0.01)
			expect(at + (from + long) * rate * 2, name).toBeLessThanOrEqual(file.length)
		}
})
