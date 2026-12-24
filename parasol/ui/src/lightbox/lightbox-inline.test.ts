// The lightbox inline (`inline`): in a page's box, not over the window. It's a group there, with
// no close button, scroll lock or focus move, and leaves Escape and Tab to the page.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMediaLightbox } from './lightbox'

class FakeImage {
	naturalWidth = 400
	naturalHeight = 300
	decoding = ''
	referrerPolicy = ''
	onload: (() => void) | null = null
	onerror: (() => void) | null = null
	set src(_: string) {
		queueMicrotask(() => this.onload?.())
	}
}

const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
	vi.stubGlobal('Image', FakeImage)
	vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: false }) as MediaQueryList)
	vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => setTimeout(() => cb(0), 0) as unknown as number)
})
afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
	document.body.innerHTML = ''
})

describe('lightbox inline', () => {
	it('is a group in its box: no close button, no scroll lock, Escape left to the page, and close empties it at once', async () => {
		// It follows its box's size (jsdom has no ResizeObserver).
		const observed: Element[] = []
		vi.stubGlobal('ResizeObserver', class { observe = (el: Element) => observed.push(el); disconnect = () => observed.splice(0) })
		const host = document.body.appendChild(document.createElement('div'))
		const lb = createMediaLightbox(document, host, { inline: true })
		const root = host.querySelector<HTMLElement>('.media-lightbox')!
		expect(root.getAttribute('role')).toBe('group')
		expect(root.hasAttribute('aria-modal')).toBe(false)
		expect(root.classList.contains('is-inline')).toBe(true)
		expect(root.querySelector('[aria-label="Close image preview"]')).toBeNull()
		const before = document.activeElement
		const overflow = document.documentElement.style.overflow
		lb.open({ src: 'a.png' })
		await flush()
		await flush()
		expect(root.hidden).toBe(false)
		expect(document.activeElement).toBe(before)
		expect(observed).toHaveLength(1)
		expect(document.documentElement.style.overflow).toBe(overflow)
		const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
		root.dispatchEvent(esc)
		expect(esc.defaultPrevented).toBe(false)
		expect(root.hidden).toBe(false)
		lb.close()
		expect(root.hidden).toBe(true)
		expect(observed).toHaveLength(0)
	})
})
