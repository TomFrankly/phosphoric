import { describe, expect, it } from 'vitest'
import { ActionRegistry, matchesKey, normalBinding, type KeyEventLike } from './actions'
import { keyWarning, recordKey, recordedKey, reservedReason } from './shortcut-record'

const ev = (over: Partial<KeyEventLike> & { altGraph?: boolean }): KeyEventLike => {
	const { altGraph, ...rest } = over
	return { key: '', code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, getModifierState: (k) => k === 'AltGraph' && !!altGraph, ...rest }
}
const mac = { mac: true }
const win = { mac: false }

describe('recordKey', () => {
	it('records ⌘ as Mod on a Mac and Ctrl as Mod on Windows', () => {
		expect(recordKey(ev({ key: 'k', code: 'KeyK', metaKey: true }), mac)).toEqual({ kind: 'binding', binding: 'Mod+K' })
		expect(recordKey(ev({ key: 'k', code: 'KeyK', ctrlKey: true }), win)).toEqual({ kind: 'binding', binding: 'Mod+K' })
		expect(recordKey(ev({ key: 'k', code: 'KeyK', ctrlKey: true }), mac)).toEqual({ kind: 'binding', binding: 'Ctrl+K' })
		expect(recordKey(ev({ key: 'K', code: 'KeyK', metaKey: true, shiftKey: true, altKey: true }), mac)).toEqual({ kind: 'binding', binding: 'Mod+Alt+Shift+K' })
	})
	it('waits while only a modifier is down, and Esc cancels', () => {
		expect(recordKey(ev({ key: 'Meta', code: 'MetaLeft', metaKey: true }), mac)).toEqual({ kind: 'wait' })
		expect(recordKey(ev({ key: 'Shift', code: 'ShiftLeft', shiftKey: true }), mac)).toEqual({ kind: 'wait' })
		expect(recordKey(ev({ key: 'Escape', code: 'Escape' }), mac)).toEqual({ kind: 'cancel' })
	})
	it('needs ⌘, Ctrl or Alt: a key alone, or with Shift alone, is refused', () => {
		const alone = recordKey(ev({ key: 'k', code: 'KeyK' }), mac)
		expect(alone.kind).toBe('refused')
		expect(alone.kind === 'refused' && alone.reason).toMatch(/Add ⌘/)
		const shifted = recordKey(ev({ key: 'K', code: 'KeyK', shiftKey: true }), win)
		expect(shifted.kind === 'refused' && shifted.reason).toMatch(/Add Ctrl or Alt/)
	})
	it('refuses Tab, the Windows key and AltGr, with the reason', () => {
		expect(recordKey(ev({ key: 'Tab', code: 'Tab', metaKey: true }), mac)).toMatchObject({ kind: 'refused', reason: expect.stringMatching(/Tab moves/) })
		expect(recordKey(ev({ key: 'k', code: 'KeyK', metaKey: true }), win)).toMatchObject({ kind: 'refused', reason: expect.stringMatching(/Windows key/) })
		expect(recordKey(ev({ key: '[', code: 'Digit8', ctrlKey: true, altKey: true, altGraph: true }), win)).toMatchObject({ kind: 'refused', reason: expect.stringMatching(/AltGr/) })
	})
	it('refuses keys the browser keeps, saying what they do', () => {
		const tab = recordKey(ev({ key: 't', code: 'KeyT', metaKey: true }), mac)
		expect(tab).toEqual({ kind: 'refused', reason: '⌘T can’t be used: the browser opens a new tab.' })
		expect(recordKey(ev({ key: 'w', code: 'KeyW', ctrlKey: true }), win)).toMatchObject({ kind: 'refused', reason: expect.stringMatching(/^Ctrl\+W.*closes the tab/) })
		// ⌘Q quits on a Mac; Ctrl+Q is free on Windows.
		expect(recordKey(ev({ key: 'q', code: 'KeyQ', ctrlKey: true }), win)).toEqual({ kind: 'binding', binding: 'Mod+Q' })
		expect(reservedReason('Ctrl+T', 'windows')).toMatch(/new tab/)
		expect(reservedReason('Mod+Shift+K', 'mac')).toBeNull()
	})
	it('checks the keys for the platform being set, not the machine', () => {
		// On a Mac, setting the Windows shortcut: ⌘H is free there.
		expect(recordKey(ev({ key: 'h', code: 'KeyH', metaKey: true }), { mac: true, platform: 'windows' })).toEqual({ kind: 'binding', binding: 'Mod+H' })
		expect(recordKey(ev({ key: 'h', code: 'KeyH', metaKey: true }), mac).kind).toBe('refused')
	})
	it('refuses a key another action has', () => {
		const got = recordKey(ev({ key: 'b', code: 'KeyB', metaKey: true }), { mac: true, taken: (b) => (b === 'Mod+B' ? 'Bold' : null) })
		expect(got).toEqual({ kind: 'refused', reason: '⌘B is already used by “Bold”.' })
	})
	it('warns about Chrome’s Shift+Alt keys on Windows', () => {
		expect(keyWarning('Alt+Shift+T', 'windows')).toMatch(/Chrome/)
		expect(keyWarning('Shift+Alt+t', 'windows')).toMatch(/Chrome/)
		expect(keyWarning('Alt+Shift+T', 'mac')).toBeNull()
	})
})

