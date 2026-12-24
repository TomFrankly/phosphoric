import { describe, expect, it, vi } from 'vitest'
import { ActionRegistry, type Action, bindingKeys, focusKeeps, inField, formatKey, keySearchText, keyWords, labelOf, matchesKey } from './actions'

const ev = (over: Partial<KeyboardEvent>) => ({ key: '', code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...over }) as KeyboardEvent

describe('matchesKey', () => {
	it('takes ⌘ or Ctrl for Mod', () => {
		expect(matchesKey('Mod+K', ev({ code: 'KeyK', key: 'k', metaKey: true }))).toBe(true)
		expect(matchesKey('Mod+K', ev({ code: 'KeyK', key: 'k', ctrlKey: true }))).toBe(true)
		expect(matchesKey('Mod+K', ev({ code: 'KeyK', key: 'k' }))).toBe(false)
	})
	it("doesn't mind a letter's case", () => {
		expect(matchesKey('c', ev({ code: 'KeyC', key: 'c' }))).toBe(true)
		expect(matchesKey('C', ev({ code: 'KeyC', key: 'c' }))).toBe(true)
		expect(matchesKey('Mod+k', ev({ code: 'KeyK', key: 'k', metaKey: true }))).toBe(true)
	})
	it('matches letters by physical key, so Alt combinations work on a Mac', () => {
		expect(matchesKey('Mod+Alt+C', ev({ code: 'KeyC', key: 'ç', metaKey: true, altKey: true }))).toBe(true)
	})
	it('needs every modifier and no extra one', () => {
		expect(matchesKey('Mod+\\', ev({ code: 'Backslash', key: '\\', metaKey: true, shiftKey: true }))).toBe(false)
		expect(matchesKey('Escape', ev({ key: 'Escape', code: 'Escape' }))).toBe(true)
		expect(matchesKey('Mod++', ev({ key: '+', code: 'Equal', metaKey: true }))).toBe(true)
	})
})

describe('a symbol bound on its own', () => {
	it('matches the character typed, whatever Shift it took: ? is Shift+/ on a US keyboard', () => {
		expect(matchesKey('?', ev({ key: '?', code: 'Slash', shiftKey: true }))).toBe(true)
		expect(matchesKey('?', ev({ key: '/', code: 'Slash' }))).toBe(false)
		// `/` still isn't `?`.
		expect(matchesKey('/', ev({ key: '?', code: 'Slash', shiftKey: true }))).toBe(false)
		expect(matchesKey('/', ev({ key: '/', code: 'Slash' }))).toBe(true)
	})
	it('still needs the modifiers a combination names', () => {
		expect(matchesKey('Mod+/', ev({ key: '?', code: 'Slash', metaKey: true, shiftKey: true }))).toBe(false)
	})
})

describe('keys in words', () => {
	it('reads a shortcut out the platform’s way', () => {
		expect(keyWords('Mod+Shift+K', true)).toBe('Shift Command K')
		expect(keyWords('Mod+Shift+K', false)).toBe('Ctrl Shift K')
		expect(keyWords('Alt+1', true)).toBe('Option 1')
	})
	it('is found by what either platform calls it', () => {
		const text = keySearchText('Mod+K').toLowerCase()
		for (const typed of ['⌘k', 'cmd', 'command', 'ctrl', 'k']) expect(text).toContain(typed)
	})
})

describe('formatKey', () => {
	it('writes symbols in ⌃⌥⇧⌘ order on a Mac and words elsewhere', () => {
		expect(formatKey('Mod+Alt+c', true)).toBe('⌥⌘C')
		expect(formatKey('Mod+Alt+c', false)).toBe('Ctrl+Alt+C')
		expect(bindingKeys('Mod+Shift+P', true)).toEqual(['⇧', '⌘', 'P'])
	})
})

