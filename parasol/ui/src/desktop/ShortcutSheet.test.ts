// The ? sheet of every shortcut (flourish 113): from the registry, searchable by keys on
// either platform, with a Mac / Windows switch that is remembered.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import ShortcutSheet from './ShortcutSheet.svelte'
import { ActionRegistry } from '../actions'
import { setKitHost } from '../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })

afterEach(() => {
	cleanup()
	localStorage.clear()
})

const noop = () => {}
const registry = () =>
	new ActionRegistry().register(
		{ id: 'app.palette', label: 'Command palette', group: 'View', keys: ['Mod+K'], hidden: true, run: noop },
		{ id: 'view.sidebar', label: 'Show or hide the sidebar', group: 'View', keys: ['Mod+B'], run: noop },
		{ id: 'doc.new', label: 'New document', group: 'Document', keys: ['Mod+Alt+N', 'N'], run: noop },
		{ id: 'doc.share', label: 'Share', group: 'Document', run: noop },
	)
const labels = () => [...document.querySelectorAll('.parasol-shortcuts-label')].map((e) => e.textContent)
const caps = (id: string) => [...document.querySelectorAll(`[data-action="${id}"] [data-shortcut-keys]`)].map((k) => [...k.querySelectorAll('kbd')].map((c) => c.textContent).join(' '))

describe('ShortcutSheet', () => {
	it('lists every action with keys under its group, the palette’s own hidden one too', async () => {
		render(ShortcutSheet, { open: true, actions: registry() })
		await tick()
		expect(labels()).toEqual(['Command palette', 'Show or hide the sidebar', 'New document'])
		expect(screen.getByRole('list', { name: 'View' })).toBeTruthy()
		expect(caps('doc.new')).toEqual(['⌥ ⌘ N', 'N'])
		expect(document.querySelector('[data-action="app.palette"] [data-shortcut-keys]')?.getAttribute('aria-label')).toBe('Command K')
	})
	it('hides Close’s key cap from a screen reader, so its name holds the text it shows', async () => {
		render(ShortcutSheet, { open: true, actions: registry() })
		await tick()
		const close = screen.getByRole('button', { name: /^Close / })
		expect(close.querySelector('[data-shortcut-keys]')?.getAttribute('aria-hidden')).toBe('true')
	})
	it('finds a shortcut by its keys as either platform writes them', async () => {
		render(ShortcutSheet, { open: true, actions: registry() })
		await tick()
		const field = screen.getByPlaceholderText('Search shortcuts')
		await fireEvent.input(field, { target: { value: 'ctrl k' } })
		expect(labels()).toEqual(['Command palette'])
		await fireEvent.input(field, { target: { value: 'cmd b' } })
		expect(labels()).toEqual(['Show or hide the sidebar'])
		await fireEvent.input(field, { target: { value: 'zebra' } })
		expect(screen.getByText('No shortcuts match “zebra”.')).toBeTruthy()
	})
	it('shows the other platform’s keys and remembers the choice', async () => {
		render(ShortcutSheet, { open: true, actions: registry(), remember: 'test:platform' })
		await tick()
		await fireEvent.click(screen.getByRole('radio', { name: 'Windows' }))
		expect(caps('doc.new')).toEqual(['Ctrl Alt N', 'N'])
		expect(localStorage.getItem('test:platform')).toBe('windows')
		cleanup()
		render(ShortcutSheet, { open: true, actions: registry(), remember: 'test:platform' })
		await tick()
		expect(caps('app.palette')).toEqual(['Ctrl K'])
	})
})
