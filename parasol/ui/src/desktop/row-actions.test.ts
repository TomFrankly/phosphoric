// Row actions (row-actions.ts): run on the selected row by their keys, never from a bare key typed in a field.
import { describe, expect, it } from 'vitest'
import { rowActionForKey, rowActionsDescription, type RowAction } from './row-actions'

const actions: RowAction[] = [
	{ id: 'star', label: 'Star', icon: 'lucide:star', keys: 'S', run: () => {} },
	{ id: 'archive', label: 'Archive', icon: 'lucide:archive', keys: 'Mod+E', run: () => {} },
	{ id: 'menu', label: 'More', icon: 'lucide:ellipsis', run: () => {} },
]
const key = (init: KeyboardEventInit, target?: EventTarget) => {
	const e = new KeyboardEvent('keydown', init)
	if (target) Object.defineProperty(e, 'target', { value: target })
	return e
}

describe('rowActionForKey', () => {
	it('finds the action whose key was pressed', () => {
		expect(rowActionForKey(actions, key({ key: 's', code: 'KeyS' }))?.id).toBe('star')
		expect(rowActionForKey(actions, key({ key: 'e', code: 'KeyE', metaKey: true }))?.id).toBe('archive')
		expect(rowActionForKey(actions, key({ key: 'x', code: 'KeyX' }))).toBeUndefined()
	})
	it('leaves a bare key to a text field, but not a modified one', () => {
		const input = document.createElement('input')
		expect(rowActionForKey(actions, key({ key: 's', code: 'KeyS' }, input))).toBeUndefined()
		expect(rowActionForKey(actions, key({ key: 'e', code: 'KeyE', ctrlKey: true }, input))?.id).toBe('archive')
	})
})

describe('rowActionsDescription', () => {
	it('names the keyed actions with their keys', () => {
		expect(rowActionsDescription(actions, (b) => b)).toBe('Star (S), Archive (Mod+E)')
		expect(rowActionsDescription([actions[2]], (b) => b)).toBeUndefined()
	})
})
