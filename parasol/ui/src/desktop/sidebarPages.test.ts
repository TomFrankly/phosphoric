/** Page rows as Notion's sidebar draws them: every page can be expanded ("No pages inside"), and + adds a page inside. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './SidebarPagesFixture.test.svelte'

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
	vi.unstubAllGlobals()
	cleanup()
	document.body.innerHTML = ''
})

const row = (name: string) => screen.getByRole('button', { name })
const li = (name: string) => row(name).closest('li')!

describe('SidebarItem with `empty` and `add`', () => {
	it('a page with nothing inside can be expanded, and then says so under itself', async () => {
		render(Fixture)
		expect(row('Notes').getAttribute('aria-expanded')).toBe('false')
		expect(li('Notes').hasAttribute('data-parent')).toBe(true)
		// The arrow that takes the icon's place on hover.
		const arrow = li('Notes').querySelector<HTMLButtonElement>(':scope > .parasol-sidebar-disclose')!
		expect(arrow).not.toBeNull()
		await fireEvent.click(arrow)
		await tick()
		expect(row('Notes').getAttribute('aria-expanded')).toBe('true')
		expect(screen.getByTestId('sidebar-empty').textContent).toBe('No pages inside')
		await fireEvent.click(arrow)
		await tick()
		expect(screen.queryByTestId('sidebar-empty')).toBeNull()
	})

	it('a row without `empty` and with nothing inside has no arrow', () => {
		render(Fixture)
		expect(row('Plain').hasAttribute('aria-expanded')).toBe(false)
		expect(li('Plain').querySelector('.parasol-sidebar-disclose')).toBeNull()
	})

	it('with rows inside it shows them, not the empty text', async () => {
		render(Fixture, { kids: true })
		await fireEvent.keyDown(row('Notes'), { key: 'ArrowRight' })
		await tick()
		expect(row('Inside')).toBeTruthy()
		expect(screen.queryByTestId('sidebar-empty')).toBeNull()
	})

	it('→ and ← expand and collapse a page with nothing inside', async () => {
		render(Fixture)
		await fireEvent.keyDown(row('Notes'), { key: 'ArrowRight' })
		await tick()
		expect(screen.getByTestId('open-now').textContent).toBe('true')
		await fireEvent.keyDown(row('Notes'), { key: 'ArrowLeft' })
		await tick()
		expect(screen.getByTestId('open-now').textContent).toBe('false')
	})

	it('a click on the row opens it; it does not expand it', async () => {
		const went: string[] = []
		render(Fixture, { went })
		await fireEvent.click(row('Notes'))
		expect(went).toEqual(['notes'])
		expect(screen.getByTestId('open-now').textContent).toBe('false')
	})

	it('+ sits before the ⋯ place at the row’s end, named for what it does, and runs `add`', async () => {
		const added: string[] = []
		const went: string[] = []
		render(Fixture, { added, went })
		const plus = screen.getByTestId('add-notes')
		expect(plus.getAttribute('aria-label')).toBe('Add a page inside')
		expect(plus.closest('.parasol-sidebar-menu')?.parentElement).toBe(li('Notes'))
		expect(li('Notes').hasAttribute('data-menu')).toBe(true)
		await fireEvent.click(plus)
		expect(added).toEqual(['notes'])
		expect(went).toEqual([])
	})

	it('in a rail a page with nothing inside is a plain icon: no arrow, no +', () => {
		render(Fixture, { mode: 'rail' })
		const notes = screen.getByRole('button', { name: 'Notes' })
		expect(notes.hasAttribute('aria-expanded')).toBe(false)
		expect(document.querySelector('[data-testid=add-notes]')).toBeNull()
	})
})
