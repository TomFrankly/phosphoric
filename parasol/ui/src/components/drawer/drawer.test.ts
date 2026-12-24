import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './DrawerFixture.test.svelte'
import {
	CLOSE_DISTANCE,
	FLING_SPEED,
	RUBBER_LIMIT,
	dragClip,
	dragOffset,
	drawerRelease,
	releaseVelocity,
	rubberBand,
} from './drawer-drag'
import { setKitHost } from '../../host'

setKitHost({ animationDuration: () => 0 })

const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await tick()
		await new Promise((r) => setTimeout(r, 20))
	}
}
// jsdom has no PointerEvent: a MouseEvent of that type carries the coordinates.
const pointer = (type: string, y: number) =>
	Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: 200, clientY: y, button: 0 }), { pointerId: 1 })
const press = async (el: Element) => {
	el.dispatchEvent(pointer('pointerdown', 500))
	await new Promise((r) => setTimeout(r, 30))
	el.dispatchEvent(pointer('pointerup', 500))
	el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
	await settle()
}

afterEach(() => {
	vi.restoreAllMocks()
	cleanup()
})

describe('drawer drag (drawer-drag.ts)', () => {
	const range = 200

	it('a slow drag down past the close point closes it; a short one snaps back', () => {
		expect(drawerRelease({ from: 'default', offset: range + CLOSE_DISTANCE + 1, range })).toBe('close')
		expect(drawerRelease({ from: 'default', offset: range + 40, range })).toBe('default')
		expect(drawerRelease({ from: 'default', offset: range + 60, range, closeDistance: 50 })).toBe('close')
	})

	it('a drag up expands it once it has risen a quarter of the way', () => {
		expect(drawerRelease({ from: 'default', offset: range * 0.8, range })).toBe('default')
		expect(drawerRelease({ from: 'default', offset: range * 0.7, range })).toBe('expanded')
		// From expanded it stays until it has dropped a quarter of the way.
		expect(drawerRelease({ from: 'expanded', offset: range * 0.2, range })).toBe('expanded')
		expect(drawerRelease({ from: 'expanded', offset: range * 0.3, range })).toBe('default')
		// Dragged from expanded all the way down past the close point.
		expect(drawerRelease({ from: 'expanded', offset: range + CLOSE_DISTANCE + 1, range })).toBe('close')
	})

	it('a fling goes one snap its way', () => {
		const fast = FLING_SPEED + 0.1
		expect(drawerRelease({ from: 'default', offset: range + 10, range, velocity: fast })).toBe('close')
		expect(drawerRelease({ from: 'expanded', offset: 10, range, velocity: fast })).toBe('default')
		expect(drawerRelease({ from: 'default', offset: range - 10, range, velocity: -fast })).toBe('expanded')
	})

	it('without an expanded snap it only stays or closes', () => {
		expect(drawerRelease({ from: 'default', offset: -30, range: 0 })).toBe('default')
		expect(drawerRelease({ from: 'default', offset: -30, range, expandable: false })).toBe('default')
		expect(drawerRelease({ from: 'default', offset: 10, range: 0, velocity: -1 })).toBe('default')
		expect(drawerRelease({ from: 'default', offset: CLOSE_DISTANCE + 1, range: 0 })).toBe('close')
	})

	it('past its last snap the card follows less and less', () => {
		expect(rubberBand(0)).toBe(0)
		expect(rubberBand(-10)).toBe(0)
		expect(rubberBand(10)).toBeLessThan(10)
		expect(rubberBand(10_000)).toBeLessThan(RUBBER_LIMIT)
		expect(dragOffset(-50, range)).toBeGreaterThan(-RUBBER_LIMIT)
		expect(dragOffset(-50, range)).toBeLessThan(0)
		// Below the top it follows the pointer.
		expect(dragOffset(120, range)).toBe(120)
		// Can't expand: the default snap is the top.
		expect(dragOffset(range - 50, range, false)).toBeGreaterThan(range - RUBBER_LIMIT)
	})

	it('clips the tall card to the default card until it rises', () => {
		expect(dragClip(range, range)).toBe(range)
		expect(dragClip(range + 80, range)).toBe(range)
		expect(dragClip(50, range)).toBe(50)
		expect(dragClip(-10, range)).toBe(0)
	})

	it('measures the speed over the last moves', () => {
		expect(releaseVelocity([])).toBe(0)
		expect(releaseVelocity([{ y: 0, t: 0 }, { y: 100, t: 100 }])).toBe(1)
		// Older samples than the window don't count.
		expect(releaseVelocity([{ y: 0, t: 0 }, { y: 500, t: 400 }, { y: 520, t: 440 }])).toBe(0.5)
	})
})

