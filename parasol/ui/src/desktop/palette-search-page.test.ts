// A search page with a preview column (a Search workspace, a Go to document…):
// `searchIn`'s lead-in row, `findLimit`, `pageSearched: false`, and previews whose `load` fills in
// without the arrows waiting for it.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import CommandPalette from './CommandPalette.svelte'
import { ActionRegistry, type Item, type PreviewMore } from '../actions'
import { setKitHost } from '../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })
// A frame first: an arrow key's scroll-into-view runs in the next frame, and must find the palette still there.
afterEach(async () => {
	await new Promise((r) => requestAnimationFrame(r))
	cleanup()
})

const noop = () => {}
const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await Promise.resolve()
		await tick()
	}
}
async function type(text: string) {
	await fireEvent.input(screen.getByRole('combobox'), { target: { value: text } })
	await settle()
}
const labels = () => screen.queryAllByRole('option').map((o) => o.querySelector('.parasol-palette-label')?.textContent)
const key = (k: string) => fireEvent.keyDown(screen.getByRole('combobox'), { key: k })

function hit(id: string, more?: () => PreviewMore | null | Promise<PreviewMore | null>): Item {
	return { id, label: id, group: 'Pages', preview: { title: id, where: 'Pages', text: `About ${id}`, facts: [['Found in', 'Name']], ...(more ? { load: more } : {}) }, run: noop }
}

function registry(o: { search?: (q: string) => Item[] | Promise<Item[]>; start?: Item[] } = {}) {
	return new ActionRegistry().register(
		{ id: 'view.theme', label: 'Theme', group: 'View', run: noop },
		{
			id: 'search.workspace',
			label: 'Search workspace',
			group: 'Workspace',
			icon: 'lucide:search',
			search: o.search ?? ((q) => [hit(`${q} one`), hit(`${q} two`)]),
			page: () => o.start ?? [hit('Recent page')],
			pageSearched: false,
			run: noop,
		},
	)
}

describe('searchIn: a search among the commands leads into the search page', () => {
	it('ends the list with “Search workspace for …”, which opens the page with the text carried over', async () => {
		render(CommandPalette, { open: true, actions: registry(), searchIn: 'search.workspace' })
		await settle()
		await type('the')
		expect(labels()).toEqual(['Theme', 'Search workspace for “the”'])
		await key('ArrowDown')
		await key('Enter')
		await settle()
		const field = screen.getByRole('combobox') as HTMLInputElement
		expect(field.placeholder).toBe('Search workspace')
		expect(field.value).toBe('the')
		expect(labels()).toEqual(['the one', 'the two'])
		// The words typed are bold in the found rows' names.
		expect(screen.getAllByRole('option')[0].querySelector('b')?.textContent).toBe('the')
	})
	it('is offered alone, with no heading, when nothing else matches', async () => {
		render(CommandPalette, { open: true, actions: registry(), searchIn: 'search.workspace' })
		await settle()
		await type('whale')
		expect(labels()).toEqual(['Search workspace for “whale”'])
		expect(document.querySelector('.parasol-palette-group')).toBeNull()
	})
	it('leaves the search page’s start rows out of the command search (pageSearched: false)', async () => {
		render(CommandPalette, { open: true, actions: registry(), searchIn: 'search.workspace' })
		await settle()
		await type('recent')
		expect(labels()).toEqual(['Search workspace for “recent”'])
	})
	it('shows at most findLimit finds', async () => {
		const finds = ['Tackle', 'Take Down', 'Tail Whip', 'Taunt'].map((label) => ({ id: label, label, group: 'Moves', run: noop }))
		render(CommandPalette, { open: true, actions: registry(), finds, findLimit: 3, searchIn: 'search.workspace' })
		await settle()
		await type('ta')
		expect(labels()).toEqual(['Tackle', 'Take Down', 'Tail Whip', 'Search workspace for “ta”'])
	})
})

describe('a search page’s preview column', () => {
	it('starts with the page’s rows and their preview, not “Nothing here yet”', async () => {
		render(CommandPalette, { open: true, actions: registry(), at: 'search.workspace' })
		await settle()
		expect(labels()).toEqual(['Recent page'])
		const pane = screen.getByTestId('palette-preview')
		expect(pane.querySelector('h3')?.textContent?.trim()).toBe('Recent page')
		expect(pane.querySelector('[data-part=where]')?.textContent).toBe('Pages')
	})
	it('says to type when a search page has nothing to start with', async () => {
		render(CommandPalette, { open: true, actions: registry({ start: [] }), at: 'search.workspace' })
		await settle()
		expect(document.querySelector('.parasol-palette-none')?.textContent).toBe('Type to search.')
	})
	it('draws an answer at hand in the same turn, and bolds the typed words in the text', async () => {
		render(CommandPalette, { open: true, actions: registry({ search: (q) => [hit('a', () => ({ body: `First line with ${q}\nSecond line` }))] }), at: 'search.workspace' })
		await settle()
		await type('line')
		const body = screen.getByTestId('palette-preview').querySelector('[data-part=body]')
		expect([...(body?.querySelectorAll('p') ?? [])].map((p) => p.textContent)).toEqual(['First line with line', 'Second line'])
		expect([...(body?.querySelectorAll('b') ?? [])].map((b) => b.textContent)).toEqual(['line', 'line', 'line'])
	})
	it('moves the highlight and its preview at once while a load is still coming, and fills it in after', async () => {
		const waiting = new Map<string, (v: PreviewMore) => void>()
		const slow = (id: string) => () => new Promise<PreviewMore>((r) => waiting.set(id, r))
		render(CommandPalette, { open: true, actions: registry({ search: () => [hit('a', slow('a')), hit('b', slow('b'))] }), at: 'search.workspace' })
		await settle()
		await type('x')
		const pane = screen.getByTestId('palette-preview')
		expect(pane.querySelector('h3')?.textContent?.trim()).toBe('a')
		await key('ArrowDown')
		await tick()
		// The preview follows the highlight at once, with what it has: no waiting on b's load.
		expect(pane.querySelector('h3')?.textContent?.trim()).toBe('b')
		expect(pane.querySelector('[data-part=text]')?.textContent).toBe('About b')
		expect(pane.querySelector('[data-part=body]')).toBeNull()
		waiting.get('b')!({ body: 'B’s page' })
		await settle()
		expect(pane.querySelector('[data-part=body]')?.textContent).toBe('B’s page')
		// a's answer, asked for when it was highlighted, is there when it comes back.
		waiting.get('a')!({ body: 'A’s page' })
		await settle()
		await key('ArrowUp')
		await tick()
		expect(pane.querySelector('[data-part=body]')?.textContent).toBe('A’s page')
	})
	it('asks for the rows either side ahead, in idle time', async () => {
		const asked: string[] = []
		const rows = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => hit(id, () => (asked.push(id), { body: id })))
		render(CommandPalette, { open: true, actions: registry({ search: () => rows }), at: 'search.workspace' })
		await settle()
		await type('x')
		expect(asked).toEqual(['a'])
		await new Promise((r) => setTimeout(r, 120))
		expect(asked.sort()).toEqual(['a', 'b', 'c', 'd'])
	})
})
