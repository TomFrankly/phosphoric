/** Nested rows in an icon rail (Icon-rail gallery: Nested rows 4, Trees 4). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './SidebarRailFixture.test.svelte'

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

const menu = () => document.querySelector('[data-slot=popover-content]')
const menuRows = () => [...(menu()?.querySelectorAll('.parasol-sidebar-item') ?? [])].map((b) => b.textContent?.trim())

describe('SidebarItem in a rail', () => {
	it('keeps a parent’s rows under it, marked for the rail (CSS shows only the open one)', () => {
		render(Fixture)
		const work = screen.getByRole('button', { name: 'Work' })
		expect(work.closest('.parasol-sidebar-sub')?.hasAttribute('data-rail')).toBe(true)
	})

	it('opens a menu when a place with rows is pressed, with the place itself first', async () => {
		const went: string[] = []
		render(Fixture, { went })
		await fireEvent.click(screen.getByRole('button', { name: 'Inbox' }))
		await tick()
		expect(went).toEqual([])
		expect(menuRows()).toEqual(['All inboxes', 'Personal', 'Work'])
		await fireEvent.click([...menu()!.querySelectorAll('.parasol-sidebar-item')][0])
		await tick()
		expect(went).toEqual(['inbox'])
	})

	it('gives a folder a menu of its rows only', async () => {
		render(Fixture)
		await fireEvent.click(screen.getByRole('button', { name: 'Folders' }))
		await tick()
		expect(menuRows()).toEqual(['Clients'])
	})
})
