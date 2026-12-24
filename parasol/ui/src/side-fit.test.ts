import { describe, expect, it } from 'vitest'
import { roomBeside } from './side-fit.svelte'

describe('roomBeside', () => {
	const window = { left: 0, right: 375 }
	it('has room on the right of a row at the window start', () => {
		expect(roomBeside({ left: 20, right: 120 }, 240, window)).toBe(true)
	})
	it('has room on the left of a row at the window end', () => {
		expect(roomBeside({ left: 300, right: 360 }, 240, window)).toBe(true)
	})
	it('has none on a phone when the row is in the middle: the popup goes below', () => {
		expect(roomBeside({ left: 40, right: 240 }, 320, window)).toBe(false)
	})
	it('keeps the collision margin', () => {
		expect(roomBeside({ left: 0, right: 135 }, 240, window)).toBe(false)
		expect(roomBeside({ left: 0, right: 127 }, 240, window)).toBe(true)
	})
})
