// The shared dialog keys (design rule 18): the pure decision, the DOM helpers, and the kit
// Dialog with Dialog.Cancel / Dialog.Action wired up.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './DialogKeysFixture.test.svelte'
import {
	confirmKeyCaps,
	confirmKeyFor,
	dialogKeyAction,
	fitFooterChips,
	focusInitial,
	focusKind,
	initialFocusTarget,
	type DialogKeyContext,
} from './dialog-keys'
import { setKitHost } from '../../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })

const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({
	key: k,
	metaKey: false,
	ctrlKey: false,
	altKey: false,
	shiftKey: false,
	isComposing: false,
	...mods,
})
const ctx = (over: Partial<DialogKeyContext> = {}): DialogKeyContext => ({
	focus: 'other',
	footerIndex: -1,
	footerCount: 2,
	confirmKey: 'enter',
	...over,
})

describe('dialogKeyAction', () => {
	it('↵ confirms from a one-line field or the dialog itself', () => {
		expect(dialogKeyAction(key('Enter'), ctx({ focus: 'field' }))).toEqual({ type: 'confirm' })
		expect(dialogKeyAction(key('Enter'), ctx({ focus: 'other' }))).toEqual({ type: 'confirm' })
	})
	it('↵ on a button presses that button, and types a line in a multi-line field', () => {
		expect(dialogKeyAction(key('Enter'), ctx({ focus: 'button', footerIndex: 0 })).type).toBe('none')
		expect(dialogKeyAction(key('Enter'), ctx({ focus: 'multiline' })).type).toBe('none')
	})
	it('a destructive action that can’t be undone takes ⌘↵ / Ctrl+↵ only', () => {
		const c = ctx({ confirmKey: 'mod-enter', focus: 'field' })
		expect(dialogKeyAction(key('Enter'), c).type).toBe('none')
		expect(dialogKeyAction(key('Enter', { metaKey: true }), c)).toEqual({ type: 'confirm' })
		expect(dialogKeyAction(key('Enter', { ctrlKey: true }), c)).toEqual({ type: 'confirm' })
	})
	it('⌘↵ confirms from anywhere, even a textarea or another button', () => {
		for (const focus of ['multiline', 'button', 'field', 'other'] as const)
			expect(dialogKeyAction(key('Enter', { metaKey: true }), ctx({ focus }))).toEqual({ type: 'confirm' })
	})
	it('no primary: ↵ and ⌘↵ do nothing', () => {
		expect(dialogKeyAction(key('Enter'), ctx({ confirmKey: null })).type).toBe('none')
		expect(dialogKeyAction(key('Enter', { metaKey: true }), ctx({ confirmKey: null })).type).toBe('none')
	})
	it('leaves IME, handled and shifted keys alone', () => {
		expect(dialogKeyAction(key('Enter', { isComposing: true }), ctx()).type).toBe('none')
		expect(dialogKeyAction({ ...key('Enter'), defaultPrevented: true }, ctx()).type).toBe('none')
		expect(dialogKeyAction(key('Enter', { shiftKey: true, metaKey: true }), ctx()).type).toBe('none')
	})
	it('← → move between the footer buttons, wrapping, only from a footer button', () => {
		const c = ctx({ focus: 'button', footerIndex: 0, footerCount: 3 })
		expect(dialogKeyAction(key('ArrowRight'), c)).toEqual({ type: 'focus-footer', index: 1 })
		expect(dialogKeyAction(key('ArrowLeft'), c)).toEqual({ type: 'focus-footer', index: 2 })
		expect(dialogKeyAction(key('ArrowRight'), ctx({ focus: 'field' })).type).toBe('none')
		expect(dialogKeyAction(key('ArrowRight', { altKey: true }), c).type).toBe('none')
	})
	it('Escape and Tab are not its keys (Bits UI closes and traps)', () => {
		expect(dialogKeyAction(key('Escape'), ctx()).type).toBe('none')
		expect(dialogKeyAction(key('Tab'), ctx()).type).toBe('none')
	})
})

