// A kit menu's type to filter (more than 10 rows) and number keys (2 to 9 fixed rows, rule 31).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './MenuKeysFixture.test.svelte'

afterEach(cleanup)

const LONG = ['Rename', 'Duplicate', 'Copy link', 'Move to', 'Add to favorites', 'Open in new tab', 'Theme', 'Text size', 'Export', 'Print', 'Delete', 'Version history']

const key = (target: Element, k: string, init: KeyboardEventInit = {}) => {
	const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init })
	target.dispatchEvent(event)
	return event
}
const shown = (menu: HTMLElement) => [...menu.querySelectorAll<HTMLElement>("[role='menuitem']")].filter((r) => !r.hidden).map((r) => r.textContent?.trim())

async function open(props: { rows: string[]; quickPick?: boolean; filterable?: boolean }) {
	const onpick = vi.fn()
	render(Fixture, { onpick, ...props })
	await tick()
	const menu = await screen.findByTestId('menu')
	return { menu, onpick }
}

describe('type to filter', () => {
	it('a letter in a long menu opens a search line and hides what it does not find', async () => {
		const { menu } = await open({ rows: LONG, filterable: true })
		const first = menu.querySelector<HTMLElement>("[role='menuitem']")!
		first.focus()
		expect(key(first, 't').defaultPrevented).toBe(true)
		await tick()
		await tick()
		const field = menu.querySelector<HTMLInputElement>("input[role='searchbox']")!
		expect(field.value).toBe('t')
		expect(document.activeElement).toBe(field)
		// One letter finds word starts only (the palette's search).
		expect(shown(menu)).toEqual(['Move to', 'Add to favorites', 'Open in new tab', 'Theme', 'Text size'])
		// Headers and separators drop out while it filters.
		expect(menu.querySelector<HTMLElement>("[data-slot='dropdown-menu-label']")!.hidden).toBe(true)
		expect(menu.querySelector<HTMLElement>("[data-slot='dropdown-menu-separator']")!.hidden).toBe(true)
	})
	it('↓ goes into the rows left, ↵ in the line picks the first, Esc clears it', async () => {
		const { menu, onpick } = await open({ rows: LONG, filterable: true })
		key(menu, 'c')
		await tick()
		const field = menu.querySelector<HTMLInputElement>("input[role='searchbox']")!
		field.value = 'copy'
		field.dispatchEvent(new Event('input', { bubbles: true }))
		await tick()
		expect(shown(menu)).toEqual(['Copy link'])
		key(field, 'ArrowDown')
		expect(document.activeElement?.textContent?.trim()).toBe('Copy link')
		// A letter typed on a row goes on into the search.
		key(document.activeElement!, 'x')
		await tick()
		expect(field.value).toBe('copyx')
		expect(shown(menu)).toEqual([])
		key(field, 'Escape')
		await tick()
		expect(menu.querySelector("input[role='searchbox']")).toBeNull()
		expect(shown(menu)).toHaveLength(LONG.length)
		key(menu, 'e')
		await tick()
		key(menu.querySelector("input[role='searchbox']")!, 'Enter')
		await tick()
		expect(onpick).toHaveBeenCalledWith('Export')
	})
	it('leaves a short menu to its letter jumps', async () => {
		const { menu } = await open({ rows: LONG.slice(0, 5), filterable: true })
		expect(key(menu, 'd').defaultPrevented).toBe(false)
		await tick()
		expect(menu.querySelector("input[role='searchbox']")).toBeNull()
	})
	it('is off unless asked for', async () => {
		const { menu } = await open({ rows: LONG })
		key(menu, 't')
		await tick()
		expect(menu.querySelector("input[role='searchbox']")).toBeNull()
	})
})

describe('number keys (rule 31)', () => {
	it('numbers the rows that can be picked, skipping disabled ones, and a digit picks', async () => {
		const { menu, onpick } = await open({ rows: ['Rename', '-Move', 'Duplicate', 'Delete'], quickPick: true })
		await tick()
		const chips = [...menu.querySelectorAll("[role='menuitem']")].map((r) => r.querySelector('[data-quick-pick-key]')?.textContent ?? '')
		expect(chips).toEqual(['1', '', '2', '3'])
		expect(key(menu, '2').defaultPrevented).toBe(true)
		await tick()
		expect(onpick).toHaveBeenCalledWith('Duplicate')
	})
	it('ignores a digit with a modifier, and gives a long menu no numbers', async () => {
		const { menu, onpick } = await open({ rows: ['Rename', 'Duplicate'], quickPick: true })
		key(menu, '1', { metaKey: true })
		expect(onpick).not.toHaveBeenCalled()
		cleanup()
		const long = await open({ rows: LONG, quickPick: true })
		await tick()
		expect(long.menu.querySelector('[data-quick-pick-key]')).toBeNull()
		key(long.menu, '1')
		expect(long.onpick).not.toHaveBeenCalled()
	})
})
