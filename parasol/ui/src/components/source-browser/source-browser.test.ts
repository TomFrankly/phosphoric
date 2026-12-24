// SourceBrowser: a rail of sources (and Upload and Link) beside a search over a grid of results,
// a page at a time. The base of IconPicker and PicturePicker. (jsdom lays nothing out, so the grid
// is one column and never scrolls near its end.)
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import SourceBrowser from './source-browser.svelte'
import { localPages, searchNames, type BrowseSource } from '../../source-browser'

afterEach(cleanup)
beforeEach(() => localStorage.removeItem('test:source'))

type Fruit = { name: string }
const FRUIT: Fruit[] = ['apple', 'apricot', 'banana', 'cherry', 'grape'].map((name) => ({ name }))
const fruit: BrowseSource<Fruit> = { id: 'fruit', name: 'Fruit', icon: 'lucide:apple', local: true, search: localPages((q) => [{ id: 'all', items: searchNames(FRUIT, q) }], 2) }
const remote: BrowseSource<Fruit> = { id: 'far', name: 'Far away', short: 'Far', icon: 'lucide:globe', idle: 'Type to search far away', search: async (q) => ({ groups: q ? [{ id: 'r', items: [{ name: `${q} pie` }] }] : [] }) }
const tile = createRawSnippet((f: () => Fruit) => ({ render: () => `<span>${f().name}</span>` }))

const field = () => screen.getByRole<HTMLInputElement>('combobox')
const tiles = () => screen.queryAllByRole('option').map((o) => o.getAttribute('aria-label'))

function open(props: Record<string, unknown> = {}) {
	const onpick = vi.fn()
	render(SourceBrowser<Fruit>, { sources: [fruit, remote], railLabel: 'Where fruit comes from', label: 'Fruit', key: (f: Fruit) => f.name, name: (f: Fruit) => f.name, onpick, tile, autofocus: false, remember: 'test:source', ...props })
	return onpick
}

/** Pastes text where `el` is, as ⌘V would. */
const pasteText = (el: Element, text: string) =>
	fireEvent.paste(el, { clipboardData: { types: ['text/plain'], files: [], getData: (t: string) => (t === 'text/plain' ? text : '') } })