describe('helpers', () => {
	it('confirm key and its chips', () => {
		expect(confirmKeyFor({})).toBe('enter')
		expect(confirmKeyFor({ destructive: true, undoable: true })).toBe('enter')
		expect(confirmKeyFor({ destructive: true })).toBe('mod-enter')
		expect(confirmKeyCaps('enter', true)).toEqual(['↵'])
		expect(confirmKeyCaps('mod-enter', true)).toEqual(['⌘', '↵'])
		expect(confirmKeyCaps('mod-enter', false)).toEqual(['Ctrl', '↵'])
	})
	it('focusKind', () => {
		const make = (html: string) => {
			const d = document.createElement('div')
			d.innerHTML = html
			return d.firstElementChild
		}
		expect(focusKind(make('<button></button>'))).toBe('button')
		expect(focusKind(make('<input type="checkbox">'))).toBe('button')
		expect(focusKind(make('<input>'))).toBe('field')
		expect(focusKind(make('<textarea></textarea>'))).toBe('multiline')
		expect(focusKind(make('<div role="option"></div>'))).toBe('button')
		expect(focusKind(null)).toBe('other')
	})
	it('initialFocusTarget: a field, else Cancel for ⌘↵, else the primary', () => {
		const root = document.createElement('div')
		root.innerHTML = `
			<div data-slot="dialog-footer">
				<button data-dialog-key="cancel">Cancel</button>
				<button data-dialog-key="primary" data-dialog-confirm="enter">OK</button>
			</div>`
		document.body.append(root)
		// jsdom has no layout: give every element a client rect.
		const rects = vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
		expect(initialFocusTarget(root)?.textContent).toBe('OK')
		root.querySelector('[data-dialog-key=primary]')!.setAttribute('data-dialog-confirm', 'mod-enter')
		expect(initialFocusTarget(root)?.textContent).toBe('Cancel')
		root.insertAdjacentHTML('afterbegin', '<input aria-label="Name">')
		expect(initialFocusTarget(root)?.tagName).toBe('INPUT')
		rects.mockRestore()
		root.remove()
	})
	it('focusInitial selects a field’s whole text, as a Rename dialog should', async () => {
		const root = document.createElement('div')
		root.innerHTML = '<input aria-label="Name" value="Reading list"><button data-dialog-key="primary">Save</button>'
		document.body.append(root)
		const rects = vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
		focusInitial(root)
		await new Promise((r) => requestAnimationFrame(r))
		const input = root.querySelector('input')!
		expect(document.activeElement).toBe(input)
		expect([input.selectionStart, input.selectionEnd]).toEqual([0, 'Reading list'.length])
		rects.mockRestore()
		root.remove()
	})
	it('focusInitial leaves a search to its tap under a finger, and still starts in a name to type', async () => {
		vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', media: query }))
		const rects = vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
		const root = document.createElement('div')
		root.tabIndex = -1
		document.body.append(root)
		try {
			for (const [html, on] of [
				['<input type="search" aria-label="Search settings"><button>Appearance</button>', 'DIV'],
				['<input aria-label="Name"><button>Save</button>', 'INPUT'],
			]) {
				;(document.activeElement as HTMLElement | null)?.blur()
				root.innerHTML = html
				focusInitial(root, () => root.focus())
				await new Promise((r) => requestAnimationFrame(r))
				expect(document.activeElement?.tagName, html).toBe(on)
			}
		} finally {
			rects.mockRestore()
			root.remove()
			vi.unstubAllGlobals()
		}
	})
	it('fitFooterChips hides Cancel’s chip, then all, then wraps', () => {
		const footer = document.createElement('div')
		let width = 400
		Object.defineProperty(footer, 'clientWidth', { get: () => 300 })
		Object.defineProperty(footer, 'scrollWidth', {
			get: () => width - (footer.dataset.dialogChips === 'primary' ? 30 : footer.dataset.dialogChips === 'none' ? 60 : 0),
		})
		fitFooterChips(footer)
		expect(footer.dataset.dialogChips).toBe('wrap')
		width = 340
		fitFooterChips(footer)
		expect(footer.dataset.dialogChips).toBe('none')
		width = 320
		fitFooterChips(footer)
		expect(footer.dataset.dialogChips).toBe('primary')
		width = 280
		fitFooterChips(footer)
		expect(footer.dataset.dialogChips).toBe('all')
	})
})

