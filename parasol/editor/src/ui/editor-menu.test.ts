// The editor's right-click menu leaves Shift- and Alt-right-clicks to the browser, so its spelling
// suggestions can be reached.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import EditorMenu from './EditorMenu.svelte'
import { wantsNativeMenu } from './context-target'
import { doc, editorWith, link, p } from '../testing'
import type { LinkOpener } from '../extensions/link'

afterEach(cleanup)

function rightClick(target: Element, init: MouseEventInit = {}) {
	const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 5, clientY: 5, ...init })
	target.dispatchEvent(event)
	return event
}

describe('right-click in the page', () => {
	it('Shift or Alt is the browser’s menu; Control (a Mac right-click) and none are the editor’s', () => {
		expect(wantsNativeMenu({ shiftKey: true, altKey: false })).toBe(true)
		expect(wantsNativeMenu({ shiftKey: false, altKey: true })).toBe(true)
		expect(wantsNativeMenu({ shiftKey: false, altKey: false })).toBe(false)
	})

	it('a plain right-click opens the editor’s menu; with Shift or Alt the browser’s menu is left to open', () => {
		const view = editorWith(doc(p('a mispeled word<>')))
		render(EditorMenu, { props: { view, onblocks: () => {}, onlink: () => {}, onerror: () => {} } })
		expect(rightClick(view.dom).defaultPrevented).toBe(true)
		expect(rightClick(view.dom, { shiftKey: true }).defaultPrevented).toBe(false)
		expect(rightClick(view.dom, { altKey: true }).defaultPrevented).toBe(false)
		expect(rightClick(view.dom, { ctrlKey: true }).defaultPrevented).toBe(true)
	})
})

describe('Open link', () => {
	async function openLinkOn(href: string, opener?: LinkOpener) {
		const view = editorWith(doc(p('See ', link(href, 'the p<>ost'), ' now')))
		render(EditorMenu, { props: { view, onblocks: () => {}, onlink: () => {}, onerror: () => {}, opener } })
		rightClick(view.dom.querySelector('a')!)
		await tick()
		const item = document.querySelector<HTMLElement>('[data-testid=editor-menu-open-link]')!
		item.focus()
		await fireEvent.keyDown(item, { key: 'Enter' })
		// The action waits for the menu to close and leave (frames in jsdom).
		await vi.waitFor(() => expect(document.querySelector('[data-testid=editor-menu]')).toBeNull())
		await new Promise((r) => setTimeout(r, 50))
	}

	it('opens one of the app’s own pages in the app’s new tab, not a browser window', async () => {
		const web = vi.spyOn(window, 'open').mockImplementation(() => null)
		const opener = { canOpen: (h: string) => h.startsWith('/'), open: vi.fn<LinkOpener['open']>() }
		await openLinkOn('/wasting-time/', opener)
		expect(opener.open).toHaveBeenCalledWith('/wasting-time/', { newTab: true })
		expect(web).not.toHaveBeenCalled()
		web.mockRestore()
	})

	it('opens any other address in a browser tab', async () => {
		const web = vi.spyOn(window, 'open').mockImplementation(() => null)
		const opener = { canOpen: (h: string) => h.startsWith('/'), open: vi.fn<LinkOpener['open']>() }
		await openLinkOn('https://example.org/a', opener)
		expect(opener.open).not.toHaveBeenCalled()
		expect(web).toHaveBeenCalledWith('https://example.org/a', '_blank', 'noopener')
		web.mockRestore()
	})
})
