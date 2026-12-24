// The link card: when it shows and goes (link-hover.ts), and what it holds (LinkHoverCard.svelte).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { TextSelection } from 'prosemirror-state'
import { doc, editorWith, link, p } from '../testing'
import LinkHoverCard from './LinkHoverCard.svelte'
import { HIDE_AFTER, linkHover, SHOW_AFTER, type HoveredLink } from './link-hover'
import { openLinkWith, type LinkOpener } from '../extensions/link'

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }))
afterEach(() => {
	vi.useRealTimers()
	cleanup()
})

function page() {
	const view = editorWith(doc(p('See ', link('https://example.org/a', 'the docs'), ' now'), p('<>')))
	const anchor = view.dom.querySelector('a')!
	let shown: HoveredLink | null = null
	const hover = linkHover(view, (l) => (shown = l))
	const now = () => shown as HoveredLink | null
	return { view, anchor, hover, now }
}
const over = (el: Element) => el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
const out = (el: Element, to: Element | null = document.body) => el.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: to }))

describe('when the link card shows', () => {
	it('400ms after the pointer comes to rest on a link, with its address and range', () => {
		const { anchor, now } = page()
		over(anchor)
		vi.advanceTimersByTime(SHOW_AFTER - 1)
		expect(now()).toBeNull()
		vi.advanceTimersByTime(1)
		expect(now()).toMatchObject({ anchor, href: 'https://example.org/a', from: 5, to: 13 })
	})

	it('not when the pointer passes over the link before then', () => {
		const { anchor, now } = page()
		over(anchor)
		vi.advanceTimersByTime(200)
		out(anchor)
		vi.advanceTimersByTime(SHOW_AFTER)
		expect(now()).toBeNull()
	})

	it('goes 200ms after the pointer leaves the link, unless it comes onto the card', () => {
		const { anchor, hover, now } = page()
		over(anchor)
		vi.advanceTimersByTime(SHOW_AFTER)
		out(anchor)
		vi.advanceTimersByTime(HIDE_AFTER - 50)
		hover.enter()
		vi.advanceTimersByTime(HIDE_AFTER)
		expect(now()).not.toBeNull()
		hover.leave()
		vi.advanceTimersByTime(HIDE_AFTER - 1)
		expect(now()).not.toBeNull()
		vi.advanceTimersByTime(1)
		expect(now()).toBeNull()
	})

	it('not for the link the caret is in (the format bar shows that one)', () => {
		const { view, anchor, now } = page()
		view.focus()
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 7)))
		expect(view.hasFocus()).toBe(true)
		over(anchor)
		vi.advanceTimersByTime(SHOW_AFTER)
		expect(now()).toBeNull()
	})

	it('gone when the page is typed in or pressed', () => {
		const { view, anchor, now } = page()
		over(anchor)
		vi.advanceTimersByTime(SHOW_AFTER)
		view.dom.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))
		expect(now()).toBeNull()
	})
})

