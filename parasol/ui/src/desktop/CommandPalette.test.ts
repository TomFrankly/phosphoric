// The command palette's fuzzy search, bold matched letters and quiet loading row (flourish 108).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import CommandPalette from './CommandPalette.svelte'
import { RESULTS_DELAY_MS } from '../announce'
import { searchWork } from '../palette-search'
import { ActionRegistry, type Item } from '../actions'
import { setKitHost } from '../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })

afterEach(() => {
	cleanup()
	document.querySelectorAll('[data-parasol-announcer]').forEach((e) => e.remove())
	vi.useRealTimers()
})

const noop = () => {}
const registry = () =>
	new ActionRegistry().register(
		{ id: 'flow.move', label: 'Move to flow', group: 'Flow', run: noop },
		{ id: 'view.captions', label: 'Hide captions', group: 'View', run: noop },
		{ id: 'view.history', label: 'Show history', group: 'View', run: noop },
	)

async function type(text: string) {
	const field = screen.getByRole('combobox')
	await fireEvent.input(field, { target: { value: text } })
	await tick()
}

describe('CommandPalette search', () => {
	it('finds a command by its letters in order and bolds them', async () => {
		render(CommandPalette, { open: true, actions: registry() })
		await tick()
		await type('mvf')
		const options = screen.getAllByRole('option')
		expect(options.map((o) => o.querySelector('.parasol-palette-label')?.textContent)).toEqual(['Move to flow'])
		expect([...options[0].querySelectorAll('b')].map((b) => b.textContent)).toEqual(['M', 'v', 'f'])
		// The option is still named by its whole label.
		expect(options[0].querySelector('.parasol-palette-label')?.textContent).toBe('Move to flow')
	})
	it('says how many it found, none included', async () => {
		const said = () => document.querySelector('[data-parasol-announcer="polite"]')?.textContent
		render(CommandPalette, { open: true, actions: registry() })
		await tick()
		await type('mvf')
		await vi.waitFor(() => expect(said()).toBe('1 result'), { timeout: RESULTS_DELAY_MS * 4 })
		await type('zzzz')
		await vi.waitFor(() => expect(said()).toBe('No results'), { timeout: RESULTS_DELAY_MS * 4 })
	})
	it('bolds a plain match too', async () => {
		render(CommandPalette, { open: true, actions: registry() })
		await tick()
		await type('his')
		const options = screen.getAllByRole('option')
		expect(options).toHaveLength(1)
		expect(options[0].querySelector('b')?.textContent).toBe('his')
	})
	it('lets go of what the search kept for its lists once it closes', async () => {
		const finds: Item[] = Array.from({ length: 200 }, (_, i) => ({ id: `doc${i}`, label: `Alaska note ${i}`, run: noop }))
		const actions = registry()
		const { rerender } = render(CommandPalette, { open: true, actions, finds })
		await tick()
		const opened = searchWork.prepared
		await type('ala')
		expect(searchWork.prepared - opened).toBeGreaterThanOrEqual(finds.length)
		const typed = searchWork.prepared
		await type('alas')
		expect(searchWork.prepared - typed).toBeLessThan(finds.length)
		await rerender({ open: false, actions, finds })
		const closed = searchWork.prepared
		await rerender({ open: true, actions, finds })
		await tick()
		await type('ala')
		expect(searchWork.prepared - closed).toBeGreaterThanOrEqual(finds.length)
	})
})

describe('CommandPalette ranking', () => {
	const rows = () =>
		new ActionRegistry().register(
			{ id: 'settings.writing', label: 'Writing settings', group: 'Settings', searchLast: true, run: noop },
			{ id: 'doc.new', label: 'New document', group: 'Document', run: noop },
			{ id: 'doc.newProject', label: 'New project', group: 'Document', run: noop },
			{ id: 'view.words', label: 'Word count', group: 'View', run: noop },
		)
	const shown = () => screen.getAllByRole('option').map((o) => o.querySelector('.parasol-palette-label')?.textContent)
	afterEach(() => localStorage.clear())
	it('puts rows that match as well in order of use, from the counts it remembers', async () => {
		localStorage.setItem('test:palette:uses', JSON.stringify({ 'doc.newProject': 4 }))
		render(CommandPalette, { open: true, actions: rows(), remember: 'test:palette' })
		await tick()
		await type('new')
		expect(shown()).toEqual(['New project', 'New document'])
	})
	it('puts a Settings page after the things you can run', async () => {
		render(CommandPalette, { open: true, actions: rows() })
		await tick()
		await type('w')
		expect(shown()).toEqual(['Word count', 'Writing settings'])
	})
})

