/** TabBar: the current tab is marked, a tab becomes current, an action runs without, and ← → move between tabs. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import TabBar from './TabBar.svelte'
import type { TabBarItem } from './TabBar.svelte'

afterEach(cleanup)

const make = (made: string[]): TabBarItem[] => [
	{ id: 'home', label: 'Home', icon: 'lucide:house' },
	{ id: 'search', label: 'Search', icon: 'lucide:search' },
	{ id: 'inbox', label: 'Inbox', icon: 'lucide:inbox', count: 3 },
	{ id: 'new', label: 'New', icon: 'lucide:plus', onclick: () => made.push('new') },
]
const tab = (name: string | RegExp) => screen.getByRole('button', { name })

describe('TabBar', () => {
	it('is a named nav with the current tab marked', () => {
		render(TabBar, { items: make([]), value: 'home', label: 'Notes' })
		expect(screen.getByRole('navigation', { name: 'Notes' })).toBeTruthy()
		expect(tab('Home').getAttribute('aria-current')).toBe('page')
		expect(tab('Search').hasAttribute('aria-current')).toBe(false)
		// The badge is read with its tab.
		const inbox = tab(/Inbox/)
		expect(inbox.querySelector('.parasol-tab-bar-count')!.getAttribute('aria-hidden')).toBe('true')
		expect(inbox.querySelector('.sr-only')!.textContent).toBe(', 3')
	})

	it('a tab becomes current and is reported; an action runs and the current tab stays', async () => {
		const made: string[] = []
		const onselect = vi.fn()
		render(TabBar, { items: make(made), value: 'home', onselect })
		await fireEvent.click(tab('Search'))
		expect(onselect).toHaveBeenCalledWith('search')
		expect(tab('Search').getAttribute('aria-current')).toBe('page')
		await fireEvent.click(tab('New'))
		expect(made).toEqual(['new'])
		expect(tab('Search').getAttribute('aria-current')).toBe('page')
		expect(tab('New').hasAttribute('aria-current')).toBe(false)
	})

	it('← → Home End move between the tabs, each still a Tab stop', async () => {
		render(TabBar, { items: make([]), value: 'home' })
		for (const b of screen.getAllByRole('button')) expect(b.tabIndex).toBe(0)
		tab('Home').focus()
		await fireEvent.keyDown(tab('Home'), { key: 'ArrowRight' })
		expect(document.activeElement).toBe(tab('Search'))
		await fireEvent.keyDown(tab('Search'), { key: 'End' })
		expect(document.activeElement).toBe(tab('New'))
		await fireEvent.keyDown(tab('New'), { key: 'ArrowRight' })
		expect(document.activeElement).toBe(tab('Home'))
		await fireEvent.keyDown(tab('Home'), { key: 'ArrowLeft' })
		expect(document.activeElement).toBe(tab('New'))
	})
})
