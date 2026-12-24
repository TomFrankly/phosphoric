// settingRows (setting-keys.ts): Esc in a control steps back to its row only when the keyboard
// put focus there; after a click, Esc is the dialog's.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import Fixture from './SettingKeysFixture.test.svelte'

afterEach(() => cleanup())

const escape = (el: Element) => {
	const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
	el.dispatchEvent(event)
	return event
}

describe('settingRows', () => {
	it('Esc in a control the keyboard reached goes back to its row', () => {
		render(Fixture)
		const control = screen.getByTestId('control')
		control.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
		control.focus()
		const event = escape(control)
		expect(event.defaultPrevented).toBe(true)
		expect(document.activeElement).toBe(control.closest('.parasol-setting'))
	})

	it('Esc in a control the pointer pressed is left to the dialog, which closes', () => {
		render(Fixture)
		const control = screen.getByTestId('control')
		control.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
		control.focus()
		const event = escape(control)
		expect(event.defaultPrevented).toBe(false)
		expect(document.activeElement).toBe(control)
	})
})

describe('focusSettingRow quiet (design rule 32)', () => {
	it('focuses the row with no ring until the first key', async () => {
		const { focusSettingRow } = await import('./setting-keys')
		const { isQuietFocus } = await import('../initial-focus')
		render(Fixture)
		const row = screen.getByTestId('control').closest<HTMLElement>('.parasol-setting')!
		focusSettingRow(row, { quiet: true })
		expect(document.activeElement).toBe(row)
		expect(isQuietFocus(row)).toBe(true)
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
		await new Promise((r) => setTimeout(r, 0))
		expect(isQuietFocus(row)).toBe(false)
	})
})
