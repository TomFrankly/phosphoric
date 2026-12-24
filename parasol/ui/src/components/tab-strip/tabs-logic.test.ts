import { describe, expect, it } from 'vitest'
import { afterClose, dropIndex, fitTabs, moveBounds, moveBy, reorder, stepTab } from './tabs-logic'

describe('fitTabs', () => {
	it('shows every tab when they fit', () => {
		expect(fitTabs([50, 50, 50], 0, 160, 40, 2)).toEqual([0, 1, 2])
	})
	it('folds the tabs past the room, leaving room for "N more"', () => {
		// 200 - 40 = 160 for tabs: 50 + 2 + 50 + 2 + 50 = 154 fits three, the fourth not.
		expect(fitTabs([50, 50, 50, 50, 50], 0, 200, 40, 2)).toEqual([0, 1, 2])
	})
	it('keeps the open tab in its own place when it is among the shown', () => {
		expect(fitTabs([50, 50, 50, 50, 50], 1, 200, 40, 2)).toEqual([0, 1, 2])
	})
	it('puts a folded open tab last (rule 105)', () => {
		expect(fitTabs([50, 50, 50, 50, 50], 4, 200, 40, 2)).toEqual([0, 1, 4])
	})
	it('always shows the open tab, even with no room', () => {
		expect(fitTabs([80, 80, 80], 2, 60, 40, 2)).toEqual([2])
	})
})

describe('stepTab', () => {
	const all = [true, true, true, true]
	it('steps and wraps', () => {
		expect(stepTab(all, 0, 'ArrowRight')).toBe(1)
		expect(stepTab(all, 3, 'ArrowRight')).toBe(0)
		expect(stepTab(all, 0, 'ArrowLeft')).toBe(3)
	})
	it('goes to the ends', () => {
		expect(stepTab(all, 2, 'Home')).toBe(0)
		expect(stepTab(all, 1, 'End')).toBe(3)
	})
	it('skips disabled tabs', () => {
		expect(stepTab([true, false, true], 0, 'ArrowRight')).toBe(2)
		expect(stepTab([false, true, true], 2, 'Home')).toBe(1)
	})
	it('ignores other keys', () => {
		expect(stepTab(all, 0, 'ArrowDown')).toBe(-1)
	})
})

describe('moving tabs', () => {
	const pinned = [true, true, false, false, false]
	it('keeps pinned tabs among the pinned and the rest after them', () => {
		expect(moveBounds(pinned, 0)).toEqual([0, 1])
		expect(moveBounds(pinned, 3)).toEqual([2, 4])
		expect(moveBy(pinned, 2, -1)).toBe(2)
		expect(moveBy(pinned, 1, 1)).toBe(1)
		expect(moveBy(pinned, 3, 1)).toBe(4)
	})
	it('reorders', () => {
		expect(reorder(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
		expect(reorder(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c'])
	})
	it('drops a dragged tab past the centers it crossed, inside its group', () => {
		const centres = [20, 60, 100, 140]
		expect(dropIndex(centres, 1, 45, [0, 3])).toBe(2)
		expect(dropIndex(centres, 1, 85, [0, 3])).toBe(3)
		expect(dropIndex(centres, 1, 85, [0, 2])).toBe(2)
		expect(dropIndex(centres, 2, -45, [0, 3])).toBe(1)
		expect(dropIndex(centres, 2, -10, [0, 3])).toBe(2)
		// Dragged as far as it goes (onto the last centre) still lands last.
		expect(dropIndex(centres, 0, 120, [0, 3])).toBe(3)
		expect(dropIndex(centres, 3, -120, [0, 3])).toBe(0)
	})
})

describe('afterClose', () => {
	const ids = ['a', 'b', 'c', 'd']
	it('keeps the open tab when it stays', () => {
		expect(afterClose(ids, ['b'], 'c')).toBe('c')
	})
	it('opens the right neighbor, else the left', () => {
		expect(afterClose(ids, ['b'], 'b')).toBe('c')
		expect(afterClose(ids, ['c', 'd'], 'd')).toBe('b')
		expect(afterClose(ids, ['b', 'c'], 'b')).toBe('d')
	})
	it('is undefined when every tab closes', () => {
		expect(afterClose(ids, ids, 'a')).toBeUndefined()
	})
})
