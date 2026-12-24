import { expect, test } from 'vitest'
import { bulge, pictureSize } from './geometry'

test('the middle stays put and is drawn at 1:1', () => {
	expect(bulge({ x: 0, y: 0 }, 1)).toEqual({ x: 0, y: 0 })
	const glass = { w: 1000, h: 700 }
	const picture = pictureSize(glass, 1)
	const step = 0.001
	expect((bulge({ x: step, y: 0 }, 1).x * picture.w) / (step * glass.w)).toBeCloseTo(1, 2)
})

test('the sides touch the glass and the corners are pulled in', () => {
	expect(bulge({ x: 1, y: 0 }, 1).x).toBeCloseTo(1)
	expect(bulge({ x: 0, y: -1 }, 1).y).toBeCloseTo(-1)
	expect(bulge({ x: 1, y: 1 }, 1).x).toBeGreaterThan(1.05)
})

test('flat glass changes nothing', () => {
	const p = { x: 0.7, y: -0.4 }
	expect(bulge(p, 0)).toEqual(p)
})
