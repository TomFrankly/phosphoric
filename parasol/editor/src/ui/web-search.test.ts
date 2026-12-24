// Search the web for the selected words from the right-click menu: off unless the
// app turns it on, DuckDuckGo unless it names another engine.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import EditorMenu from './EditorMenu.svelte'
import { doc, editorWith, p } from '../testing'
import { searchLabel, WEB_SEARCH_ENGINES, WEB_SEARCH_URL, webSearchUrl } from './web-search'

afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
})

describe('the search address', () => {
	it('puts the words, encoded and on one line, where %s is', () => {
		expect(webSearchUrl(WEB_SEARCH_URL, '  café &\n  crème ')).toBe('https://duckduckgo.com/?q=caf%C3%A9%20%26%20cr%C3%A8me')
		expect(webSearchUrl('https://www.google.com/search?q=%s&hl=en', 'a b')).toBe('https://www.google.com/search?q=a%20b&hl=en')
	})
	it('at the end of a template without %s; nothing for an empty query or a template that isn’t a web address', () => {
		expect(webSearchUrl('https://example.org/search?q=', 'x')).toBe('https://example.org/search?q=x')
		expect(webSearchUrl(WEB_SEARCH_URL, '   ')).toBeNull()
		expect(webSearchUrl('javascript:alert(%s)', 'x')).toBeNull()
	})
	it('offers DuckDuckGo first, then Google and Bing', () => {
		expect(WEB_SEARCH_ENGINES.map((e) => e.label)).toEqual(['DuckDuckGo', 'Google', 'Bing'])
		expect(WEB_SEARCH_URL).toBe(WEB_SEARCH_ENGINES[0].url)
	})
	it('names the words in the item, cut short', () => {
		expect(searchLabel('whales')).toBe('Search the web for “whales”')
		expect(searchLabel('the white whale of the southern seas')).toBe('Search the web for “the white whale of the…”')
	})
})

describe('the right-click menu', () => {
	async function rightClick(webSearch: string | null) {
		const view = editorWith(doc(p('Call me <a>Ishmael<b>.')))
		render(EditorMenu, { props: { view, onblocks: () => {}, onlink: () => {}, onerror: () => {}, webSearch } })
		view.dom.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5 }))
		await tick()
		await tick()
		return document.querySelector<HTMLElement>('[data-testid="editor-menu-search-web"]')
	}

	it('has no search unless the app turns it on', async () => {
		expect(document.querySelector('[data-testid="editor-menu"]')).toBeNull()
		expect(await rightClick(null)).toBeNull()
		expect(document.querySelector('[data-testid="editor-menu-copy"]')).not.toBeNull()
	})

	it('searches for the selected words in a new tab', async () => {
		const open = vi.spyOn(window, 'open').mockReturnValue(null)
		const item = await rightClick('https://www.bing.com/search?q=%s')
		expect(item?.textContent).toContain('Search the web for “Ishmael”')
		item!.click()
		await vi.waitFor(() => expect(open).toHaveBeenCalledWith('https://www.bing.com/search?q=Ishmael', '_blank', 'noopener'))
	})
})
