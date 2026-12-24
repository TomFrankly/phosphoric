// SettingsDialog: the search keeps the arrows, as the icon picker's does. ↓ ↑ go into the list of
// pages, → and ↵ into a page's settings, ↑ from the first page back to the search.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './SettingsDialogFixture.test.svelte'

afterEach(() => cleanup())

const key = async (el: Element, k: string) => {
	const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })
	el.dispatchEvent(event)
	await tick()
	await tick()
	return event
}
const search = () => document.querySelector<HTMLInputElement>('.parasol-settings-search input')!
const rows = () => [...document.querySelectorAll<HTMLElement>('[data-settings-page-row]')]

describe('SettingsDialog keys from the search', () => {
	it('↓ goes into the list of pages and ↑ from the first page comes back', async () => {
		render(Fixture)
		await tick()
		search().focus()
		expect((await key(search(), 'ArrowDown')).defaultPrevented).toBe(true)
		expect(document.activeElement).toBe(rows()[0])
		await key(rows()[0], 'ArrowUp')
		expect(document.activeElement).toBe(search())
	})

	it('↑ goes to the last page', async () => {
		render(Fixture)
		await tick()
		search().focus()
		await key(search(), 'ArrowUp')
		expect(document.activeElement).toBe(rows().at(-1))
	})

	it('↵ opens the first page the search keeps, on its first setting', async () => {
		render(Fixture)
		await tick()
		search().focus()
		await key(search(), 'Enter')
		await tick()
		expect((document.activeElement as HTMLElement)?.classList.contains('parasol-setting')).toBe(true)
		expect(document.activeElement?.textContent).toContain('Appearance one')
	})

	it('leaves ⌥ and ⌘ arrows to the text', async () => {
		render(Fixture)
		await tick()
		search().focus()
		const e = new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true, cancelable: true })
		search().dispatchEvent(e)
		expect(e.defaultPrevented).toBe(false)
		expect(document.activeElement).toBe(search())
	})
})

describe('SettingsDialog: the keyboard into a page', () => {
	it('→ from the list puts the ring on the first setting at once (not quietly)', async () => {
		render(Fixture)
		await tick()
		search().focus()
		await key(search(), 'ArrowDown')
		await key(rows()[0], 'ArrowRight')
		await tick()
		const row = document.activeElement as HTMLElement
		expect(row.classList.contains('parasol-setting')).toBe(true)
		expect(row.hasAttribute('data-quiet-focus')).toBe(false)
	})
})

describe('SettingsDialog: back to the window', () => {
	const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))
	const backToWindow = async () => {
		window.dispatchEvent(new FocusEvent('blur'))
		window.dispatchEvent(new FocusEvent('focus'))
		await frame()
		await tick()
	}

	it('focus dropped to the body comes back to the setting the keyboard was on, and the keys work', async () => {
		render(Fixture)
		await tick()
		search().focus()
		await key(search(), 'Enter')
		await tick()
		const first = document.activeElement as HTMLElement
		await key(first, 'ArrowDown')
		const second = document.activeElement as HTMLElement
		expect(second.textContent).toContain('Appearance two')
		second.blur()
		expect(document.activeElement).toBe(document.body)
		await backToWindow()
		expect(document.activeElement).toBe(second)
		// Quietly, as on opening.
		expect(second.hasAttribute('data-quiet-focus')).toBe(true)
		await key(second, 'ArrowUp')
		expect(document.activeElement?.textContent).toContain('Appearance one')
	})

	it('from the search field: the search gives up focus to the open page’s row in the list', async () => {
		render(Fixture)
		await tick()
		search().focus()
		await backToWindow()
		expect(document.activeElement).toBe(rows()[0])
		await key(rows()[0], 'ArrowDown')
		expect(document.activeElement).toBe(rows()[1])
	})

	it('a click that brought the window back keeps its focus', async () => {
		render(Fixture)
		await tick()
		search().blur()
		window.dispatchEvent(new FocusEvent('focus'))
		search().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
		search().focus()
		await frame()
		await tick()
		expect(document.activeElement).toBe(search())
	})
})

describe('SettingsDialog Close', () => {
	it('is named by the text it shows: its key caps are not part of it', async () => {
		render(Fixture)
		await tick()
		const close = document.querySelector<HTMLElement>('.parasol-settings-close')!
		const shown = close.cloneNode(true) as HTMLElement
		shown.querySelectorAll('[aria-hidden="true"]').forEach((e) => e.remove())
		expect(shown.textContent!.trim()).toBe('Close')
		expect(close.getAttribute('aria-label')).toContain('Close')
		expect(close.getAttribute('aria-keyshortcuts')).toBe('Escape')
	})
})
