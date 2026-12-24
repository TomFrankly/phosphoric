import { describe, expect, it } from 'vitest'
import { isContextMenuKey } from './context-menu-state.svelte.js'

const key = (k: string, mods: Partial<Record<'shiftKey' | 'metaKey' | 'ctrlKey' | 'altKey', boolean>> = {}) => ({
	key: k,
	shiftKey: false,
	metaKey: false,
	ctrlKey: false,
	altKey: false,
	...mods,
})

describe('isContextMenuKey', () => {
	it('takes ⇧F10 and the ContextMenu key', () => {
		expect(isContextMenuKey(key('F10', { shiftKey: true }))).toBe(true)
		expect(isContextMenuKey(key('ContextMenu'))).toBe(true)
	})
	it('leaves F10 alone, and ⇧F10 with another modifier', () => {
		expect(isContextMenuKey(key('F10'))).toBe(false)
		expect(isContextMenuKey(key('F10', { shiftKey: true, metaKey: true }))).toBe(false)
		expect(isContextMenuKey(key('k', { metaKey: true }))).toBe(false)
	})
})