describe('Drawer', () => {
	it('is the surface bottom Sheet, marked as a drawer with a handle, at the default snap', async () => {
		render(Fixture)
		await settle()
		const content = screen.getByTestId('content')
		expect(content.getAttribute('role')).toBe('dialog')
		expect(content.getAttribute('data-side')).toBe('bottom')
		expect(content.hasAttribute('data-drawer')).toBe(true)
		expect(content.getAttribute('data-snap')).toBe('default')
		expect(content.getAttribute('aria-labelledby')).toBe(screen.getByText('Playlists').id)
		const handle = content.querySelector('[data-slot="drawer-handle"]')!
		expect(handle.hasAttribute('data-drawer-drag')).toBe(true)
		expect(handle.getAttribute('aria-hidden')).toBe('true')
		expect(screen.getByTestId('header').hasAttribute('data-drawer-drag')).toBe(true)
		expect(screen.getByTestId('body').hasAttribute('data-parasol-surface')).toBe(true)
	})

	it('opens and closes with bind:open and Drawer.Close', async () => {
		const onOpenChange = vi.fn()
		render(Fixture, { open: false, onOpenChange })
		await settle()
		expect(screen.queryByTestId('content')).toBeNull()
		await fireEvent.click(screen.getByTestId('opener'))
		await settle()
		expect(screen.getByTestId('content')).toBeTruthy()
		await fireEvent.click(screen.getByTestId('close'))
		await settle()
		expect(onOpenChange).toHaveBeenLastCalledWith(false)
		expect(screen.queryByTestId('content')).toBeNull()
	})

	it('Esc closes it', async () => {
		const onOpenChange = vi.fn()
		render(Fixture, { onOpenChange })
		await settle()
		await fireEvent.keyDown(document.activeElement ?? screen.getByTestId('content'), { key: 'Escape' })
		await settle()
		expect(onOpenChange).toHaveBeenLastCalledWith(false)
	})

	it('a click on its scrim closes it; a press in the card does not', async () => {
		const onOpenChange = vi.fn()
		render(Fixture, { onOpenChange })
		await settle()
		await press(screen.getByTestId('body'))
		expect(onOpenChange).not.toHaveBeenCalled()
		const overlay = screen.getByTestId('content').closest('[data-slot="dialog-card-box"]')!.querySelector('[data-slot="dialog-overlay"]')!
		await press(overlay)
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('bind:expanded moves it to the expanded snap, and it opens at the default one again', async () => {
		const r = render(Fixture)
		await settle()
		await r.rerender({ expanded: true })
		await settle()
		expect(screen.getByTestId('content').getAttribute('data-snap')).toBe('expanded')
		await r.rerender({ open: false })
		await settle()
		await r.rerender({ open: true })
		await settle()
		expect(screen.getByTestId('content').getAttribute('data-snap')).toBe('default')
	})

	it('a drag down the handle closes it (jsdom has no layout, so it only closes)', async () => {
		const onOpenChange = vi.fn()
		render(Fixture, { onOpenChange })
		await settle()
		const handle = screen.getByTestId('content').querySelector('[data-slot="drawer-handle"]')!
		handle.dispatchEvent(pointer('pointerdown', 100))
		handle.dispatchEvent(pointer('pointermove', 150))
		handle.dispatchEvent(pointer('pointermove', 400))
		handle.dispatchEvent(pointer('pointerup', 400))
		await settle()
		expect(onOpenChange).toHaveBeenLastCalledWith(false)
	})

	it('a control in the header takes the press instead of starting a drag', async () => {
		const onOpenChange = vi.fn()
		render(Fixture, { onOpenChange })
		await settle()
		const button = screen.getByTestId('header-button')
		button.dispatchEvent(pointer('pointerdown', 100))
		button.dispatchEvent(pointer('pointermove', 400))
		button.dispatchEvent(pointer('pointerup', 400))
		await settle()
		expect(onOpenChange).not.toHaveBeenCalled()
		expect(screen.getByTestId('content').style.translate).toBe('')
	})
})
