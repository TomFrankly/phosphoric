import { expect, test } from 'vitest'
import { Rows } from './rows'

test('a mouse wheel’s notch is three rows', () => {
	expect(new Rows().turn(100, 29, 0)).toBe(3)
	expect(new Rows().turn(-100, 29, 0)).toBe(-3)
})

test('a trackpad’s small steps add up to rows, with none lost', () => {
	const rows = new Rows()
	let moved = 0
	for (let i = 0; i < 100; i++) moved += rows.turn(7, 29, i * 8)
	expect(moved).toBe(Math.trunc(700 / 29))
})

test('turning back starts afresh, and so does a pause', () => {
	const rows = new Rows()
	rows.turn(28, 29, 0)
	expect(rows.turn(-28, 29, 10)).toBe(0)
	expect(rows.turn(-1, 29, 20)).toBe(-1)
	rows.turn(28, 29, 30)
	expect(rows.turn(28, 29, 1000)).toBe(0)
})
