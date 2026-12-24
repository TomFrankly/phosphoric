// What a menu, a Select, a Combobox and a popover share on a phone (phone-sheet.ts), and that
// phone-sheet.css lays out what it marks. apps/catalog/tests/phone.spec.ts checks how they move.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { inSheetRoom, phoneSheet, rowName, type PhoneSheetOptions } from './phone-sheet'
import { viewport } from './viewport.svelte'

const css = readFileSync(join(__dirname, '..', 'styles', 'phone-sheet.css'), 'utf8')

/** Floating content in Bits UI's wrapper, named by the button that opened it. */
function sheet(options: PhoneSheetOptions | false, size?: string) {
	document.body.innerHTML = '<button aria-controls="list" aria-label="Font: Georgia"></button><div data-bits-floating-content-wrapper><div id="list"><div class="row">Georgia</div></div></div>'
	const content = document.getElementById('list')!
	if (size) content.dataset.phoneSheetSize = size
	return { content, room: content.parentElement!, off: phoneSheet(options)(content) as (() => void) | undefined }
}

beforeEach(() => void (viewport.phone = true))
afterEach(() => {
	viewport.phone = false
	document.body.innerHTML = ''
})

describe('phoneSheet', () => {
	it('marks the content and the room round it with what phone-sheet.css lays out, and leaves nothing behind', () => {
		const { content, room, off } = sheet({ close: () => {} })
		for (const [el, attr] of [[content, 'data-phone-sheet'], [room, 'data-phone-sheet-room']] as const) {
			expect(el.hasAttribute(attr)).toBe(true)
			expect(css).toContain(`[${attr}]`)
		}
		expect(css).toContain(`[data-slot='${(content.firstElementChild as HTMLElement).dataset.slot}']`)
		expect(inSheetRoom(room)).toBe(true)
		expect(inSheetRoom(content)).toBe(false)
		off!()
		expect(content.innerHTML).toBe('<div class="row">Georgia</div>')
		expect(room.hasAttribute('data-phone-sheet-room')).toBe(false)
	})

	it('is titled by the name of its button, without the value after it', () => {
		const { content } = sheet({ close: () => {} })
		expect(content.querySelector('[data-slot="phone-sheet-title"]')!.textContent).toBe('Font')
		expect(content.querySelector('[data-slot="phone-sheet-head"]')!.getAttribute('aria-hidden')).toBe('true')
	})

	it('has Back in a submenu, a menu item, and on a screen of its own', () => {
		const back = vi.fn()
		const close = vi.fn()
		const button = (content: HTMLElement) => content.querySelector<HTMLButtonElement>('button[aria-label="Back"]')!
		const sub = button(sheet({ close, back }).content)
		expect(sub.getAttribute('role')).toBe('menuitem')
		sub.click()
		expect(back).toHaveBeenCalledOnce()
		expect(close).not.toHaveBeenCalled()
		button(sheet({ close }, 'page').content).click()
		expect(close).toHaveBeenCalledOnce()
	})

	it('does nothing in a wide window, or where the content asks for none', () => {
		expect(sheet(false).content.hasAttribute('data-phone-sheet')).toBe(false)
		viewport.phone = false
		expect(sheet({ close: () => {} }).content.hasAttribute('data-phone-sheet')).toBe(false)
	})
})

describe('rowName', () => {
	it('is the row’s first words, not a drawn icon’s or its value', () => {
		const row = document.createElement('div')
		row.innerHTML = '<span aria-hidden="true">Aa</span> <span>Font size</span><span>Medium</span>'
		expect(rowName(row)).toBe('Font size')
	})
})
