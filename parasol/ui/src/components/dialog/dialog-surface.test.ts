import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './DialogSurfaceFixture.test.svelte'
import DangerFixture from './DialogDangerFixture.test.svelte'
import { confirmTextMatches, containedDismisses, dangerBlockedReason, normalizeConfirmText, surfaceDismisses, surfaceMotionMs } from './dialog-rules'
import { setKitHost } from '../../host'

setKitHost({ animationDuration: () => 0 })

const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await tick()
		await new Promise((r) => setTimeout(r, 20))
	}
}
// Bits UI arms its outside-click listener a moment after the pointer down, and counts a press
// as outside only off the content's rect (all zeros in jsdom): press at (500, 500).
// jsdom has no PointerEvent: a MouseEvent of that type carries the coordinates.
const at = { bubbles: true, cancelable: true, composed: true, clientX: 500, clientY: 500, button: 0 }
const press = async (el: Element) => {
	el.dispatchEvent(new MouseEvent('pointerdown', at))
	await new Promise((r) => setTimeout(r, 30))
	el.dispatchEvent(new MouseEvent('pointerup', at))
	el.dispatchEvent(new MouseEvent('click', at))
	await settle()
}

// jsdom lays nothing out: give fields a box so rule 18's "first visible field" finds them.
beforeEach(() => {
	vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
})
afterEach(() => {
	vi.restoreAllMocks()
	cleanup()
})

describe('surface close rules (dialog-rules.ts)', () => {
	it('only a pointer down on its own scrim closes it', () => {
		const overlay = document.createElement('div')
		const inner = document.createElement('span')
		overlay.append(inner)
		const elsewhere = document.createElement('button')
		expect(surfaceDismisses(overlay, overlay)).toBe(true)
		expect(surfaceDismisses(inner, overlay)).toBe(true)
		expect(surfaceDismisses(elsewhere, overlay)).toBe(false)
		expect(surfaceDismisses(null, overlay)).toBe(false)
		expect(surfaceDismisses(overlay, null)).toBe(false)
	})

	it('inside a container, the page outside it closes it too, but not a menu or toast floating there', () => {
		const box = document.createElement('div')
		const overlay = document.createElement('div')
		const inBox = document.createElement('button')
		box.append(overlay, inBox)
		const page = document.createElement('a')
		const layer = document.createElement('div')
		layer.setAttribute('data-parasol-floating-layer', '')
		const item = document.createElement('div')
		layer.append(item)
		const menu = document.createElement('div')
		menu.setAttribute('role', 'menu')
		const menuItem = document.createElement('div')
		menu.append(menuItem)
		document.body.append(box, page, layer, menu)
		expect(containedDismisses(overlay, overlay, box)).toBe(true)
		expect(containedDismisses(inBox, overlay, box)).toBe(false)
		expect(containedDismisses(page, overlay, box)).toBe(true)
		expect(containedDismisses(item, overlay, box)).toBe(false)
		expect(containedDismisses(menuItem, overlay, box)).toBe(false)
		expect(containedDismisses(page, overlay, null)).toBe(false)
		box.remove()
		page.remove()
		layer.remove()
		menu.remove()
	})

	it('takes motionMs, else 0 with Disable animations, else the tokens', () => {
		expect(surfaceMotionMs(90, undefined)).toBe(90)
		expect(surfaceMotionMs(-5, undefined)).toBe(0)
		expect(surfaceMotionMs(undefined, { getAnimationDuration: () => 0 })).toBe(0)
		expect(surfaceMotionMs(undefined, { getAnimationDuration: () => 300 })).toBeUndefined()
		expect(surfaceMotionMs(undefined, undefined)).toBeUndefined()
	})
})

describe('danger levels: type the name', () => {
	it('ignores case, curly quotes, compatibility forms and spacing', () => {
		expect(confirmTextMatches('tom\'s library', 'Tom’s Library')).toBe(true)
		expect(confirmTextMatches('  Tom’s   Library ', "Tom's Library")).toBe(true)
		expect(confirmTextMatches('ＴＯＭ', 'tom')).toBe(true)
		expect(confirmTextMatches('Tom', 'Tom’s Library')).toBe(false)
		expect(confirmTextMatches('', '')).toBe(false)
		expect(normalizeConfirmText('“Quoted”')).toBe('"quoted"')
	})

	it('says why the action is disabled until it matches', () => {
		expect(dangerBlockedReason('type', '', 'Recipes')).toBe('Type Recipes to confirm')
		expect(dangerBlockedReason('type', 'recipes', 'Recipes')).toBeNull()
		expect(dangerBlockedReason('confirm', '', 'Recipes')).toBeNull()
	})
})

