// Rebinding shortcuts: record by clicking a row, refused keys with a reason, conflicts,
// Mac and Windows separately, Reset / Clear / Reset all, and where each binding comes from.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import ShortcutSettings from './ShortcutSettings.svelte'
import { ActionRegistry, type KeyOverrides } from '../actions'
import { setKitHost } from '../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })

afterEach(() => cleanup())

const noop = () => {}
function setup(current: KeyOverrides = {}) {
	const store = { current }
	const actions = new ActionRegistry({ platform: () => 'mac' })
		.register(
			{ id: 'bold', label: 'Bold', group: 'Text', keys: ['Mod+B'], run: noop },
			{ id: 'italic', label: 'Italic', group: 'Text', keys: ['Mod+I'], run: noop },
			{ id: 'link', label: 'Add link', group: 'Text', keys: ['Mod+K', 'Mod+Shift+L'], run: noop },
			{ id: 'find', label: 'Find', group: 'Edit', keys: ['Mod+F'], windowsKeys: ['Ctrl+Shift+F'], run: noop },
			{ id: 'paste', label: 'Paste', group: 'Edit', keys: ['Mod+V'], browserKeys: true, run: noop },
			{ id: 'focus', label: 'Focus mode', group: 'View', run: noop },
		)
		.useOverrides(store)
	render(ShortcutSettings, { actions })
	return { actions, store }
}
const row = (id: string) => document.querySelector<HTMLElement>(`[data-action="${id}"]`)!
const caps = (id: string) => [...row(id).querySelectorAll('[data-shortcut-keys]')].map((k) => [...k.querySelectorAll('kbd')].map((c) => c.textContent).join(' '))
const source = (id: string) => row(id).querySelector('.parasol-ss-source')!.textContent
async function press(init: KeyboardEventInit) {
	window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
	flushSync()
	await tick()
}

describe('ShortcutSettings', () => {
	it('lists every action under its group, with alternates after "or" and where each comes from', async () => {
		setup()
		await tick()
		expect(caps('link')).toEqual(['⌘ K', '⇧ ⌘ L'])
		expect(row('link').querySelector('.parasol-ss-or')?.textContent).toBe('or')
		expect(source('bold')).toBe('Default')
		expect(source('find')).toBe('Shared default')
		expect(source('focus')).toBe('No shortcut')
		expect(row('focus').textContent).toContain('None')
		expect(source('paste')).toBe('Set by the app')
		expect(screen.getByRole('rowgroup', { name: 'Text' })).toBeTruthy()
	})

	it('records new keys from a click on the row, keeping only the change', async () => {
		const { actions, store } = setup()
		await tick()
		await fireEvent.click(row('bold'))
		expect(row('bold').textContent).toContain('Press keys…')
		await press({ key: 'Meta', code: 'MetaLeft', metaKey: true })
		expect(row('bold').textContent).toContain('Press keys…')
		await press({ key: 'b', code: 'KeyB', metaKey: true, shiftKey: true })
		expect(caps('bold')).toEqual(['⇧ ⌘ B'])
		expect(source('bold')).toBe('Custom')
		expect(store.current).toEqual({ bold: { mac: ['Mod+Shift+B'] } })
		expect(actions.get('bold')!.keys).toEqual(['Mod+Shift+B'])
	})

	it('keeps the keys from the app while recording: ⌘K doesn’t run anything', async () => {
		const { actions } = setup()
		let ran = 0
		actions.register({ id: 'palette', label: 'Palette', keys: ['Mod+J'], run: () => ran++ })
		const appKeys = (e: KeyboardEvent) => actions.handleKey(e)
		window.addEventListener('keydown', appKeys)
		await tick()
		await fireEvent.click(row('focus'))
		await press({ key: 'j', code: 'KeyJ', metaKey: true })
		window.removeEventListener('keydown', appKeys)
		expect(ran).toBe(0)
		// Taken by Palette: refused, nothing changed.
		expect(row('focus').querySelector('[data-refused]')?.textContent).toBe('⌘J is already used by “Palette”.')
	})

	it('refuses a key alone and a key the browser keeps, saying why; Esc cancels', async () => {
		setup()
		await tick()
		await fireEvent.click(row('italic'))
		await press({ key: 'i', code: 'KeyI' })
		expect(row('italic').querySelector('[data-refused]')?.textContent).toMatch(/Add ⌘, ⌥ or ⌃/)
		await press({ key: 't', code: 'KeyT', metaKey: true })
		expect(row('italic').querySelector('[data-refused]')?.textContent).toBe('⌘T can’t be used: the browser opens a new tab.')
		await press({ key: 'Escape', code: 'Escape' })
		expect(row('italic').textContent).not.toContain('Press keys…')
		expect(caps('italic')).toEqual(['⌘ I'])
	})

	it('flags conflicts in their column', async () => {
		setup({ italic: { mac: ['Mod+B'] } })
		await tick()
		expect(row('bold').querySelector('.parasol-ss-conflicts')?.textContent).toContain('also Italic')
		expect(row('italic').querySelector('.parasol-ss-conflicts')?.textContent).toContain('also Bold')
		expect(row('link').querySelector('.parasol-ss-conflicts')?.textContent).toBe('')
	})

	it('sets Mac and Windows separately', async () => {
		const { store } = setup()
		await tick()
		await fireEvent.click(screen.getByRole('radio', { name: 'Windows' }))
		await tick()
		expect(caps('find')).toEqual(['Ctrl Shift F'])
		expect(source('find')).toBe('Default')
		await fireEvent.click(row('find'))
		await press({ key: 'g', code: 'KeyG', metaKey: true })
		expect(store.current).toEqual({ find: { windows: ['Mod+G'] } })
		await fireEvent.click(screen.getByRole('radio', { name: 'Mac' }))
		await tick()
		expect(caps('find')).toEqual(['⌘ F'])
	})

	it('Clear, Reset and Reset all', async () => {
		const { store } = setup({ italic: { mac: ['Mod+Shift+I'] } })
		await tick()
		await fireEvent.click(screen.getByRole('button', { name: 'Clear Bold' }))
		expect(caps('bold')).toEqual([])
		expect(store.current.bold).toEqual({ mac: [] })
		await fireEvent.click(screen.getByRole('button', { name: 'Reset Bold' }))
		expect(caps('bold')).toEqual(['⌘ B'])
		expect(store.current.bold).toBeUndefined()
		const all = screen.getByRole('button', { name: 'Reset all Mac shortcuts' }) as HTMLButtonElement
		expect(all.disabled).toBe(false)
		await fireEvent.click(all)
		expect(store.current).toEqual({})
		expect(caps('italic')).toEqual(['⌘ I'])
		expect(all.disabled).toBe(true)
	})

	it('searches by name, group, id or keys', async () => {
		setup()
		await tick()
		const field = screen.getByPlaceholderText('Search shortcuts')
		await fireEvent.input(field, { target: { value: 'cmd k' } })
		await tick()
		expect([...document.querySelectorAll('[data-action]')].map((r) => r.getAttribute('data-action'))).toEqual(['link'])
		await fireEvent.input(field, { target: { value: 'focus' } })
		await tick()
		expect([...document.querySelectorAll('[data-action]')].map((r) => r.getAttribute('data-action'))).toEqual(['focus'])
	})
})
