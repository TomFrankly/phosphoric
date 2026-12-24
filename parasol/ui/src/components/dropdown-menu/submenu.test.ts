// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { SubmenuControl } from './submenu'

function control() {
	let open = false
	const root = { open: true, close: vi.fn(), tab: vi.fn(), tabbed: null as { back: boolean } | null }
	const sub = new SubmenuControl(
		() => open,
		(next) => (open = next),
		root,
	)
	return { sub, root, isOpen: () => open }
}

describe('SubmenuControl', () => {
	it('opens on request', () => {
		const { sub, isOpen } = control()
		sub.request(true)
		expect(isOpen()).toBe(true)
	})

	it("turns down Bits UI's own closes (hover away, focus on another row)", () => {
		const { sub, isOpen } = control()
		sub.request(true)
		sub.request(false)
		expect(isOpen()).toBe(true)
	})

	it('lets a permitted close through, once', async () => {
		const { sub, isOpen } = control()
		sub.request(true)
		sub.permit()
		sub.request(false)
		expect(isOpen()).toBe(false)
		sub.request(true)
		await Promise.resolve()
		sub.request(false)
		expect(isOpen()).toBe(true)
	})

	it('closes itself and returns focus to its row', () => {
		const { sub, isOpen } = control()
		const row = document.createElement('div')
		row.tabIndex = -1
		document.body.append(row)
		sub.trigger = row
		sub.request(true)
		sub.close({ focusTrigger: true })
		expect(isOpen()).toBe(false)
		expect(document.activeElement).toBe(row)
		row.remove()
	})
})

describe('one flyout at a time', () => {
	it('replace closes at once and drops the exit transition', () => {
		const { sub, isOpen } = control()
		sub.content = document.createElement('div')
		sub.request(true)
		sub.replace()
		expect(isOpen()).toBe(false)
		// Menus leave on a transition (motion.css): none is what skips the fade.
		expect(sub.content.style.transition).toBe('none')
	})
	it('only a submenu that opened later closes it (a late notice from the old one does nothing)', () => {
		const first = control()
		const second = control()
		first.sub.request(true)
		second.sub.request(true)
		// The first one's notice arrives after the second opened: the second stays.
		second.sub.replace(first.sub)
		expect(second.isOpen()).toBe(true)
		first.sub.replace(second.sub)
		expect(first.isOpen()).toBe(false)
	})
	it('a row can be found by its element, so a rest on it opens its submenu', async () => {
		const { registerSubmenuRow, submenuOfRow } = await import('./submenu')
		const { sub } = control()
		const row = document.createElement('div')
		const off = registerSubmenuRow(row, sub)
		expect(submenuOfRow(row)).toBe(sub)
		off()
		expect(submenuOfRow(row)).toBeUndefined()
	})
	it('replace leaves a closed submenu alone', () => {
		const { sub, isOpen } = control()
		sub.replace()
		expect(isOpen()).toBe(false)
	})
})

describe('submenuPlacement', () => {
	it('opens beside its row when it fits on the right or the left', async () => {
		const { submenuPlacement } = await import('./submenu')
		expect(submenuPlacement({ left: 100, right: 300 }, 200, 1000)).toBe('beside')
		expect(submenuPlacement({ left: 700, right: 980 }, 200, 1000)).toBe('beside')
	})
	it('opens below its row when neither side has room (a phone)', async () => {
		const { submenuPlacement } = await import('./submenu')
		expect(submenuPlacement({ left: 40, right: 340 }, 220, 375)).toBe('below')
		expect(submenuPlacement({ left: 40, right: 340 }, 220, 375, 0)).toBe('below')
		expect(submenuPlacement({ left: 0, right: 150 }, 220, 375, 0)).toBe('beside')
	})
	it("measures the room inside a shell's box, not the whole window", async () => {
		const { submenuPlacement } = await import('./submenu')
		// A shell from x=600 to x=1000 in a 1440px window: a row from 650 to 900 has no room either side.
		expect(submenuPlacement({ left: 650, right: 900 }, 200, 1440)).toBe('beside')
		expect(submenuPlacement({ left: 650, right: 900 }, 200, 1000, 8, 600)).toBe('below')
	})
})