describe('the card', () => {
	async function shown(props: Record<string, unknown> = {}) {
		const view = editorWith(doc(p('See ', link('https://example.org/a', 'the docs'), ' now'), p('<>')))
		const onedit = vi.fn()
		const result = render(LinkHoverCard, { props: { view, onedit, onerror: () => {}, ...props } })
		over(view.dom.querySelector('a')!)
		vi.advanceTimersByTime(SHOW_AFTER)
		await tick()
		return { view, onedit, result }
	}
	const card = () => document.querySelector('[data-testid=link-hover-card]')

	it('holds the address, Copy link and Edit link', async () => {
		await shown()
		expect(card()).not.toBeNull()
		expect(document.querySelector('[data-testid=link-hover-address]')?.textContent).toBe('example.org/a')
		expect(document.querySelector('[data-testid=link-hover-address]')?.getAttribute('title')).toBeNull()
		expect(document.querySelector('[data-testid=link-hover-copy]')).not.toBeNull()
		expect(document.querySelector('[data-testid=link-hover-edit]')).not.toBeNull()
	})

	it('Edit link selects the link and opens the link field', async () => {
		const { view, onedit } = await shown()
		await fireEvent.click(document.querySelector('[data-testid=link-hover-edit]')!)
		expect([view.state.selection.from, view.state.selection.to]).toEqual([5, 13])
		expect(onedit).toHaveBeenCalledOnce()
		await tick()
		expect(card()).toBeNull()
	})

	it('Copy link puts the address on the clipboard', async () => {
		const writeText = vi.fn(() => Promise.resolve())
		Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
		await shown()
		await fireEvent.click(document.querySelector('[data-testid=link-hover-copy]')!)
		expect(writeText).toHaveBeenCalledWith('https://example.org/a')
	})

	it('a read-only page’s card has no Edit link; none shows while the format bar does', async () => {
		await shown({ readOnly: true })
		expect(document.querySelector('[data-testid=link-hover-edit]')).toBeNull()
		cleanup()
		await shown({ hidden: true })
		expect(card()).toBeNull()
	})
})