const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await tick()
		await new Promise((r) => setTimeout(r, 20))
	}
}

describe('the kit Dialog with Dialog.Cancel / Dialog.Action', () => {
	afterEach(() => cleanup())

	it('marks the buttons and shows their keys as chips', async () => {
		render(Fixture, { destructive: true, undoable: true })
		await settle()
		const cancel = screen.getByTestId('cancel')
		const primary = screen.getByTestId('primary')
		expect(cancel.getAttribute('data-dialog-key')).toBe('cancel')
		expect(cancel.querySelector('[data-dialog-chip]')?.textContent).toContain('esc')
		expect(primary.getAttribute('data-dialog-confirm')).toBe('enter')
		expect(primary.querySelector('[data-dialog-chip]')?.textContent).toContain('↵')
		expect(primary.getAttribute('aria-keyshortcuts')).toBe('Enter')
	})

	it('↵ in the dialog confirms an undoable destructive action', async () => {
		const onconfirm = vi.fn()
		render(Fixture, { destructive: true, undoable: true, onconfirm })
		await settle()
		const content = screen.getByTestId('content')
		content.focus()
		await fireEvent.keyDown(content, { key: 'Enter' })
		expect(onconfirm).toHaveBeenCalledOnce()
	})

	it('a destructive action that can’t be undone ignores ↵ and takes ⌘↵', async () => {
		const onconfirm = vi.fn()
		render(Fixture, { destructive: true, onconfirm })
		await settle()
		const primary = screen.getByTestId('primary')
		expect(primary.getAttribute('data-dialog-confirm')).toBe('mod-enter')
		expect(primary.querySelector('[data-dialog-chip]')?.textContent).toContain('⌘')
		const content = screen.getByTestId('content')
		await fireEvent.keyDown(content, { key: 'Enter' })
		expect(onconfirm).not.toHaveBeenCalled()
		await fireEvent.keyDown(content, { key: 'Enter', metaKey: true })
		expect(onconfirm).toHaveBeenCalledOnce()
	})

	it('↵ in a textarea types a line; ⌘↵ there confirms', async () => {
		const onconfirm = vi.fn()
		render(Fixture, { field: true, onconfirm })
		await settle()
		const area = screen.getByTestId('area')
		area.focus()
		await fireEvent.keyDown(area, { key: 'Enter' })
		expect(onconfirm).not.toHaveBeenCalled()
		await fireEvent.keyDown(area, { key: 'Enter', ctrlKey: true })
		expect(onconfirm).toHaveBeenCalledOnce()
		const field = screen.getByTestId('field')
		field.focus()
		await fireEvent.keyDown(field, { key: 'Enter' })
		expect(onconfirm).toHaveBeenCalledTimes(2)
	})

	it('← → move focus between the footer buttons', async () => {
		render(Fixture)
		await settle()
		const cancel = screen.getByTestId('cancel')
		cancel.focus()
		await fireEvent.keyDown(cancel, { key: 'ArrowRight' })
		expect(document.activeElement).toBe(screen.getByTestId('primary'))
		await fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' })
		expect(document.activeElement).toBe(screen.getByTestId('extra'))
		await fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
		expect(document.activeElement).toBe(screen.getByTestId('primary'))
	})

	it('↵ on the focused Cancel is the button’s, not the primary’s', async () => {
		const onconfirm = vi.fn()
		render(Fixture, { onconfirm })
		await settle()
		const cancel = screen.getByTestId('cancel')
		cancel.focus()
		await fireEvent.keyDown(cancel, { key: 'Enter' })
		expect(onconfirm).not.toHaveBeenCalled()
	})
})
