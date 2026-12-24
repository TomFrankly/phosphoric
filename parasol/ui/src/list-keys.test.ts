import { describe, expect, it } from 'vitest'
import { listKey, type ListKeyEvent, type ListState } from './list-keys'

const ev = (key: string, over: Partial<ListKeyEvent> = {}): ListKeyEvent => ({ key, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...over })
const at = (active: number, over: Partial<ListState> = {}): ListState => ({ active, count: 10, typed: false, mac: true, pageRows: () => 4, ...over })

describe('listKey', () => {
	it('moves one row and wraps', () => {
		expect(listKey(ev('ArrowDown'), at(3))).toEqual({ to: 4 })
		expect(listKey(ev('ArrowDown'), at(9))).toEqual({ to: 0 })
		expect(listKey(ev('ArrowUp'), at(0))).toEqual({ to: 9 })
	})
	it('goes to the ends with the command key (Ctrl off a Mac)', () => {
		expect(listKey(ev('ArrowDown', { metaKey: true }), at(3))).toEqual({ to: 9 })
		expect(listKey(ev('ArrowUp', { ctrlKey: true }), at(3, { mac: false }))).toEqual({ to: 0 })
	})
	it('pages, stopping at the ends', () => {
		expect(listKey(ev('PageDown'), at(8))).toEqual({ to: 9 })
		expect(listKey(ev('PageUp'), at(6))).toEqual({ to: 2 })
	})
	it('leaves Home and End to a field with text, unless Ctrl is held', () => {
		expect(listKey(ev('End'), at(0))).toEqual({ to: 9 })
		expect(listKey(ev('End'), at(0, { typed: true }))).toBeNull()
		expect(listKey(ev('Home', { ctrlKey: true }), at(5, { typed: true }))).toEqual({ to: 0 })
	})
	it('takes Ctrl+N and Ctrl+P on a Mac only', () => {
		expect(listKey(ev('n', { ctrlKey: true }), at(2))).toEqual({ to: 3 })
		expect(listKey(ev('p', { ctrlKey: true }), at(2, { mac: false }))).toBeNull()
	})
	it('chooses, here or apart', () => {
		expect(listKey(ev('Enter'), at(2))).toEqual({ choose: 'here' })
		expect(listKey(ev('Enter', { metaKey: true }), at(2))).toEqual({ choose: 'apart' })
		expect(listKey(ev('Enter'), at(0, { count: 0 }))).toBeNull()
	})
	it('moves across a grid with ← → and between its rows with ↑ ↓, but not with a modifier', () => {
		const grid = (k: string) => ({ ArrowLeft: 1, ArrowRight: 3, ArrowUp: 0, ArrowDown: 5 })[k]!
		expect(listKey(ev('ArrowRight'), at(2, { grid }))).toEqual({ to: 3 })
		expect(listKey(ev('ArrowDown'), at(2, { grid }))).toEqual({ to: 5 })
		expect(listKey(ev('ArrowLeft', { shiftKey: true }), at(2, { grid }))).toBeNull()
		expect(listKey(ev('ArrowLeft'), at(2))).toBeNull()
	})
	it('ignores keys while an IME is composing', () => {
		expect(listKey(ev('ArrowDown', { isComposing: true }), at(2))).toBeNull()
		expect(listKey(ev('Enter', { keyCode: 229 }), at(2))).toBeNull()
	})
})