describe('recordedKey: the key people see, else the physical key', () => {
	it('keeps the typed letter on AZERTY and Dvorak', () => {
		// AZERTY: the key where QWERTY has Q types A.
		expect(recordedKey(ev({ key: 'a', code: 'KeyQ' }))).toBe('A')
		// Dvorak: the key where QWERTY has J types H.
		expect(recordedKey(ev({ key: 'h', code: 'KeyJ' }))).toBe('H')
	})
	it('takes the physical key on Cyrillic and Greek layouts, and for ⌥ letters on a Mac', () => {
		expect(recordedKey(ev({ key: 'л', code: 'KeyK' }))).toBe('K')
		expect(recordedKey(ev({ key: 'κ', code: 'KeyK' }))).toBe('K')
		expect(recordedKey(ev({ key: '˚', code: 'KeyK', altKey: true }))).toBe('K')
	})
	it('takes the physical digit and symbol under Shift, so ⇧1 is 1 and ⇧/ is /', () => {
		expect(recordedKey(ev({ key: '!', code: 'Digit1', shiftKey: true }))).toBe('1')
		expect(recordedKey(ev({ key: '?', code: 'Slash', shiftKey: true }))).toBe('/')
		expect(recordedKey(ev({ key: '[', code: 'BracketLeft' }))).toBe('[')
		expect(recordedKey(ev({ key: ' ', code: 'Space' }))).toBe('Space')
		expect(recordedKey(ev({ key: 'ArrowUp', code: 'ArrowUp' }))).toBe('ArrowUp')
		expect(recordedKey(ev({ key: 'Dead', code: 'Quote' }))).toBe("'")
	})
	it('records what then matches: a recorded binding fires for the same press', () => {
		const presses = [
			ev({ key: 'a', code: 'KeyQ', metaKey: true }),
			ev({ key: 'л', code: 'KeyK', ctrlKey: true }),
			ev({ key: '!', code: 'Digit1', metaKey: true, shiftKey: true }),
			ev({ key: '?', code: 'Slash', metaKey: true, shiftKey: true }),
			ev({ key: ' ', code: 'Space', altKey: true }),
			ev({ key: 'å', code: 'KeyA', metaKey: true, altKey: true }),
		]
		for (const press of presses) {
			const got = recordKey(press, { mac: true })
			expect(got.kind).toBe('binding')
			if (got.kind === 'binding') expect(matchesKey(got.binding, press), got.binding).toBe(true)
		}
	})
})

describe('AltGr never fires a shortcut', () => {
	it('a German Windows keyboard types [ with AltGr+8: Ctrl+Alt+[ stays quiet', () => {
		const typing = ev({ key: '[', code: 'Digit8', ctrlKey: true, altKey: true, altGraph: true })
		expect(matchesKey('Mod+Alt+[', typing)).toBe(false)
		// Even where the browser doesn't report AltGraph, Alt means the physical key decides.
		expect(matchesKey('Mod+Alt+[', ev({ key: '[', code: 'Digit8', ctrlKey: true, altKey: true }))).toBe(false)
		// The physical [ key with Ctrl and the left Alt still runs it.
		expect(matchesKey('Mod+Alt+[', ev({ key: 'ü', code: 'BracketLeft', ctrlKey: true, altKey: true }))).toBe(true)
	})
	it('Polish AltGr+A types ą: Ctrl+Alt+A stays quiet, left Ctrl+Alt+A runs it', () => {
		expect(matchesKey('Mod+Alt+A', ev({ key: 'ą', code: 'KeyA', ctrlKey: true, altKey: true, altGraph: true }))).toBe(false)
		expect(matchesKey('Mod+Alt+A', ev({ key: 'a', code: 'KeyA', ctrlKey: true, altKey: true }))).toBe(true)
	})
	it('a Mac’s ⌘⌥[ still works', () => {
		expect(matchesKey('Mod+Alt+[', ev({ key: '“', code: 'BracketLeft', metaKey: true, altKey: true }))).toBe(true)
	})
	it('the registry leaves an AltGr press to the field', () => {
		let ran = 0
		const r = new ActionRegistry({ platform: () => 'windows' }).register({ id: 'x', label: 'X', keys: ['Mod+Alt+['], run: () => ran++ })
		const press = { ...ev({ key: '[', code: 'Digit8', ctrlKey: true, altKey: true, altGraph: true }), target: null, defaultPrevented: false, preventDefault() {} } as unknown as KeyboardEvent
		expect(r.handleKey(press)).toBe(false)
		expect(ran).toBe(0)
	})
})

