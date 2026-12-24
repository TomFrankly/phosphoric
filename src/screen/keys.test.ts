import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { type Board, BOARDS, placeOf, takesOf } from './keys'

test.each(Object.keys(BOARDS) as Board[])('%s: every take is there, starts at once and never clips', (board) => {
	const wav = readFileSync(new URL(`../sounds/${board}.wav`, import.meta.url))
	const data = wav.indexOf('data') + 8
	const all = new Int16Array(wav.buffer.slice(wav.byteOffset + data, wav.byteOffset + wav.length - ((wav.length - data) % 2)))
	const { down, wide, up } = BOARDS[board]
	const slot = 0.125 * 44100
	expect(all.length / slot).toBeCloseTo(down + wide + up, 1)
	for (let i = 0; i < down + wide + up; i++) {
		const take = all.slice(Math.round(i * slot), Math.round((i + 1) * slot) - 2)
		const peak = take.reduce((most, v) => Math.max(most, Math.abs(v)), 0)
		expect(peak).toBeGreaterThan(5000)
		expect(peak).toBeLessThan(32700)
		expect(take.findIndex((v) => Math.abs(v) > peak * 0.18)).toBeLessThan(44100 * 0.004)
		expect(Math.abs(take.at(-1)!)).toBeLessThan(peak * 0.02)
	}
})

test('a board with no long keys of its own uses its others', () => {
	expect(takesOf('brown', 'wide')).toEqual(takesOf('brown', 'down'))
	expect(takesOf('blue', 'wide')).toEqual({ from: 6, count: 3 })
})

test('keys sound from where they are', () => {
	expect(placeOf('KeyA')).toBeLessThan(placeOf('KeyG'))
	expect(placeOf('KeyG')).toBeLessThan(placeOf('KeyL'))
	expect(placeOf('Space')).toBe(0)
})