describe('CommandPalette suggested', () => {
	const KEY = 'test:palette'
	afterEach(() => localStorage.clear())
	it('leads under Suggested with nothing typed, before Recent, which leaves them out', async () => {
		localStorage.setItem(KEY, JSON.stringify(['view.history', 'flow.move']))
		render(CommandPalette, { open: true, actions: registry(), remember: KEY, suggested: ['flow.move', 'view.captions'] })
		await tick()
		expect(screen.getByText('Suggested')).toBeTruthy()
		const labels = screen.getAllByRole('option').map((o) => o.querySelector('.parasol-palette-label')?.textContent)
		expect(labels.slice(0, 3)).toEqual(['Move to flow', 'Hide captions', 'Show history'])
		// Under Suggested and in the list of every command, not under Recent as well.
		expect(labels.filter((l) => l === 'Move to flow')).toHaveLength(2)
	})
	it('comes first in a search among rows that match as well', async () => {
		localStorage.setItem(`${KEY}:uses`, JSON.stringify({ 'view.history': 9 }))
		render(CommandPalette, { open: true, actions: registry(), remember: KEY, suggested: ['view.captions'] })
		await tick()
		await type('h')
		const labels = screen.getAllByRole('option').map((o) => o.querySelector('.parasol-palette-label')?.textContent)
		expect(labels.indexOf('Hide captions')).toBeLessThan(labels.indexOf('Show history'))
	})
})

describe('CommandPalette loading row', () => {
	it('says Searching… while a slow search page answers, not "Nothing matches"', async () => {
		vi.useFakeTimers()
		let answer: (items: Item[]) => void = noop
		const actions = new ActionRegistry().register({
			id: 'doc.search',
			label: 'Search documents',
			run: noop,
			search: () => new Promise<Item[]>((resolve) => (answer = resolve)),
		})
		render(CommandPalette, { open: true, actions, at: 'doc.search' })
		await vi.runAllTimersAsync()
		await type('onb')
		await vi.advanceTimersByTimeAsync(100)
		expect(screen.queryByRole('status')).toBeNull()
		expect(screen.queryByText(/Nothing matches/)).toBeNull()
		await vi.advanceTimersByTimeAsync(300)
		expect(screen.getByRole('status').textContent).toContain('Searching…')
		answer([{ id: 'a', label: 'Onboarding notes', run: noop }])
		await vi.advanceTimersByTimeAsync(0)
		await tick()
		expect(screen.queryByRole('status')).toBeNull()
		expect(screen.getAllByRole('option').map((o) => o.textContent?.trim())).toEqual(['Onboarding notes'])
	})
	it('says Loading… while a provided list is slow, and nothing for a quick one', async () => {
		vi.useFakeTimers()
		let give: (items: Item[]) => void = noop
		const actions = registry()
		actions.provide('tasks', () => new Promise<Item[]>((resolve) => (give = resolve)))
		render(CommandPalette, { open: true, actions })
		await vi.advanceTimersByTimeAsync(350)
		expect(screen.getByRole('status').textContent).toContain('Loading…')
		give([{ id: 't1', label: 'Write the docs', run: noop }])
		await vi.advanceTimersByTimeAsync(0)
		await tick()
		expect(screen.queryByRole('status')).toBeNull()
		expect(screen.getByText('Write the docs')).toBeTruthy()
	})
})

