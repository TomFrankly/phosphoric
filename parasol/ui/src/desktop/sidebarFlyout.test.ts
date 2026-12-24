// Sidebar that tucks away (flourish 94): a hidden sidebar flies out over the page while the pointer
// is on the window's start edge or the header's button, and a shortcut hides and shows it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import Fixture from './SidebarFlyoutFixture.test.svelte'

class StubObserver {
	observe() {}
	unobserve() {}
	disconnect() {}
}

// jsdom has no Web Animations, and Svelte (5.61) holds a zero-length outro's last frame with one.
const hadAnimate = 'animate' in Element.prototype
beforeEach(() => {
	vi.useFakeTimers()
	vi.stubGlobal('ResizeObserver', StubObserver)
	vi.stubGlobal('IntersectionObserver', StubObserver)
	if (!hadAnimate) Element.prototype.animate = (() => ({ cancel() {}, finish() {}, onfinish: null as null })) as unknown as typeof Element.prototype.animate
})
afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
	cleanup()
	if (!hadAnimate) delete (Element.prototype as Partial<Element>).animate
})

const nav = () => document.querySelector<HTMLElement>('nav.parasol-sidebar')!
const edge = () => document.querySelector<HTMLElement>('.parasol-sidebar-edge')

describe('hidden sidebar parasol-out', () => {
	it('flies out from the window’s start edge and goes a beat after the pointer leaves', async () => {
		render(Fixture)
		expect(nav().dataset.mode).toBe('hidden')
		expect(nav().hasAttribute('data-peek')).toBe(false)
		await fireEvent.pointerEnter(edge()!)
		expect(nav().hasAttribute('data-peek')).toBe(true)
		// From the edge onto the sidebar: it stays.
		await fireEvent.pointerLeave(edge()!)
		await fireEvent.pointerEnter(nav())
		vi.advanceTimersByTime(500)
		flushSync()
		expect(nav().hasAttribute('data-peek')).toBe(true)
		await fireEvent.pointerLeave(nav())
		vi.advanceTimersByTime(500)
		flushSync()
		expect(nav().hasAttribute('data-peek')).toBe(false)
	})

	it('flies out from the header’s Show sidebar button too, and Escape lets it go', async () => {
		render(Fixture)
		await fireEvent.pointerEnter(document.querySelector('header .parasol-sidebar-show-button')!)
		expect(nav().hasAttribute('data-peek')).toBe(true)
		await fireEvent.keyDown(window, { key: 'Escape' })
		expect(nav().hasAttribute('data-peek')).toBe(false)
	})

	it('starts under the header’s Show sidebar button, so a press there docks it', async () => {
		render(Fixture)
		const show = document.querySelector<HTMLElement>('header .parasol-sidebar-show-button')!
		show.getBoundingClientRect = () => new DOMRect(8, 10, 28, 28)
		await fireEvent.pointerEnter(show)
		expect(nav().hasAttribute('data-peek')).toBe(true)
		expect(nav().style.getPropertyValue('--parasol-sidebar-peek-top')).toBe('38px')
		await fireEvent.click(show)
		expect(nav().dataset.mode).toBe('open')
	})

	it('has no edge and no parasol-out with flyout off', async () => {
		render(Fixture, { flyout: false })
		expect(edge()).toBeNull()
		// Nor from pointing at the header's Show sidebar button: only a click brings it back.
		const show = document.querySelector<HTMLElement>('header .parasol-sidebar-show-button')!
		await fireEvent.pointerEnter(show)
		vi.advanceTimersByTime(500)
		flushSync()
		expect(nav().hasAttribute('data-peek')).toBe(false)
		await fireEvent.click(show)
		expect(nav().dataset.mode).toBe('open')
	})

	it('docks when its own button is pressed in the parasol-out', async () => {
		render(Fixture)
		await fireEvent.pointerEnter(edge()!)
		await fireEvent.click(nav().querySelector('.parasol-sidebar-toggle')!)
		expect(nav().dataset.mode).toBe('open')
		expect(nav().hasAttribute('data-peek')).toBe(false)
	})
})

describe('Show sidebar hand-off', () => {
	it('puts the keyboard on the Show sidebar button in sight, not one in an inert part of the page', async () => {
		render(Fixture, { mode: 'open', covered: true })
		const own = nav().querySelector<HTMLElement>('.parasol-sidebar-toggle')!
		own.focus()
		await fireEvent.click(own)
		flushSync()
		await vi.runAllTimersAsync()
		expect(nav().dataset.mode).toBe('hidden')
		const [hidden, shown] = [...document.querySelectorAll<HTMLElement>('.parasol-sidebar-show-button')]
		expect(hidden.closest('[inert]')).not.toBeNull()
		expect(document.activeElement).toBe(shown)
	})
})

describe('sidebar shortcut', () => {
	it('hides and shows it with its keys, even from a text field', async () => {
		const { getByRole } = render(Fixture, { mode: 'open', keys: ['Mod+\\'] })
		const mac = /Mac/.test(navigator.platform)
		const press = (target: Window | Element) => fireEvent.keyDown(target, { key: '\\', code: 'Backslash', metaKey: mac, ctrlKey: !mac })
		await press(window)
		expect(nav().dataset.mode).toBe('hidden')
		await press(getByRole('textbox', { name: 'Search' }))
		expect(nav().dataset.mode).toBe('open')
	})

	it('takes no key by default, and leaves one the app already took', async () => {
		render(Fixture, { mode: 'open' })
		await fireEvent.keyDown(window, { key: '\\', code: 'Backslash', metaKey: true, ctrlKey: true })
		expect(nav().dataset.mode).toBe('open')
		cleanup()
		render(Fixture, { mode: 'open', keys: ['Mod+\\'] })
		const taken = new KeyboardEvent('keydown', { key: '\\', code: 'Backslash', metaKey: true, ctrlKey: true, cancelable: true, bubbles: true })
		taken.preventDefault()
		window.dispatchEvent(taken)
		flushSync()
		expect(nav().dataset.mode).toBe('open')
	})
})
