// The table of contents: a page's headings, the one being read
// from the scroll position, a jump that lands and focuses the heading, the side, and the ⋯ menu's
// Left / Right / Off choice, remembered.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/svelte'
import { tick } from 'svelte'
import TableOfContents from './table-of-contents.svelte'
import PageFixture from './PageFixture.test.svelte'
import MenuFixture from './MenuFixture.test.svelte'
import { currentHeading, focusHeading, headingElements, pageHeadings, sameHeadings } from './toc'
import { scrollToSettled } from './settle-scroll'
import { tocSetting, TOC_SETTING_KEY } from './setting.svelte'

afterEach(cleanup)

const page = (html: string) => {
	const el = document.createElement('div')
	el.innerHTML = html
	return el
}

describe('pageHeadings', () => {
	it('lists h1–h3 with text, in order, with depth from the highest level used', () => {
		const root = page('<h2>Goal</h2><p>x</p><h3>Where</h3><h4>Too deep</h4><h2>  Decisions \n for Monet </h2><h3></h3>')
		expect(pageHeadings(root)).toEqual([
			{ id: 'toc-0', text: 'Goal', depth: 1 },
			{ id: 'toc-1', text: 'Where', depth: 2 },
			{ id: 'toc-2', text: 'Decisions for Monet', depth: 1 },
		])
	})

	it('leaves out headings inside [data-toc-skip] and writes nothing into the page', () => {
		const root = page('<h1>Title</h1><div data-toc-skip><h2>Menu</h2></div><h2>Body</h2>')
		const before = root.innerHTML
		expect(pageHeadings(root).map((h) => h.text)).toEqual(['Title', 'Body'])
		expect(root.innerHTML).toBe(before)
		expect(headingElements(root)[1].textContent).toBe('Body')
	})

	it('is empty for a page with no headings', () => {
		expect(pageHeadings(page('<p>Just text</p>'))).toEqual([])
	})

	it('tells an edit that changed a heading from one that did not', () => {
		const a = pageHeadings(page('<h2>A</h2><h2>B</h2>'))
		expect(sameHeadings(a, pageHeadings(page('<h2>A</h2><p>new</p><h2>B</h2>')))).toBe(true)
		expect(sameHeadings(a, pageHeadings(page('<h2>A</h2><h2>Bee</h2>')))).toBe(false)
	})
})

describe('currentHeading', () => {
	it('is the last heading at or above the line', () => {
		expect(currentHeading([-500, -20, 60, 400], 88)).toBe(2)
		expect(currentHeading([-500, -20, 120, 400], 88)).toBe(1)
	})

	it('is -1 above the first heading', () => {
		expect(currentHeading([200, 900], 88)).toBe(-1)
	})
})

describe('focusHeading', () => {
	it('focuses a heading in the page without scrolling', () => {
		const root = page('<h2>Goal</h2>')
		document.body.append(root)
		const h = root.querySelector('h2')!
		focusHeading(h)
		expect(document.activeElement).toBe(h)
		expect(h.tabIndex).toBe(-1)
		root.remove()
	})

	it('puts the caret at the start of a heading in an editor', () => {
		const root = page('<div contenteditable="true" tabindex="0"><p>x</p><h2>Goal</h2></div>')
		document.body.append(root)
		const editor = root.firstElementChild as HTMLElement
		const h = root.querySelector('h2')!
		focusHeading(h)
		expect(document.activeElement).toBe(editor)
		expect(document.getSelection()?.anchorNode).toBe(h)
		expect(h.hasAttribute('tabindex')).toBe(false)
		root.remove()
	})
})

describe('scrollToSettled', () => {
	it('scrolls a pane so the target lands at the offset, and holds it there as pictures above it load', async () => {
		const callbacks: (() => void)[] = []
		const RO = globalThis.ResizeObserver
		globalThis.ResizeObserver = vi.fn(function (cb: () => void) {
			callbacks.push(cb)
			return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() }
		}) as unknown as typeof ResizeObserver
		const scroller = document.createElement('div')
		const root = document.createElement('div')
		scroller.append(root)
		document.body.append(scroller)
		scroller.getBoundingClientRect = () => ({ top: 48 }) as DOMRect
		let headingTop = 1048 // in the view
		scroller.scrollTo = ((o: ScrollToOptions) => {
			const by = (o.top ?? 0) - scroller.scrollTop
			scroller.scrollTop = o.top ?? 0
			headingTop -= by
		}) as typeof scroller.scrollTo
		const stop = scrollToSettled({ top: () => headingTop, offset: 32, root, scroller, smooth: false })
		expect(headingTop).toBe(48 + 32)
		// A picture above loads: the heading moves 600px down.
		headingTop += 600
		callbacks.forEach((cb) => cb())
		await new Promise((r) => requestAnimationFrame(() => r(null)))
		expect(headingTop).toBe(48 + 32)
		// Scrolling by hand ends the hold.
		document.body.dispatchEvent(new Event('wheel', { bubbles: true }))
		headingTop += 300
		callbacks.forEach((cb) => cb())
		await new Promise((r) => requestAnimationFrame(() => r(null)))
		expect(headingTop).toBe(48 + 32 + 300)
		stop()
		scroller.remove()
		globalThis.ResizeObserver = RO
	})
})