describe('CommandPalette Frequently used', () => {
	const KEY = 'test:palette'
	afterEach(() => {
		localStorage.removeItem(KEY)
		localStorage.removeItem(`${KEY}:uses`)
	})
	const leadRows = () => {
		const heading = screen.getByText(/^(Frequently used|Recent)$/)
		return { heading: heading.textContent, rows: screen.getAllByRole('option').slice(0, 3).map((o) => o.querySelector('.parasol-palette-label')?.textContent) }
	}

	it('leads with the ones run most often, a tie going to the later one', async () => {
		localStorage.setItem(KEY, JSON.stringify(['view.captions', 'view.history', 'flow.move']))
		localStorage.setItem(`${KEY}:uses`, JSON.stringify({ 'flow.move': 5, 'view.captions': 2, 'view.history': 2 }))
		render(CommandPalette, { open: true, actions: registry(), remember: KEY, leadWith: 'used' })
		await tick()
		expect(leadRows()).toEqual({ heading: 'Frequently used', rows: ['Move to flow', 'Hide captions', 'Show history'] })
	})

	it('Recent stays the default, and a run counts toward both', async () => {
		localStorage.setItem(`${KEY}:uses`, JSON.stringify({ 'flow.move': 5 }))
		render(CommandPalette, { open: true, actions: registry(), remember: KEY })
		await tick()
		expect(screen.queryByText('Frequently used')).toBeNull()
		await fireEvent.click(screen.getAllByRole('option').find((o) => o.textContent?.includes('Show history'))!)
		expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(['view.history'])
		expect(JSON.parse(localStorage.getItem(`${KEY}:uses`)!)).toEqual({ 'flow.move': 5, 'view.history': 1 })
	})
})

describe('CommandPalette focus', () => {
	it('focuses its field in the same turn it opens, so a key typed straight after ⌘K lands in it', async () => {
		const { rerender } = render(CommandPalette, { open: false, actions: registry() })
		await rerender({ open: true, actions: registry() })
		// After the update's own flush, before any timer or frame has run.
		await tick()
		expect(document.activeElement).toBe(screen.getByRole('combobox'))
	})
	describe('on close', () => {
		/** A button outside the palette, focused, as the thing that had focus when ⌘K was pressed. */
		const opener = () => {
			const button = document.createElement('button')
			button.textContent = 'Opener'
			document.body.append(button)
			button.focus()
			return button
		}
		/** The palette leaves a frame after it closes; focus comes back then. */
		const settle = async () => {
			for (let i = 0; i < 4; i++) {
				await new Promise((r) => requestAnimationFrame(() => r(null)))
				await tick()
			}
		}
		afterEach(() => document.body.replaceChildren())
		it('gives focus back to what had it when it opened', async () => {
			const button = opener()
			const { rerender } = render(CommandPalette, { open: false, actions: registry() })
			await rerender({ open: true, actions: registry() })
			await tick()
			expect(document.activeElement).toBe(screen.getByRole('combobox'))
			await rerender({ open: false, actions: registry() })
			await settle()
			expect(document.activeElement).toBe(button)
		})
		it('after Escape too', async () => {
			const button = opener()
			const { rerender } = render(CommandPalette, { open: false, actions: registry() })
			await rerender({ open: true, actions: registry() })
			await tick()
			await fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' })
			await settle()
			expect(screen.queryByRole('dialog')).toBeNull()
			expect(document.activeElement).toBe(button)
		})
		it('leaves focus alone when that element has left the page', async () => {
			const button = opener()
			const { rerender } = render(CommandPalette, { open: false, actions: registry() })
			await rerender({ open: true, actions: registry() })
			await tick()
			button.remove()
			await rerender({ open: false, actions: registry() })
			await settle()
			expect(document.activeElement === document.body || document.activeElement === null).toBe(true)
		})
		it('leaves focus where a command put it', async () => {
			opener()
			const elsewhere = document.createElement('input')
			document.body.append(elsewhere)
			const actions = new ActionRegistry().register({ id: 'go', label: 'Go somewhere', run: () => elsewhere.focus() })
			const { rerender } = render(CommandPalette, { open: false, actions })
			await rerender({ open: true, actions })
			await tick()
			await fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })
			await settle()
			expect(document.activeElement).toBe(elsewhere)
		})
	})
})

describe('CommandPalette container', () => {
	const frame = () => {
		const el = document.createElement('div')
		document.body.append(el)
		return el
	}
	afterEach(() => document.body.replaceChildren())
	it('covers the window by default', async () => {
		const el = frame()
		render(CommandPalette, { open: true, actions: registry() })
		await tick()
		const dialog = screen.getByRole('dialog')
		expect(el.contains(dialog)).toBe(false)
		expect(dialog.hasAttribute('data-contained')).toBe(false)
	})
	it('draws its scrim and panel inside the element it is given', async () => {
		const el = frame()
		render(CommandPalette, { open: true, actions: registry(), container: el })
		await tick()
		const dialog = screen.getByRole('dialog')
		expect(el.contains(dialog)).toBe(true)
		expect(dialog.hasAttribute('data-contained')).toBe(true)
		expect(el.querySelector('.parasol-palette-scrim[data-contained]')).not.toBeNull()
		expect(document.activeElement).toBe(screen.getByRole('combobox'))
	})
	it("with 'parent', inside the element it is placed in", async () => {
		const el = frame()
		render(CommandPalette, { target: el, props: { open: true, actions: registry(), container: 'parent' } })
		await tick()
		const dialog = screen.getByRole('dialog')
		expect(el.contains(dialog)).toBe(true)
		expect(dialog.hasAttribute('data-contained')).toBe(true)
	})
})