describe('ActionRegistry', () => {
	it('runs the enabled action for a key and refuses a second registration', () => {
		const run = vi.fn()
		let on = false
		const reg = new ActionRegistry().register({ id: 'a', label: 'A', keys: ['Mod+K'], enabled: () => on, run })
		expect(() => reg.register({ id: 'a', label: 'A', run })).toThrow('registered twice')
		const e = { ...ev({ code: 'KeyK', key: 'k', metaKey: true }), preventDefault: vi.fn(), target: null } as unknown as KeyboardEvent
		expect(reg.handleKey(e)).toBe(false)
		on = true
		expect(reg.handleKey(e)).toBe(true)
		expect(run).toHaveBeenCalledOnce()
		expect(reg.run('missing')).toBe(false)
	})
	it('takes actions out by action or id, so they can be registered again', () => {
		const run = vi.fn()
		const a = { id: 'a', label: 'A', keys: ['Mod+K'], run }
		const reg = new ActionRegistry().register(a, { id: 'b', label: 'B', run })
		expect(reg.unregister(a, 'b', 'missing')).toBe(reg)
		expect(reg.list()).toEqual([])
		expect(reg.get('a')).toBeUndefined()
		expect(reg.run('a')).toBe(false)
		const e = { ...ev({ code: 'KeyK', key: 'k', metaKey: true }), preventDefault: vi.fn(), target: null } as unknown as KeyboardEvent
		expect(reg.handleKey(e)).toBe(false)
		// Back again (the part mounted once more): no "registered twice", and its keys work.
		reg.register(a)
		expect(reg.get('a')?.keys).toEqual(['Mod+K'])
		expect(reg.handleKey(e)).toBe(true)
		expect(run).toHaveBeenCalledOnce()
	})
	it('keeps an action’s rebound keys while it is out', () => {
		const reg = new ActionRegistry({ platform: () => 'mac' }).register({ id: 'a', label: 'A', keys: ['Mod+K'], run: () => {} })
		reg.setKeys('a', 'mac', ['Mod+J'])
		reg.unregister('a')
		reg.register({ id: 'a', label: 'A', keys: ['Mod+K'], run: () => {} })
		expect(reg.get('a')?.keys).toEqual(['Mod+J'])
	})
	it('leaves a bare key alone while a field has focus', () => {
		const run = vi.fn()
		const reg = new ActionRegistry().register({ id: 'r', label: 'R', keys: ['R'], run })
		const input = document.createElement('input')
		const e = { ...ev({ code: 'KeyR', key: 'r' }), preventDefault: vi.fn(), target: input } as unknown as KeyboardEvent
		expect(reg.handleKey(e)).toBe(false)
		expect(run).not.toHaveBeenCalled()
	})
	it('counts only inputs you type into as fields', () => {
		const make = (type: string) => Object.assign(document.createElement('input'), { type })
		for (const type of ['text', 'search', 'number', 'email']) expect(inField(make(type))).toBe(true)
		for (const type of ['checkbox', 'radio', 'range', 'button', 'color', 'file']) expect(inField(make(type))).toBe(false)
		expect(inField(document.createElement('textarea'))).toBe(true)
		const spin = document.createElement('div')
		spin.setAttribute('role', 'spinbutton')
		expect(inField(spin)).toBe(true)
		expect(inField(document.createElement('button'))).toBe(false)
	})
})

describe('beforeFocus', () => {
	const press = (target: Element, over: Partial<KeyboardEvent> = {}) =>
		new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true, ...over }) as KeyboardEvent & { target: Element }
	/** Dispatches `e` on `target` with the registry in the window's capture phase, as the docs wire it. */
	function dispatch(reg: ActionRegistry, target: Element, e: KeyboardEvent) {
		const first = (k: KeyboardEvent): void => {
			reg.handleKeyFirst(k)
		}
		const heard = vi.fn()
		target.addEventListener('keydown', heard)
		window.addEventListener('keydown', first, true)
		target.dispatchEvent(e)
		window.removeEventListener('keydown', first, true)
		return heard
	}
	const setup = (over: Partial<Action> = {}) => {
		const run = vi.fn()
		const reg = new ActionRegistry().register({ id: 'play', label: 'Play', keys: ['Space'], beforeFocus: true, run, ...over })
		return { run, reg }
	}

	it('runs before a focused button, tab or checkbox hears Space, and takes its keyup', () => {
		const { run, reg } = setup()
		document.body.innerHTML = '<button id="b">b</button><div role="tab" tabindex="0" id="t"></div><input type="checkbox" id="c">'
		for (const id of ['b', 't', 'c']) {
			const el = document.getElementById(id)!
			const e = press(el)
			expect(dispatch(reg, el, e)).not.toHaveBeenCalled()
			expect(e.defaultPrevented).toBe(true)
		}
		expect(run).toHaveBeenCalledTimes(3)
		const up = new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true, cancelable: true })
		document.getElementById('b')!.dispatchEvent(up)
		expect(up.defaultPrevented).toBe(true)
		// Only the one keyup.
		const next = new KeyboardEvent('keyup', { key: ' ', code: 'Space', bubbles: true, cancelable: true })
		document.getElementById('b')!.dispatchEvent(next)
		expect(next.defaultPrevented).toBe(false)
		document.body.innerHTML = ''
	})
	it('leaves Space to a text field, a dialog, a menu and a list', () => {
		const { run, reg } = setup()
		document.body.innerHTML =
			'<input id="i"><textarea id="a"></textarea><div role="dialog"><button id="d">d</button></div><div role="menu"><div role="menuitem" id="m"></div></div><div role="listbox"><div role="option" id="o"></div></div>'
		for (const id of ['i', 'a', 'd', 'm', 'o']) {
			const el = document.getElementById(id)!
			expect(dispatch(reg, el, press(el))).toHaveBeenCalledOnce()
		}
		expect(run).not.toHaveBeenCalled()
		document.body.innerHTML = ''
	})
	it('leaves Enter to a focused button and the arrows to a slider', () => {
		const enter = setup({ keys: ['Enter'] })
		const arrow = setup({ keys: ['ArrowRight'] })
		document.body.innerHTML = '<button id="b">b</button><input type="range" id="r"><div id="p" tabindex="0"></div>'
		const b = document.getElementById('b')!
		const r = document.getElementById('r')!
		const p = document.getElementById('p')!
		expect(dispatch(enter.reg, b, press(b, { key: 'Enter', code: 'Enter' }))).toHaveBeenCalledOnce()
		expect(dispatch(arrow.reg, r, press(r, { key: 'ArrowRight', code: 'ArrowRight' }))).toHaveBeenCalledOnce()
		expect(enter.run).not.toHaveBeenCalled()
		expect(arrow.run).not.toHaveBeenCalled()
		expect(dispatch(enter.reg, p, press(p, { key: 'Enter', code: 'Enter' }))).not.toHaveBeenCalled()
		expect(enter.run).toHaveBeenCalledOnce()
		document.body.innerHTML = ''
	})
	it('does nothing for an action without it, and inFields lets it run in a field', () => {
		const plain = setup({ beforeFocus: false })
		const field = setup({ inFields: true })
		const input = document.createElement('input')
		document.body.append(input)
		expect(plain.reg.handleKeyFirst(press(input))).toBe(false)
		expect(focusKeeps(press(input), { inFields: true })).toBe(false)
		expect(field.reg.handleKeyFirst(press(input))).toBe(true)
		expect(field.run).toHaveBeenCalledOnce()
		input.remove()
	})
})

