// Initial focus on entry (initial-focus.ts, design rule 32).
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	clearQuietFocus,
	focusIsLost,
	focusOnEntry,
	initialFocus,
	isQuietFocus,
	QUIET_FOCUS_ATTR,
	takeQuietFocus,
} from './initial-focus'

afterEach(() => {
	document.body.innerHTML = ''
	vi.useRealTimers()
})

const key = (target: Element, k: string, init: KeyboardEventInit = {}) => {
	const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init })
	target.dispatchEvent(event)
	return event
}

function list(count = 4) {
	const root = document.createElement('div')
	for (let i = 0; i < count; i++) {
		const row = document.createElement('div')
		row.className = 'row'
		row.textContent = `Row ${i}`
		root.append(row)
	}
	document.body.append(root)
	return { root, rows: [...root.querySelectorAll<HTMLElement>('.row')] }
}

describe('focusOnEntry', () => {
	it('focuses quietly by default and makes a plain element focusable without a tab stop', () => {
		const { rows } = list()
		expect(focusOnEntry(rows[1])).toBe(true)
		expect(document.activeElement).toBe(rows[1])
		expect(rows[1].getAttribute('tabindex')).toBe('-1')
		expect(isQuietFocus(rows[1])).toBe(true)
	})

	it('quiet: false focuses with no mark', () => {
		const button = document.createElement('button')
		document.body.append(button)
		expect(focusOnEntry(button, { quiet: false })).toBe(true)
		expect(button.hasAttribute(QUIET_FOCUS_ATTR)).toBe(false)
		expect(button.hasAttribute('tabindex')).toBe(false)
	})

	it('refuses an element that is gone, hidden, inert or disabled', () => {
		const { root, rows } = list()
		expect(focusOnEntry(null)).toBe(false)
		rows[0].hidden = true
		expect(focusOnEntry(rows[0])).toBe(false)
		root.setAttribute('inert', '')
		expect(focusOnEntry(rows[1])).toBe(false)
		const button = document.createElement('button')
		button.disabled = true
		document.body.append(button)
		expect(focusOnEntry(button)).toBe(false)
		expect(button.hasAttribute(QUIET_FOCUS_ATTR)).toBe(false)
	})

	it('the mark comes off a task after the next key, so that key’s handlers still see it', () => {
		vi.useFakeTimers()
		const { rows } = list()
		focusOnEntry(rows[0])
		let seen = false
		rows[0].addEventListener('keydown', () => (seen = isQuietFocus(rows[0])))
		key(rows[0], 'Shift')
		vi.runAllTimers()
		expect(isQuietFocus(rows[0]), 'a lone modifier keeps it').toBe(true)
		key(rows[0], 'a')
		expect(seen).toBe(true)
		vi.runAllTimers()
		expect(isQuietFocus(rows[0])).toBe(false)
	})

	it('a key stopped by a handler still clears it (capture)', () => {
		vi.useFakeTimers()
		const { rows } = list()
		focusOnEntry(rows[0])
		rows[0].addEventListener('keydown', (e) => e.stopPropagation())
		key(rows[0], 'x')
		vi.runAllTimers()
		expect(isQuietFocus(rows[0])).toBe(false)
	})

	it('a pointer press or focus leaving clears it', () => {
		const { rows } = list()
		focusOnEntry(rows[0])
		document.dispatchEvent(new Event('pointerdown', { bubbles: true }))
		expect(isQuietFocus(rows[0])).toBe(false)
		focusOnEntry(rows[1])
		rows[2].tabIndex = -1
		rows[2].focus()
		expect(isQuietFocus(rows[1])).toBe(false)
	})

	it('takeQuietFocus reports and clears once', () => {
		const { rows } = list()
		focusOnEntry(rows[0])
		expect(takeQuietFocus(rows[0])).toBe(true)
		expect(takeQuietFocus(rows[0])).toBe(false)
		clearQuietFocus(rows[0])
		expect(isQuietFocus(rows[0])).toBe(false)
	})
})

describe('initialFocus attachment', () => {
	it('focuses its target once it renders, when focus is lost', async () => {
		const host = document.createElement('div')
		document.body.append(host)
		expect(focusIsLost()).toBe(true)
		const destroy = initialFocus((node) => node.querySelector<HTMLElement>('.row'))(host) as () => void
		await new Promise((r) => requestAnimationFrame(r))
		const row = document.createElement('div')
		row.className = 'row'
		host.append(row)
		await new Promise((r) => setTimeout(r, 60))
		expect(document.activeElement).toBe(row)
		expect(isQuietFocus(row)).toBe(true)
		destroy()
	})

	it('takes focus from the menu that opened the screen', async () => {
		const menu = document.createElement('button')
		menu.setAttribute('data-parasol-menu', '')
		const host = document.createElement('div')
		document.body.append(menu, host)
		menu.focus()
		const destroy = initialFocus()(host) as () => void
		await new Promise((r) => setTimeout(r, 40))
		expect(document.activeElement).toBe(host)
		destroy()
	})

	it('leaves focus alone when the user is already somewhere else', async () => {
		const field = document.createElement('input')
		const host = document.createElement('div')
		host.tabIndex = -1
		document.body.append(field, host)
		field.focus()
		const destroy = initialFocus()(host) as () => void
		await new Promise((r) => setTimeout(r, 40))
		expect(document.activeElement).toBe(field)
		destroy()
	})
})
