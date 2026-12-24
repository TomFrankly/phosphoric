// Number quick-picks: the pure key map and the attachment (quick-pick.ts).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { quickPick, quickPickIndex, quickPickKeys } from './quick-pick'

describe('quickPickIndex', () => {
	it('maps digits to rows, 1 being the first', () => {
		expect(quickPickIndex({ key: '1' }, 3)).toBe(0)
		expect(quickPickIndex({ key: '3' }, 3)).toBe(2)
		expect(quickPickIndex({ key: '4' }, 3)).toBe(-1)
		expect(quickPickIndex({ key: '0' }, 3)).toBe(-1)
		expect(quickPickIndex({ key: 'a' }, 3)).toBe(-1)
	})
	it('ignores modifiers, repeats, composition and typing', () => {
		for (const init of [{ metaKey: true }, { ctrlKey: true }, { altKey: true }, { shiftKey: true }, { repeat: true }, { isComposing: true }]) {
			expect(quickPickIndex({ key: '1', ...init }, 3), JSON.stringify(init)).toBe(-1)
		}
		expect(quickPickIndex({ key: '1' }, 3, { typing: true })).toBe(-1)
	})
})

describe('quickPickKeys', () => {
	it('numbers the pickable rows in order', () => {
		expect(quickPickKeys([true, false, true, true])).toEqual(['1', undefined, '2', '3'])
	})
	it('numbers nothing for fewer than 2 or more than 9 choices', () => {
		expect(quickPickKeys([true])).toEqual([undefined])
		expect(quickPickKeys([true, false])).toEqual([undefined, undefined])
		expect(quickPickKeys(Array(10).fill(true))).toEqual(Array(10).fill(undefined))
		expect(quickPickKeys(Array(9).fill(true))[8]).toBe('9')
	})
})

afterEach(() => (document.body.innerHTML = ''))

function mount(options: Parameters<typeof quickPick<string>>[0]) {
	const node = document.createElement('div')
	node.innerHTML = '<button>one</button><input>'
	document.body.append(node)
	const cleanup = quickPick(options)(node) as () => void
	return { node, cleanup }
}
const press = (el: Element, key: string, init: KeyboardEventInit = {}) => {
	const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
	el.dispatchEvent(event)
	return event
}

describe('quickPick', () => {
	it('picks the numbered item and swallows the key', () => {
		const onPick = vi.fn()
		const { node } = mount({ items: ['a', 'b', 'c'], onPick })
		const event = press(node.querySelector('button')!, '2')
		expect(onPick).toHaveBeenCalledWith('b', 1)
		expect(event.defaultPrevented).toBe(true)
	})

	it('numbers over the enabled items only', () => {
		const onPick = vi.fn()
		const { node } = mount({ items: ['a', 'x', 'c'], onPick, isDisabled: (i) => i === 'x' })
		press(node, '2')
		expect(onPick).toHaveBeenCalledWith('c', 2)
	})

	it('ignores digits typed in a field, with modifiers, when disabled, or outside 2-9 choices', () => {
		const onPick = vi.fn()
		let on = true
		const { node } = mount({ items: ['a', 'b'], onPick, enabled: () => on })
		press(node.querySelector('input')!, '1')
		press(node, '1', { metaKey: true })
		on = false
		press(node, '1')
		expect(onPick).not.toHaveBeenCalled()
		const tooFew = vi.fn()
		const solo = mount({ items: ['a'], onPick: tooFew })
		press(solo.node, '1')
		expect(tooFew).not.toHaveBeenCalled()
	})

	it('reads items fresh each time, and stops listening on cleanup', () => {
		const onPick = vi.fn()
		let items = ['a', 'b']
		const { node, cleanup } = mount({ items: () => items, onPick })
		items = ['a', 'b', 'c']
		press(node, '3')
		expect(onPick).toHaveBeenCalledWith('c', 2)
		cleanup()
		press(node, '1')
		expect(onPick).toHaveBeenCalledOnce()
	})

	it('can listen on the document', () => {
		const onPick = vi.fn()
		mount({ items: ['a', 'b'], onPick, scope: 'document' })
		press(document.body, '1')
		expect(onPick).toHaveBeenCalledWith('a', 0)
	})
})