describe('ActionRegistry for the palette', () => {
	const run = () => {}
	it('merges the app’s alias table into each action’s own', () => {
		const r = new ActionRegistry({ aliases: { 'a.one': ['first'] } }).register({ id: 'a.one', label: 'One', aliases: ['uno'], run }, { id: 'a.two', label: 'Two', run })
		expect(r.get('a.one')?.aliases).toEqual(['uno', 'first'])
		expect(r.get('a.two')?.aliases).toBeUndefined()
	})
	it('gathers the provided lists, leaving out one that fails, and takes a list out again', async () => {
		const r = new ActionRegistry()
		r.provide('tasks', () => [{ id: 't1', label: 'Task', run }])
		const off = r.provide('docs', async () => [{ id: 'd1', label: 'Doc', run }])
		r.provide('broken', () => {
			throw new Error('no')
		})
		expect((await r.items()).map((i) => i.id)).toEqual(['t1', 'd1'])
		expect(() => r.provide('tasks', () => [])).toThrow()
		off()
		expect((await r.items()).map((i) => i.id)).toEqual(['t1'])
	})
	it('offers rows for a search that found nothing, skipping a provider that throws', () => {
		const r = new ActionRegistry()
		r.provideNoMatch((q) => [{ id: 'new', label: `New task named “${q}”`, run }])
		r.provideNoMatch(() => {
			throw new Error('no')
		})
		expect(r.noMatch('zebra').map((i) => i.label)).toEqual(['New task named “zebra”'])
	})
	it('leads with the selection’s actions that exist, aren’t hidden and can run', () => {
		let label: string | null = '3 cells'
		const r = new ActionRegistry({ context: () => (label ? { label, ids: ['c.gone', 'c.hidden', 'c.off', 'c.copy', 'c.cut'] } : null) }).register(
			{ id: 'c.hidden', label: 'Hidden', hidden: true, run },
			{ id: 'c.off', label: 'Off', enabled: () => false, run },
			{ id: 'c.cut', label: 'Cut', run },
			{ id: 'c.copy', label: 'Copy', run },
		)
		expect(r.context()?.label).toBe('3 cells')
		expect(r.context()?.actions.map((a) => a.id)).toEqual(['c.copy', 'c.cut'])
		label = null
		expect(r.context()).toBeNull()
		expect(new ActionRegistry({ context: () => ({ label: 'x', ids: ['nope'] }) }).context()).toBeNull()
	})
})

describe('labelNow', () => {
	it('names an on/off command for what it will do now, falling back to label', () => {
		let shown = true
		const r = new ActionRegistry().register(
			{ id: 'view.captions', label: 'Captions on or off', labelNow: () => (shown ? 'Hide captions' : 'Show captions'), run: () => (shown = !shown) },
			{ id: 'view.zoomIn', label: 'Zoom in', run: () => {} },
		)
		expect(r.labelOf('view.captions')).toBe('Hide captions')
		r.run('view.captions')
		expect(r.labelOf(r.get('view.captions')!)).toBe('Show captions')
		expect(labelOf(r.get('view.zoomIn')!)).toBe('Zoom in')
		expect(r.labelOf('nope')).toBe('')
	})
})