describe('TableOfContents', () => {
	const headings = [
		{ id: 'a', text: 'Goal', depth: 1 },
		{ id: 'b', text: 'Where it stands', depth: 2 },
		{ id: 'c', text: 'Decisions', depth: 1 },
	]

	it('draws nothing for fewer than two headings', () => {
		render(TableOfContents, { headings: headings.slice(0, 1), current: 0, onpick: () => {} })
		expect(screen.queryByRole('navigation')).toBeNull()
	})

	it('marks the current heading and picks one on click', async () => {
		const onpick = vi.fn()
		render(TableOfContents, { headings, current: 1, onpick })
		const nav = screen.getByRole('navigation', { name: 'Table of contents' })
		expect(nav).toHaveAttribute('data-side', 'left')
		const rows = screen.getAllByRole('button')
		expect(rows[1]).toHaveAttribute('aria-current', 'location')
		expect(rows[0]).not.toHaveAttribute('aria-current')
		rows[2].click()
		expect(onpick).toHaveBeenCalledWith(2)
	})

	it('sits on the right when asked', () => {
		render(TableOfContents, { headings, current: -1, side: 'right', onpick: () => {} })
		const nav = screen.getByRole('navigation')
		expect(nav).toHaveAttribute('data-side', 'right')
		expect(nav).toHaveClass('right')
	})
})

describe('PageTableOfContents', () => {
	it("lists the page's headings and follows edits", async () => {
		render(PageFixture, { html: '<h2>One</h2><p>x</p><h2>Two</h2>' })
		await tick()
		expect(screen.getAllByRole('button').map((b) => b.textContent?.trim())).toEqual(['One', 'Two'])
		const h = document.createElement('h3')
		h.textContent = 'Two and a half'
		screen.getByTestId('page').append(h)
		await waitFor(() => expect(screen.getAllByRole('button')).toHaveLength(3))
		expect(screen.getAllByRole('button')[2]).toHaveTextContent('Two and a half')
	})

	it('looks for headings again only after an edit that can change them', async () => {
		render(PageFixture, { html: '<h2>One</h2><p>typing here</p><h2>Two</h2>' })
		await tick()
		const page = screen.getByTestId('page')
		const look = vi.spyOn(page, 'querySelectorAll')
		const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))
		// Typing in a paragraph: its text node changes, a node is added beside it.
		const text = page.querySelector('p')!.firstChild as Text
		text.data = 'typing here and more'
		page.querySelector('p')!.append(document.createElement('strong'))
		await frame()
		await frame()
		expect(look).not.toHaveBeenCalled()
		// Typing in a heading.
		;(page.querySelector('h2')!.firstChild as Text).data = 'One more'
		await waitFor(() => expect(screen.getAllByRole('button')[0]).toHaveTextContent('One more'))
		// A paragraph turned into a heading (its element replaced).
		const h = document.createElement('h3')
		h.textContent = 'Three'
		page.querySelector('p')!.replaceWith(h)
		await waitFor(() => expect(screen.getAllByRole('button').map((b) => b.textContent?.trim())).toEqual(['One more', 'Three', 'Two']))
		look.mockRestore()
	})

	it('measures the page in the next frame, not while it mounts', async () => {
		const measured = vi.spyOn(Element.prototype, 'getBoundingClientRect')
		render(PageFixture, { html: '<h2>One</h2><p>x</p><h2>Two</h2>' })
		await tick()
		// The headings are listed at once; where they are waits for the frame.
		expect(screen.getAllByRole('button')).toHaveLength(2)
		expect(measured).not.toHaveBeenCalled()
		await new Promise((r) => requestAnimationFrame(() => r(null)))
		expect(measured).toHaveBeenCalled()
		measured.mockRestore()
	})

	it('jumps: scrolls its pane to the heading and focuses it', async () => {
		render(PageFixture, { html: '<h2>One</h2><p>x</p><h2>Two</h2>', side: 'right' })
		await tick()
		const scroller = screen.getByTestId('scroller')
		const scrollTo = vi.fn()
		scroller.scrollTo = scrollTo as typeof scroller.scrollTo
		const two = screen.getByTestId('page').querySelectorAll('h2')[1] as HTMLElement
		two.getBoundingClientRect = () => ({ top: 900 }) as DOMRect
		expect(screen.getByRole('navigation')).toHaveAttribute('data-side', 'right')
		screen.getAllByRole('button')[1].click()
		expect(scrollTo).toHaveBeenCalledWith({ top: 900 - 32, behavior: 'smooth' })
		expect(document.activeElement).toBe(two)
	})
})

describe('the Table of contents setting', () => {
	beforeEach(() => {
		tocSetting.placement = 'left'
	})

	it('is Left by default and remembered in this browser', async () => {
		expect(tocSetting.placement).toBe('left')
		tocSetting.placement = 'off'
		await tick()
		expect(JSON.parse(localStorage.getItem(TOC_SETTING_KEY)!)).toEqual({ placement: 'off' })
	})

	it('changes from the ⋯ menu: Left, Right and Off, the picked one checked', async () => {
		render(MenuFixture)
		await tick()
		const left = await screen.findByTestId('toc-left')
		expect(left).toHaveAttribute('aria-checked', 'true')
		const right = screen.getByTestId('toc-right')
		right.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }))
		right.click()
		await tick()
		expect(tocSetting.placement).toBe('right')
		expect(JSON.parse(localStorage.getItem(TOC_SETTING_KEY)!)).toEqual({ placement: 'right' })
		await waitFor(() => expect(screen.getByTestId('toc-right')).toHaveAttribute('aria-checked', 'true'))
	})
})
