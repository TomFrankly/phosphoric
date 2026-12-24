// The command palette's category colours: an icon on a tile of its hue.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import CommandPalette from './CommandPalette.svelte'
import { ActionRegistry, type Item } from '../actions'
import { setKitHost } from '../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })
afterEach(() => cleanup())

const noop = () => {}
const registry = () =>
	new ActionRegistry().register(
		{ id: 'doc.publish', label: 'Publish', group: 'Document', icon: 'lucide:upload', keys: ['Mod+Shift+P'], run: noop },
		{ id: 'app.settings', label: 'Settings', group: 'App', icon: 'lucide:settings', run: noop },
		{ id: 'help.keys', label: 'Keyboard shortcuts', group: 'Help', icon: 'lucide:keyboard', hue: 'slate', run: noop },
		{ id: 'misc.other', label: 'Other thing', group: 'Misc', icon: 'lucide:circle', run: noop },
	)
const rowOf = (label: string) => screen.getAllByRole('option').find((o) => o.querySelector('.parasol-palette-label')?.textContent === label)!
const tileOf = (label: string) => rowOf(label).querySelector<HTMLElement>('.parasol-palette-hue')

describe('CommandPalette hues', () => {
	it('draws no tiles without hues: rows look as before', async () => {
		render(CommandPalette, { open: true, actions: new ActionRegistry().register({ id: 'a', label: 'Alpha', group: 'G', icon: 'lucide:circle', run: noop }) })
		await tick()
		expect(document.querySelector('.parasol-palette-hue')).toBeNull()
		expect(rowOf('Alpha').dataset.tinted).toBeUndefined()
	})

	it("puts a row's icon on its group's hue from the map, and an action's own hue wins", async () => {
		render(CommandPalette, { open: true, actions: registry(), hues: { Document: 'teal', App: 'blue', Help: 'red' } })
		await tick()
		expect(tileOf('Publish')?.dataset.hue).toBe('teal')
		expect(tileOf('Publish')?.style.getPropertyValue('--hue-tint')).toBe('var(--parasol-hue-teal-tint)')
		expect(tileOf('Publish')?.style.getPropertyValue('--hue-text')).toBe('var(--parasol-hue-teal-text)')
		expect(tileOf('Settings')?.dataset.hue).toBe('blue')
		expect(tileOf('Keyboard shortcuts')?.dataset.hue).toBe('slate')
		// A group the map doesn't name keeps its plain icon, in a slot as wide as the tile.
		const plain = tileOf('Other thing')
		expect(plain).not.toBeNull()
		expect(plain?.dataset.hue).toBeUndefined()
	})

	it('takes a function of the group', async () => {
		render(CommandPalette, { open: true, actions: registry(), hues: (group: string) => (group === 'Misc' ? 'pink' : 'gray') })
		await tick()
		expect(tileOf('Other thing')?.dataset.hue).toBe('pink')
		expect(tileOf('Publish')?.dataset.hue).toBe('gray')
	})

	it('colours the app’s lists by group, and Recent rows keep the hue of where they live', async () => {
		localStorage.setItem('hues:palette', JSON.stringify(['doc.publish']))
		const items: Item[] = [{ id: 'view.drafts', label: 'Drafts', group: 'Go to', icon: 'lucide:file', run: noop }]
		render(CommandPalette, { open: true, actions: registry(), items, remember: 'hues:palette', hues: { Document: 'teal', 'Go to': 'violet' } })
		await tick()
		expect(tileOf('Drafts')?.dataset.hue).toBe('violet')
		const recent = screen.getAllByRole('option').filter((o) => o.dataset.id === 'lead:doc.publish')
		expect(recent).toHaveLength(1)
		expect(recent[0].querySelector<HTMLElement>('.parasol-palette-hue')?.dataset.hue).toBe('teal')
		localStorage.clear()
	})

	it("puts a search's group right after the name, and the keys after a spacer", async () => {
		render(CommandPalette, { open: true, actions: registry(), hues: { Document: 'teal' } })
		await tick()
		const field = screen.getByRole('combobox')
		await fireEvent.input(field, { target: { value: 'pub' } })
		await tick()
		const row = rowOf('Publish')
		const parts = [...row.children].map((c) => c.className.split(' ').find((n) => n.startsWith('parasol-palette-')))
		expect(parts).toEqual(['parasol-palette-hue', 'parasol-palette-label', 'parasol-palette-hint', 'parasol-palette-push', 'parasol-palette-keys'])
		expect(row.querySelector('[data-part="where"]')?.textContent).toBe('Document')
	})

	it('leaves a page’s own rows (found documents) uncoloured', async () => {
		const actions = new ActionRegistry().register({
			id: 'go.doc',
			label: 'Go to document…',
			group: 'Go to',
			icon: 'lucide:search',
			page: () => [{ id: 'd1', label: 'A post', group: 'Go to', icon: 'lucide:newspaper', run: noop }],
			run: noop,
		})
		render(CommandPalette, { open: true, actions, hues: { 'Go to': 'violet' }, at: 'go.doc' })
		await tick()
		await tick()
		await new Promise((r) => setTimeout(r, 0))
		await tick()
		expect(rowOf('A post')).toBeTruthy()
		expect(document.querySelector('.parasol-palette-hue')).toBeNull()
	})
})
