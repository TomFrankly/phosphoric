import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fullscreen, fullscreenLabel } from './fullscreen.svelte'

/** jsdom has no Fullscreen API: a stand-in that behaves as a browser's (an element, and the event). */
let element: Element | null = null
function install({ refuse = false } = {}) {
	Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => element })
	Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => true })
	document.documentElement.requestFullscreen = vi.fn(async () => {
		if (refuse) throw new TypeError('Permissions check failed')
		element = document.documentElement
		document.dispatchEvent(new Event('fullscreenchange'))
	})
	document.exitFullscreen = vi.fn(async () => {
		element = null
		document.dispatchEvent(new Event('fullscreenchange'))
	})
}

beforeEach(() => {
	element = null
	install()
})
afterEach(() => {
	element = null
})

describe('fullscreen', () => {
	it('enters, exits and toggles the real Fullscreen API', async () => {
		expect(fullscreen.supported).toBe(true)
		expect(fullscreen.on).toBe(false)
		expect(await fullscreen.enter()).toBe(true)
		expect(document.documentElement.requestFullscreen).toHaveBeenCalledOnce()
		expect(fullscreen.on).toBe(true)
		expect(await fullscreen.toggle()).toBe(false)
		expect(document.exitFullscreen).toHaveBeenCalledOnce()
		expect(fullscreen.on).toBe(false)
		expect(await fullscreen.toggle()).toBe(true)
		expect(fullscreen.on).toBe(true)
	})

	it('follows the browser when full screen is left another way (Esc)', async () => {
		await fullscreen.enter()
		expect(fullscreen.on).toBe(true)
		// The browser leaves full screen by itself: only the event says so.
		element = null
		document.dispatchEvent(new Event('fullscreenchange'))
		expect(fullscreen.on).toBe(false)
	})

	it('stays as it was when the browser refuses', async () => {
		install({ refuse: true })
		expect(await fullscreen.enter()).toBe(false)
		expect(fullscreen.on).toBe(false)
	})

	it('names the command for what it will do', () => {
		expect(fullscreenLabel(false)).toBe('Full Screen')
		expect(fullscreenLabel(true)).toBe('Exit Full Screen')
	})
})
