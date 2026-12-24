/** TreeList: a long sidebar tree drawn as flat rows, only those near the screen. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './TreeListFixture.test.svelte'
import type { TreeDropZone } from './sidebar-tree'

class StubObserver {
	observe() {}
	unobserve() {}
	disconnect() {}
}

beforeEach(() => {
	vi.stubGlobal('ResizeObserver', StubObserver)
	vi.stubGlobal('IntersectionObserver', StubObserver)
})

afterEach(() => {
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
	cleanup()
	document.body.innerHTML = ''
})

/** Lets the focus microtask and the redraw after it run. */
const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await Promise.resolve()
		await tick()
	}
}
/** jsdom lays nothing out: the walk's "rows that show" are the rows in the page. */
const shown = () => vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
/** Rows drawn, the list's and the two around it (Search and Trash). */
const drawn = () => document.querySelectorAll('[data-tree-node]').length
const row = (key: string) => document.querySelector<HTMLElement>(`[data-tree-node="${key}"]`)
const scrollTo = async (top: number) => {
	const sc = screen.getByTestId('scroller')
	sc.scrollTop = top
	await fireEvent.scroll(sc)
	await settle()
}

describe('TreeList', () => {
	it('draws every row under the threshold, as flat rows with their ARIA place', async () => {
		render(Fixture, { count: 40, open: ['f1'] })
		await settle()
		expect(drawn()).toBe(43 + 2)
		expect(document.querySelector('.parasol-tree-gap')).toBeNull()
		const li = row('f1-2')!.closest('li')!
		expect([li.getAttribute('aria-level'), li.getAttribute('aria-posinset'), li.getAttribute('aria-setsize')]).toEqual(['2', '3', '3'])
		const top = row('f39')!.closest('li')!
		expect([top.getAttribute('aria-level'), top.getAttribute('aria-posinset'), top.getAttribute('aria-setsize')]).toEqual(['1', '40', '40'])
		// No nested lists: a row's rows follow it.
		expect(row('f1')!.closest('li')!.querySelector('ul')).toBeNull()
		expect(row('f1')!.getAttribute('aria-expanded')).toBe('true')
	})

	it('over the threshold draws only the rows near the view, and the ends', async () => {
		render(Fixture, { count: 3000 })
		await settle()
		expect(drawn()).toBeLessThan(120)
		expect(row('f0')).not.toBeNull()
		expect(row('f2999')).not.toBeNull()
		expect(row('f1500')).toBeNull()
		await scrollTo(1500 * 32)
		expect(row('f1500')).not.toBeNull()
		expect(row('f40')).toBeNull()
		expect(drawn()).toBeLessThan(120)
	})

	it('keeps the focused row drawn when the view scrolls away from it', async () => {
		render(Fixture, { count: 3000 })
		await settle()
		row('f5')!.focus()
		await settle()
		await scrollTo(2000 * 32)
		expect(row('f2000')).not.toBeNull()
		expect(row('f5')).not.toBeNull()
		expect(document.activeElement).toBe(row('f5'))
		// ↓ goes on from it, to a row that wasn't drawn.
		await fireEvent.keyDown(row('f5')!, { key: 'ArrowDown' })
		await settle()
		expect(document.activeElement).toBe(row('f6'))
	})

	it('reveal draws, scrolls to and focuses a row that was not drawn', async () => {
		const { component } = render(Fixture, { count: 3000 })
		await settle()
		expect(row('f2400')).toBeNull()
		const ok = await component.reveal('f2400', true)
		await settle()
		expect(ok).toBe(true)
		expect(document.activeElement).toBe(row('f2400'))
		// A row inside a closed one isn't showing.
		expect(await component.reveal('f3-1')).toBe(false)
	})

	it('→ opens a row and steps into it, ← steps out and closes it', async () => {
		render(Fixture, { count: 3000 })
		await settle()
		row('f2')!.focus()
		await fireEvent.keyDown(row('f2')!, { key: 'ArrowRight' })
		await settle()
		expect(row('f2')!.getAttribute('aria-expanded')).toBe('true')
		await fireEvent.keyDown(row('f2')!, { key: 'ArrowRight' })
		await settle()
		expect(document.activeElement).toBe(row('f2-0'))
		await fireEvent.keyDown(row('f2-0')!, { key: 'ArrowLeft' })
		await settle()
		expect(document.activeElement).toBe(row('f2'))
		await fireEvent.keyDown(row('f2')!, { key: 'ArrowLeft' })
		await settle()
		expect(row('f2')!.getAttribute('aria-expanded')).toBe('false')
		expect(row('f2-0')).toBeNull()
	})

	it('↑ on its first row and ↓ on its last go on to the rows around it', async () => {
		shown()
		render(Fixture, { count: 3000 })
		await settle()
		row('f0')!.focus()
		const up = new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true })
		row('f0')!.dispatchEvent(up)
		await settle()
		expect(document.activeElement?.textContent).toContain('Search')
		row('f2999')!.focus()
		await fireEvent.keyDown(row('f2999')!, { key: 'ArrowDown' })
		await settle()
		expect(document.activeElement?.textContent).toContain('Trash')
	})

	it('Home and End are the sidebar walk’s; with no walk around, the list’s own ends', async () => {
		shown()
		render(Fixture, { count: 3000 })
		await settle()
		row('f10')!.focus()
		await fireEvent.keyDown(row('f10')!, { key: 'End' })
		await settle()
		expect(document.activeElement?.textContent).toContain('Trash')
		cleanup()
		render(Fixture, { count: 3000, walk: false })
		await settle()
		row('f10')!.focus()
		await fireEvent.keyDown(row('f10')!, { key: 'End' })
		await settle()
		expect(document.activeElement).toBe(row('f2999'))
		await fireEvent.keyDown(row('f2999')!, { key: 'Home' })
		await settle()
		expect(document.activeElement).toBe(row('f0'))
	})

	it('typed letters go to the next row that starts with them, drawn or not', async () => {
		render(Fixture, { count: 3000, open: ['f0'] })
		await settle()
		row('f0')!.focus()
		await fireEvent.keyDown(row('f0')!, { key: 'f' })
		await settle()
		expect(document.activeElement).toBe(row('f0-0'))
		await fireEvent.keyDown(row('f0-0')!, { key: 'f' })
		await settle()
		expect(document.activeElement).toBe(row('f0-1'))
	})

	it('in a rail the rows nest, unwindowed', async () => {
		render(Fixture, { count: 300, rail: true, open: ['f0'] })
		await settle()
		expect(drawn()).toBe(303 + 2)
		expect(row('f0-0')!.closest('li')!.parentElement!.closest('li')!.contains(row('f0'))).toBe(true)
		expect(row('f0')!.closest('li')!.hasAttribute('aria-level')).toBe(false)
	})

	it('a drag never drops a row into its own rows, even where they are drawn apart from it', async () => {
		shown()
		const drops: [string, string, TreeDropZone][] = []
		const { component } = render(Fixture, { count: 10, each: 500, open: ['f0'], drops })
		await settle()
		// The view in the middle of f0's files: f0 (the first row) is drawn, its files near it aren't.
		await scrollTo(250 * 32)
		expect(row('f0-30')).toBeNull()
		expect(row('f0-250')).not.toBeNull()
		const keys = component.rows().map((r: { key: string }) => r.key)
		// jsdom lays nothing out: each drawn row's box is where its place puts it.
		const at = new Map(keys.map((k: string, i: number) => [k, i]))
		for (const el of document.querySelectorAll<HTMLElement>('[data-tree-node]')) {
			const i = at.get(el.dataset.treeNode!) ?? 1e5
			el.getBoundingClientRect = () => ({ top: i * 32, bottom: i * 32 + 32, left: 0, right: 200, width: 200, height: 32, x: 0, y: i * 32, toJSON() {} }) as DOMRect
		}
		const ev = (type: string, y: number) => Object.assign(new Event(type, { bubbles: true }), { clientX: 10, clientY: y, button: 0, pointerType: 'mouse', pointerId: 1, isPrimary: true }) as PointerEvent
		// f0 dragged onto the middle of its own file f0-250 (row 251).
		const y = 251 * 32 + 16
		row('f0')!.dispatchEvent(ev('pointerdown', 16))
		window.dispatchEvent(ev('pointermove', 40))
		window.dispatchEvent(ev('pointermove', y))
		window.dispatchEvent(ev('pointerup', y))
		await settle()
		expect(drops.length).toBe(1)
		expect(drops[0][1].startsWith('f0-')).toBe(false)
	})
})