describe('rebinding in the registry', () => {
	const make = () =>
		new ActionRegistry({ platform: () => 'mac' }).register(
			{ id: 'bold', label: 'Bold', keys: ['Mod+B'], run: () => {} },
			{ id: 'find', label: 'Find', keys: ['Mod+F'], windowsKeys: ['Mod+Shift+F'], run: () => {} },
			{ id: 'zoom', label: 'Zoom', macKeys: ['Mod+Alt+Z'], run: () => {} },
			{ id: 'plain', label: 'Plain', run: () => {} },
		)

	it('reads defaults per platform, and says where each comes from', () => {
		const r = make()
		expect(r.keysOf('find', 'mac')).toEqual(['Mod+F'])
		expect(r.keysOf('find', 'windows')).toEqual(['Mod+Shift+F'])
		expect(r.keySource('find', 'mac')).toBe('fallback')
		expect(r.keySource('find', 'windows')).toBe('default')
		expect(r.keySource('bold', 'windows')).toBe('default')
		expect(r.keysOf('zoom', 'windows')).toEqual([])
		expect(r.keySource('zoom', 'windows')).toBe('none')
		expect(r.keySource('plain', 'mac')).toBe('none')
	})
	it('an override changes the keys the registry hands out and runs', () => {
		const r = make()
		const store = { current: {} }
		r.useOverrides(store)
		r.setKeys('bold', 'mac', ['Mod+Shift+B'])
		expect(r.get('bold')!.keys).toEqual(['Mod+Shift+B'])
		expect(r.keySource('bold', 'mac')).toBe('custom')
		expect(r.keysOf('bold', 'windows')).toEqual(['Mod+B'])
		expect(r.forKey(ev({ key: 'b', code: 'KeyB', metaKey: true }))).toBeUndefined()
		expect(r.forKey(ev({ key: 'B', code: 'KeyB', metaKey: true, shiftKey: true }))?.id).toBe('bold')
		// Only the change is kept.
		expect(store.current).toEqual({ bold: { mac: ['Mod+Shift+B'] } })
	})
	it('Clear, Reset and Reset all', () => {
		const r = make()
		r.useOverrides({ current: {} })
		r.setKeys('bold', 'mac', [])
		expect(r.keysOf('bold')).toEqual([])
		expect(r.keySource('bold')).toBe('custom')
		r.setKeys('bold', 'windows', ['Mod+Alt+B'])
		r.resetKeys('bold', 'mac')
		expect(r.keysOf('bold')).toEqual(['Mod+B'])
		expect(r.overrides()).toEqual({ bold: { windows: ['Mod+Alt+B'] } })
		r.setKeys('find', 'mac', ['Mod+G'])
		expect(r.hasOverrides('mac')).toBe(true)
		r.resetAllKeys()
		expect(r.overrides()).toEqual({})
		expect(r.hasOverrides()).toBe(false)
	})
	it('a new default reaches someone who rebound something else', () => {
		const store = { current: { bold: { mac: ['Mod+Shift+B'] } } }
		const later = new ActionRegistry({ platform: () => 'mac' }).register({ id: 'bold', label: 'Bold', keys: ['Mod+B'], run: () => {} }, { id: 'find', label: 'Find', keys: ['Mod+Shift+G'], run: () => {} }).useOverrides(store)
		expect(later.keysOf('find')).toEqual(['Mod+Shift+G'])
	})
	it('finds conflicts, with Ctrl and Mod as one key on Windows', () => {
		const r = make()
		r.useOverrides({ current: {} })
		expect(r.conflictsOf('bold', 'mac')).toEqual([])
		r.setKeys('plain', 'mac', ['Shift+Mod+b'])
		r.setKeys('bold', 'mac', ['Mod+Shift+B'])
		expect(r.conflictsOf('bold', 'mac').map((c) => c.actions.map((a) => a.id))).toEqual([['plain']])
		r.setKeys('plain', 'windows', ['Ctrl+B'])
		expect(r.conflictsOf('bold', 'windows')[0].actions[0].id).toBe('plain')
		expect(r.actionWithKeys('Mod+B', 'windows', 'bold')?.id).toBe('plain')
		expect(normalBinding('Ctrl+Alt+k', 'mac')).toBe('Ctrl+Alt+K')
	})
})

describe('an action with no default shortcut', () => {
	it('runs by the keys it was given', () => {
		let ran = 0
		const r = new ActionRegistry({ platform: () => 'mac' }).register({ id: 'plain', label: 'Plain', run: () => ran++ }).useOverrides({ current: {} })
		expect(r.get('plain')!.keys).toBeUndefined()
		r.setKeys('plain', 'mac', ['Mod+J'])
		expect(r.forKey(ev({ key: 'j', code: 'KeyJ', metaKey: true }))?.id).toBe('plain')
	})
})