describe('CommandPalette query', () => {
	const field = () => screen.getByRole('combobox') as HTMLInputElement
	it('opens with the handed text in the field, searched as if typed', async () => {
		render(CommandPalette, { open: false, actions: registry(), query: 'hist' })
		await tick()
		await tick()
		expect(field().value).toBe('hist')
		expect(screen.getAllByRole('option').map((o) => o.querySelector('.parasol-palette-label')?.textContent)).toEqual(['Show history'])
	})
	it('with `at`, puts the text in that page’s field once it is showing, and the page searches it', async () => {
		vi.useFakeTimers()
		const asked: string[] = []
		const actions = new ActionRegistry().register({
			id: 'doc.search',
			label: 'Go to document…',
			run: noop,
			page: async () => [{ id: 'r', label: 'Recent one', run: noop }],
			search: async (q) => (asked.push(q), [{ id: 'a', label: `Found ${q}`, run: noop }]),
		})
		render(CommandPalette, { open: false, actions, at: 'doc.search', query: 'onboarding' })
		await vi.runAllTimersAsync()
		await tick()
		expect(field().placeholder).toBe('Go to document…')
		expect(field().value).toBe('onboarding')
		expect(asked).toEqual(['onboarding'])
		expect(screen.getAllByRole('option').map((o) => o.textContent?.trim())).toEqual(['Found onboarding'])
	})
	it('empty text is nothing to hand in: the palette stays closed', async () => {
		render(CommandPalette, { open: false, actions: registry(), query: '' })
		await tick()
		await tick()
		expect(screen.queryByRole('dialog')).toBeNull()
	})
	it('without it, opens empty as before', async () => {
		render(CommandPalette, { open: true, actions: registry() })
		await tick()
		expect(field().value).toBe('')
	})
})

describe('CommandPalette preview pane', () => {
	it('shows when a search page’s answer has previews, though its first rows have none', async () => {
		vi.useFakeTimers()
		const actions = new ActionRegistry().register({
			id: 'doc.search',
			label: 'Go to document…',
			run: noop,
			page: async () => [{ id: 'r', label: 'Recent one', run: noop }],
			search: async () => [{ id: 'a', label: 'Found', run: noop, preview: { title: 'Found', text: 'The body' } }],
		})
		render(CommandPalette, { open: true, actions, at: 'doc.search' })
		await vi.runAllTimersAsync()
		await tick()
		expect(document.querySelector('.parasol-palette-preview')).toBeNull()
		await type('fo')
		await vi.runAllTimersAsync()
		await tick()
		expect(document.querySelector('.parasol-palette-preview')).not.toBeNull()
	})
})

describe('CommandPalette prepare', () => {
	it('tells an action when the highlight comes to it, once each time', async () => {
		const prepared: string[] = []
		const actions = new ActionRegistry().register(
			{ id: 'a.one', label: 'Alpha', run: noop, prepare: () => prepared.push('one') },
			{ id: 'a.two', label: 'Beta', run: noop },
			{ id: 'a.three', label: 'Gamma', run: noop, prepare: () => prepared.push('three') },
		)
		render(CommandPalette, { open: true, actions })
		await tick()
		expect(prepared).toEqual(['one'])
		const field = screen.getByRole('combobox')
		await fireEvent.keyDown(field, { key: 'ArrowDown' })
		await tick()
		expect(prepared).toEqual(['one'])
		await fireEvent.keyDown(field, { key: 'ArrowDown' })
		await tick()
		expect(prepared).toEqual(['one', 'three'])
		// Typing that keeps the same row highlighted doesn't ask again; coming back to it does.
		await type('gam')
		expect(prepared).toEqual(['one', 'three'])
		await type('alp')
		expect(prepared).toEqual(['one', 'three', 'one'])
	})
})
