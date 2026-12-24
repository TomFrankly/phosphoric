// A menu's setting rows, as a subtitle editor's Caption options (after Notion's) use them. A
// switch row (CheckboxItem indicator="switch") for an on/off setting, and a SubTrigger that shows
// its submenu's current value before the chevron.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './SettingRowsFixture.test.svelte'

afterEach(cleanup)

describe('CheckboxItem indicator="switch"', () => {
	it('is a menuitemcheckbox whose switch is a picture of its state, not a control', async () => {
		render(Fixture, { bold: false })
		const row = await screen.findByTestId('bold')
		expect(row.getAttribute('role')).toBe('menuitemcheckbox')
		expect(row.getAttribute('aria-checked')).toBe('false')
		const sw = row.querySelector('[data-slot="switch"]')!
		expect(sw).not.toBeNull()
		expect(sw.tagName).toBe('SPAN')
		expect(sw.getAttribute('aria-hidden')).toBe('true')
		expect(sw.hasAttribute('tabindex')).toBe(false)
		expect(sw.querySelector('button, [tabindex]')).toBeNull()
		expect(sw.className).toContain('pointer-events-none')
		expect(sw.hasAttribute('data-unchecked')).toBe(true)
		// No check mark, and the name is the part that shortens.
		expect(row.querySelector('[data-slot="dropdown-menu-checkbox-item-indicator"]')).toBeNull()
		expect(row.querySelector('[data-slot="dropdown-menu-item-label"]')?.textContent).toBe('Bold')
	})

	it('flips on a click on the row and keeps the menu open', async () => {
		const onclose = vi.fn()
		render(Fixture, { bold: false, onclose })
		const row = await screen.findByTestId('bold')
		row.click()
		await tick()
		expect(row.getAttribute('aria-checked')).toBe('true')
		expect(row.querySelector('[data-slot="switch"]')!.hasAttribute('data-checked')).toBe(true)
		expect(onclose).not.toHaveBeenCalled()
		expect(screen.queryByTestId('bold')).not.toBeNull()
	})
})

describe('SubTrigger value', () => {
	it('shows the value muted between the name and the chevron', async () => {
		render(Fixture, { value: 'Always' })
		const row = await screen.findByTestId('names')
		const label = row.querySelector('[data-slot="dropdown-menu-item-label"]')!
		const value = row.querySelector('[data-slot="dropdown-menu-sub-trigger-value"]')!
		expect(label.textContent).toBe('Speaker names')
		expect(value.textContent).toBe('Always')
		expect(label.className).toContain('truncate')
		expect(value.className).toContain('shrink-0')
		expect(value.className).toContain('whitespace-nowrap')
		expect(value.className).toContain('text-muted-foreground')
		expect(label.compareDocumentPosition(value) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
	})

	it('takes a snippet for a styled value', async () => {
		render(Fixture, {})
		const row = await screen.findByTestId('style')
		expect(row.querySelector('[data-slot="dropdown-menu-sub-trigger-value"] code')?.textContent).toBe('NAME:')
	})

	it('draws the row as before with no value', async () => {
		render(Fixture, {})
		const row = await screen.findByTestId('names')
		expect(row.querySelector('[data-slot="dropdown-menu-sub-trigger-value"]')).toBeNull()
		expect(row.querySelector('[data-slot="dropdown-menu-item-label"]')).toBeNull()
	})

	it('keeps the value on a disabled row', async () => {
		render(Fixture, { value: 'Off', disabled: true })
		const row = await screen.findByTestId('names')
		expect(row.hasAttribute('data-disabled')).toBe(true)
		expect(row.querySelector('[data-slot="dropdown-menu-sub-trigger-value"]')?.textContent).toBe('Off')
	})
})