describe('Open in new tab (linkOpener)', () => {
	async function shownWith(href: string, opener: LinkOpener | undefined) {
		const view = editorWith(doc(p('See ', link(href, 'the post'), ' now'), p('<>')), { editor: { linkOpener: opener } })
		render(LinkHoverCard, { props: { view, opener, onedit: () => {}, onerror: () => {} } })
		over(view.dom.querySelector('a')!)
		vi.advanceTimersByTime(SHOW_AFTER)
		await tick()
		return view
	}
	const openButton = () => document.querySelector<HTMLElement>('[data-testid=link-hover-open]')
	const ownPages = () => ({ canOpen: vi.fn((h: string) => h.startsWith('/')), open: vi.fn() })

	it('shows for a link the app opens, and opens it in the app’s new tab', async () => {
		const opener = ownPages()
		await shownWith('/wasting-time/', opener)
		expect(openButton()?.getAttribute('aria-label')).toBe('Open in new tab')
		await fireEvent.click(openButton()!)
		expect(opener.open).toHaveBeenCalledWith('/wasting-time/', { newTab: true })
		await tick()
		expect(document.querySelector('[data-testid=link-hover-card]')).toBeNull()
	})

	it('not for a link the app doesn’t open, nor without an opener', async () => {
		await shownWith('https://example.org/a', ownPages())
		expect(openButton()).toBeNull()
		cleanup()
		await shownWith('/wasting-time/', undefined)
		expect(openButton()).toBeNull()
	})

	it('the address opens one of the app’s pages in the app (⌘ in its new tab), not a second window', async () => {
		const opener = ownPages()
		await shownWith('/wasting-time/', opener)
		const address = () => document.querySelector<HTMLElement>('[data-testid=link-hover-address]')!
		const click = (init: MouseEventInit = {}) => {
			const e = new MouseEvent('click', { bubbles: true, cancelable: true, ...init })
			address().dispatchEvent(e)
			return e
		}
		expect(click().defaultPrevented).toBe(true)
		expect(opener.open).toHaveBeenLastCalledWith('/wasting-time/', { newTab: false })
		cleanup()
		await shownWith('/wasting-time/', opener)
		expect(click({ metaKey: true }).defaultPrevented).toBe(true)
		expect(opener.open).toHaveBeenLastCalledWith('/wasting-time/', { newTab: true })
		cleanup()
		// Another address is left to the browser's new tab.
		await shownWith('https://example.org/a', opener)
		expect(click().defaultPrevented).toBe(false)
		expect(opener.open).toHaveBeenCalledTimes(2)
	})

	it('waits for an opener that answers later', async () => {
		let answer!: (yes: boolean) => void
		const opener = { canOpen: () => new Promise<boolean>((r) => (answer = r)), open: vi.fn() }
		await shownWith('/wasting-time/', opener)
		expect(openButton()).toBeNull()
		answer(true)
		await Promise.resolve()
		await tick()
		expect(openButton()).not.toBeNull()
	})

	it('⌘-click opens the app’s link in its new tab, not the browser’s, and leaves the caret', async () => {
		const opener = ownPages()
		const open = vi.spyOn(window, 'open').mockReturnValue(null)
		const view = editorWith(doc(p('See ', link('/wasting-time/', 'the post'), ' now'), p('<>')), { editor: { linkOpener: opener } })
		const before = view.state.selection.from
		const a = view.dom.querySelector('a')!
		// handleClick as ProseMirror calls it, with the link as the event's target.
		const at = (init: MouseEventInit) => {
			const e = new MouseEvent('click', { bubbles: true, cancelable: true, ...init })
			Object.defineProperty(e, 'target', { value: a })
			return view.someProp('handleClick', (f) => f(view, 6, e))
		}
		expect(at({ metaKey: true })).toBe(true)
		expect(opener.open).toHaveBeenCalledWith('/wasting-time/', { newTab: true })
		expect(open).not.toHaveBeenCalled()
		expect(view.state.selection.from).toBe(before)
		expect(at({ ctrlKey: true })).toBe(true)
		expect(opener.open).toHaveBeenCalledTimes(2)
		// A plain click still puts the caret in it.
		expect(at({})).toBeFalsy()
		expect(opener.open).toHaveBeenCalledTimes(2)
		open.mockRestore()
	})

	it('a ⌘-press on a link takes the mousedown, so the caret stays put, and opens on the click', () => {
		const opener = ownPages()
		const view = editorWith(doc(p('See ', link('/wasting-time/', 'the post'), ' now'), p('<>')), { editor: { linkOpener: opener } })
		const a = view.dom.querySelector('a')!
		const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, metaKey: true })
		a.dispatchEvent(down)
		expect(down.defaultPrevented).toBe(true)
		expect(opener.open).not.toHaveBeenCalled()
		const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, metaKey: true })
		a.dispatchEvent(click)
		expect(click.defaultPrevented).toBe(true)
		expect(opener.open).toHaveBeenCalledWith('/wasting-time/', { newTab: true })
		// A plain press is ProseMirror's, as before.
		const plain = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 })
		a.dispatchEvent(plain)
		expect(plain.defaultPrevented).toBe(false)
	})

	it('⌘-click on a link the app doesn’t open still opens a browser tab', () => {
		const opener = ownPages()
		const open = vi.spyOn(window, 'open').mockReturnValue(null)
		const view = editorWith(doc(p('See ', link('https://example.org/a', 'the docs'), ' now'), p('<>')), { editor: { linkOpener: opener } })
		const e = new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true })
		Object.defineProperty(e, 'target', { value: view.dom.querySelector('a') })
		expect(view.someProp('handleClick', (f) => f(view, 6, e))).toBe(true)
		expect(open).toHaveBeenCalledWith('https://example.org/a', '_blank', 'noopener')
		expect(opener.open).not.toHaveBeenCalled()
		open.mockRestore()
	})

	it('Alt+Enter in an app’s link opens it in the app’s new tab', () => {
		const opener = ownPages()
		const view = editorWith(doc(p('See ', link('/wasting-time/', 'the p<>ost'), ' now')), { editor: { linkOpener: opener } })
		expect(openLinkWith(() => opener)(view.state, view.dispatch)).toBe(true)
		expect(opener.open).toHaveBeenCalledWith('/wasting-time/', { newTab: true })
	})
})

describe('the link field', () => {
	it('opens on an existing link with its whole address selected, so typing replaces it', async () => {
		const { default: LinkField } = await import('./LinkField.svelte')
		render(LinkField, { props: { value: 'https://example.org/a', onapply: () => {}, oncancel: () => {} } })
		const field = document.querySelector<HTMLInputElement>('[data-testid=link-field]')!
		expect(document.activeElement).toBe(field)
		expect([field.selectionStart, field.selectionEnd]).toEqual([0, 'https://example.org/a'.length])
	})
})