describe('SourceBrowser', () => {
	it('has a rail of sources, then Upload, and searches the chosen one', async () => {
		const onpick = open({ link: { use: () => {} }, upload: { about: 'Pictures', onfile: () => {} } })
		expect(screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'))).toEqual(['Fruit', 'Far away', 'Upload'])
		expect(screen.getByRole('tablist', { name: 'Where fruit comes from' })).toBeInTheDocument()
		// The first page (2 of 5): the rest come as the grid nears its end.
		await waitFor(() => expect(tiles()).toEqual(['apple', 'apricot']))
		await fireEvent.input(field(), { target: { value: 'ap' } })
		await waitFor(() => expect(tiles()).toEqual(['apple', 'apricot']))
		await fireEvent.keyDown(field(), { key: 'Enter' })
		expect(onpick).toHaveBeenCalledWith({ name: 'apple' }, fruit)
	})

	it('searches a remote source once typing pauses, says what it lists idle, and remembers the tab', async () => {
		open()
		await fireEvent.click(screen.getByRole('tab', { name: 'Far away' }))
		await waitFor(() => expect(screen.getByText('Type to search far away')).toBeInTheDocument())
		await fireEvent.input(field(), { target: { value: 'plum' } })
		await waitFor(() => expect(tiles()).toEqual(['plum pie']))
		expect(JSON.parse(localStorage.getItem('test:source')!)).toBe('far')
		cleanup()
		open()
		expect(screen.getByRole('tab', { name: 'Far away' })).toHaveAttribute('data-state', 'active')
	})

	it('Upload takes a pasted URL, says why one won’t do, and says how to paste on this system', async () => {
		const use = vi.fn((a: string) => (a.startsWith('https://') ? undefined : Promise.reject(new Error('Paste an image URL that starts with https://'))))
		open({ link: { use }, upload: { about: 'Supported formats: PNG', onfile: () => {} } })
		await fireEvent.click(screen.getByRole('tab', { name: 'Upload' }))
		const drop = screen.getByTestId('source-browser-drop')
		expect(drop).toHaveTextContent(/Drag a file here, or paste an image or image URL with (⌘V|Ctrl\+V)/)
		expect(screen.getByRole('button', { name: 'Choose a file…' })).toBeInTheDocument()
		await pasteText(drop, 'ftp://x')
		await waitFor(() => expect(screen.getByTestId('source-browser-upload-error')).toHaveTextContent('starts with https://'))
		await pasteText(drop, 'just words')
		await waitFor(() => expect(screen.getByTestId('source-browser-upload-error')).toHaveTextContent('Paste an image or an image URL'))
		await pasteText(drop, ' https://example.com/a.png ')
		expect(use).toHaveBeenLastCalledWith('https://example.com/a.png')
		// Pasted into the search, a URL is only text.
		cleanup()
		open({ link: { use } })
		await fireEvent.click(screen.getByRole('tab', { name: 'Fruit' }))
		await pasteText(field(), 'https://example.com/b.png')
		expect(use).not.toHaveBeenCalledWith('https://example.com/b.png')
	})

	it('Upload takes several files at once with onfiles and a rule that allows them, one otherwise', async () => {
		const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0])
		const pick = () => [new File([PNG], 'a.png', { type: 'image/png' }), new File([PNG], 'b.png', { type: 'image/png' })]
		const onfiles = vi.fn()
		open({ upload: { about: 'Pictures', rule: { kinds: ['image'], maxFiles: 10 }, onfiles } })
		await fireEvent.click(screen.getByRole('tab', { name: 'Upload' }))
		expect(screen.getByTestId('source-browser-drop')).toHaveTextContent(/Drag files here/)
		const input = screen.getByTestId<HTMLInputElement>('source-browser-file')
		expect(input.multiple).toBe(true)
		await fireEvent.change(input, { target: { files: pick() } })
		await waitFor(() => expect(onfiles).toHaveBeenCalledOnce())
		expect(onfiles.mock.calls[0][0].map((f: File) => f.name)).toEqual(['a.png', 'b.png'])
		// With onfile too, a single file goes there.
		cleanup()
		const one = vi.fn()
		const many = vi.fn()
		open({ upload: { about: 'Pictures', rule: { kinds: ['image'], maxFiles: 10 }, onfile: one, onfiles: many } })
		await fireEvent.click(screen.getByRole('tab', { name: 'Upload' }))
		await fireEvent.change(screen.getByTestId('source-browser-file'), { target: { files: pick().slice(0, 1) } })
		await waitFor(() => expect(one).toHaveBeenCalledOnce())
		expect(many).not.toHaveBeenCalled()
		// The default: one file to onfile, as before.
		cleanup()
		const onfile = vi.fn()
		open({ upload: { about: 'Pictures', onfile } })
		await fireEvent.click(screen.getByRole('tab', { name: 'Upload' }))
		expect(screen.getByRole('button', { name: 'Choose a file…' })).toBeInTheDocument()
		expect(screen.getByTestId<HTMLInputElement>('source-browser-file').multiple).toBe(false)
		await fireEvent.change(screen.getByTestId('source-browser-file'), { target: { files: pick() } })
		await waitFor(() => expect(onfile).toHaveBeenCalledOnce())
		expect(onfile.mock.calls[0][0].name).toBe('a.png')
	})

	it('draws a caption under each tile, read out as that tile\'s description and hidden itself', async () => {
		const caption = createRawSnippet((f: () => Fruit) => ({ render: () => `<span>by ${f().name} farm</span>` }))
		open({ caption })
		await waitFor(() => expect(tiles()).toEqual(['apple', 'apricot']))
		const apple = screen.getByRole('option', { name: 'apple' })
		expect(apple).toHaveAccessibleDescription('by apple farm')
		const line = document.getElementById(apple.getAttribute('aria-describedby')!)!
		expect(line).toHaveAttribute('aria-hidden', 'true')
		expect(apple).not.toContainElement(line)
	})

	it('a source clicked on the rail gets its search focused; a click from the keyboard stays on the rail', async () => {
		open()
		const far = screen.getByRole('tab', { name: 'Far away' })
		await fireEvent.click(far, { detail: 1 })
		await waitFor(() => expect(field()).toHaveFocus())
		const fruitTab = screen.getByRole('tab', { name: 'Fruit' })
		fruitTab.focus()
		await fireEvent.click(fruitTab, { detail: 0 })
		await new Promise((r) => setTimeout(r))
		expect(fruitTab).toHaveFocus()
	})

	it('has no rail for one source alone', async () => {
		cleanup()
		open({ sources: [fruit] })
		expect(screen.queryByRole('tablist')).toBeNull()
	})

	it('its scrolling list is a named Tab stop, so the keyboard can scroll it (axe scrollable-region-focusable)', async () => {
		cleanup()
		open({ sources: [fruit] })
		const list = await screen.findByRole('region', { name: 'Fruit results' })
		expect(list).toHaveAttribute('tabindex', '0')
		expect(list).toHaveClass('parasol-source-list')
	})
})