describe('Dialog.Content look="surface"', () => {
	it('is a labeled modal on the card box, with a scrim, sized by size', async () => {
		render(Fixture, { size: 'sm' })
		await settle()
		const content = screen.getByTestId('content')
		expect(content.getAttribute('role')).toBe('dialog')
		expect(content.hasAttribute('data-parasol-surface')).toBe(true)
		expect(content.getAttribute('data-size')).toBe('sm')
		expect(content.hasAttribute('data-side')).toBe(false)
		expect(content.getAttribute('aria-labelledby')).toBe(screen.getByText('Rename flow').id)
		const box = content.closest('[data-slot="dialog-card-box"]')!
		expect(box.querySelector('[data-slot="dialog-overlay"]')?.hasAttribute('data-parasol-surface')).toBe(true)
		// Parts drop the kit classes and carry the surface look.
		for (const id of ['header', 'body']) {
			const part = screen.getByTestId(id)
			expect(part.hasAttribute('data-parasol-surface'), id).toBe(true)
			expect(part.className, id).not.toMatch(/gap-2|flex-col/)
		}
		// Disable animations (getAnimationDuration 0 in the mock) turns the motion off.
		expect(content.getAttribute('style')).toContain('--parasol-modal-duration: 0ms')
	})

	it('solid: marked so the look keeps it a solid card under see-through panels; see-through by default', async () => {
		render(Fixture)
		await settle()
		expect(screen.getByTestId('content').hasAttribute('data-parasol-solid')).toBe(false)
		cleanup()
		render(Fixture, { solid: true })
		await settle()
		const content = screen.getByTestId('content')
		expect(content.hasAttribute('data-parasol-solid')).toBe(true)
		// Only the card: the scrim and the layout box stay as they are.
		expect(content.closest('[data-slot="dialog-card-box"]')!.querySelector('[data-slot="dialog-overlay"]')?.hasAttribute('data-parasol-solid')).toBe(false)
	})

	it('opens with focus in its first field (rule 18)', async () => {
		render(Fixture)
		await settle()
		expect(document.activeElement).toBe(screen.getByTestId('field'))
	})

	it('Esc closes it and focus goes back to the trigger', async () => {
		const onOpenChange = vi.fn()
		render(Fixture, { open: false, onOpenChange })
		await settle()
		const trigger = screen.getByTestId('trigger')
		trigger.focus()
		await press(trigger)
		expect(screen.getByTestId('content')).toBeTruthy()
		await fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
		await settle()
		expect(onOpenChange).toHaveBeenLastCalledWith(false)
		expect(document.activeElement).toBe(trigger)
	})

	it('a click outside it that is not its scrim leaves it open', async () => {
		const onOpenChange = vi.fn()
		render(Fixture, { onOpenChange })
		await settle()
		await press(screen.getByTestId('outside'))
		await press(screen.getByTestId('body'))
		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('a click on its scrim closes it', async () => {
		const onOpenChange = vi.fn()
		render(Fixture, { onOpenChange })
		await settle()
		const overlay = screen.getByTestId('content').closest('[data-slot="dialog-card-box"]')!.querySelector('[data-slot="dialog-overlay"]')!
		await press(overlay)
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('a nested menu: Esc closes the menu, not the dialog; picking an item leaves it open', async () => {
		const onOpenChange = vi.fn()
		render(Fixture, { withMenu: true, onOpenChange })
		await settle()
		const trigger = screen.getByTestId('menu-trigger')
		trigger.focus()
		await fireEvent.keyDown(trigger, { key: 'Enter' })
		await settle()
		const menu = screen.queryByTestId('menu')
		expect(menu, 'menu opened').toBeTruthy()
		await fireEvent.keyDown(document.activeElement ?? menu!, { key: 'Escape' })
		await settle()
		expect(screen.queryByTestId('menu')).toBeNull()
		expect(onOpenChange).not.toHaveBeenCalled()
		// Open it again and pick an item: the dialog stays.
		await fireEvent.keyDown(trigger, { key: 'Enter' })
		await settle()
		await press(screen.getByTestId('menu-item'))
		// Then a click back in the dialog.
		await press(screen.getByTestId('body'))
		expect(onOpenChange).not.toHaveBeenCalled()
	})
})

describe('menu rows', () => {
	it('the current choice is a check, and a row is marked for the fill-only keyboard highlight', async () => {
		render(Fixture, { withMenu: true })
		await settle()
		const trigger = screen.getByTestId('menu-trigger')
		trigger.focus()
		await fireEvent.keyDown(trigger, { key: 'Enter' })
		await settle()
		const name = screen.getByTestId('menu-radio-name')
		const date = screen.getByTestId('menu-radio-date')
		expect(name.querySelector('[data-slot="dropdown-menu-radio-item-indicator"] svg')).toBeTruthy()
		expect(date.querySelector('[data-slot="dropdown-menu-radio-item-indicator"] svg')).toBeNull()
		expect(name.classList.contains('parasol-menu-row')).toBe(true)
	})
})

describe('Sheet.Content', () => {
	it('is the surface on the bottom edge by default', async () => {
		render(Fixture, { sheet: true })
		await settle()
		const content = screen.getByTestId('content')
		expect(content.getAttribute('data-side')).toBe('bottom')
		expect(content.hasAttribute('data-size')).toBe(false)
		expect(content.closest('[data-slot="dialog-card-box"]')!.querySelector('[data-slot="dialog-layout"]')?.getAttribute('data-side')).toBe('bottom')
	})
})

describe('Dialog.Danger', () => {
	it('level="type": armed only once the name is typed; ⌘↵ does nothing before', async () => {
		const onconfirm = vi.fn()
		render(DangerFixture, { level: 'type', onconfirm })
		await settle()
		const content = screen.getByTestId('danger')
		const field = screen.getByRole('textbox') as HTMLInputElement
		expect(document.activeElement).toBe(field)
		const action = content.querySelector<HTMLElement>('[data-danger-action]')!
		expect(action.getAttribute('aria-disabled')).toBe('true')
		await fireEvent.keyDown(field, { key: 'Enter', metaKey: true })
		await press(action)
		expect(onconfirm).not.toHaveBeenCalled()
		await fireEvent.input(field, { target: { value: 'tom’s library' } })
		await settle()
		expect(action.hasAttribute('aria-disabled')).toBe(false)
		await press(action)
		expect(onconfirm).toHaveBeenCalledOnce()
	})

	it('level="confirm": opens on Cancel; ↵ alone does not confirm', async () => {
		const onconfirm = vi.fn()
		render(DangerFixture, { level: 'confirm', onconfirm })
		await settle()
		expect(document.activeElement?.getAttribute('data-dialog-key')).toBe('cancel')
		const content = screen.getByTestId('danger')
		await fireEvent.keyDown(content, { key: 'Enter' })
		await settle()
		expect(onconfirm).not.toHaveBeenCalled()
		expect(content.querySelector('[data-danger-action]')?.getAttribute('data-dialog-confirm')).toBe('mod-enter')
	})

	it('confirm runs before the dialog closes, so a target cleared on close is still there', async () => {
		let target: string | null = 'draft'
		const seen: (string | null)[] = []
		const calls: string[] = []
		render(DangerFixture, {
			level: 'confirm',
			onconfirm: () => {
				calls.push('confirm')
				seen.push(target)
			},
			onOpenChange: (o: boolean) => {
				calls.push(`open:${o}`)
				if (!o) target = null
			},
		})
		await settle()
		await press(screen.getByTestId('danger').querySelector<HTMLElement>('[data-danger-action]')!)
		expect(seen).toEqual(['draft'])
		expect(calls[0]).toBe('confirm')
		expect(calls).toContain('open:false')
		expect(target).toBeNull()
	})

	it('a count leads its label in one left-aligned line ("38 flows"), not a column of its own', async () => {
		render(DangerFixture, { level: 'confirm' })
		await settle()
		const rows = [...screen.getByTestId('danger').querySelectorAll('.parasol-danger-list li')]
		const texts = rows.map((li) => li.querySelector(':scope > span'))
		expect(texts.map((span) => span?.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['38 flows', '12,480 captures in history', 'Your Notion pages stay in Notion.'])
		expect(texts[0]?.querySelector('b')?.textContent).toBe('38')
		expect(rows[0].querySelector(':scope > b')).toBeNull()
	})
})
