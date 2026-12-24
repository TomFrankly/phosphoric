// keepScrollGutter (scroll-gutter.ts): swaps Bits UI's body padding for the kept scrollbar and a held
// page while it locks.
// The layout itself (nothing moves) is checked in Chromium by apps/catalog/tests/scroll-lock.spec.ts.
import { describe, expect, it } from 'vitest'
import { keepScrollGutter } from './scroll-gutter'

/** What Bits UI's body scroll lock writes when the viewport has a 15px scrollbar. */
function bitsLock(padding = 15) {
	document.body.style.setProperty('padding-right', `${padding}px`)
	document.body.style.setProperty('margin-right', '0px')
	document.body.style.setProperty('--scrollbar-width', '15px')
	document.body.style.setProperty('overflow', 'hidden')
}

/** What it writes back from its snapshot when the lock comes off. */
function bitsUnlock(before: Record<string, string> = {}) {
	for (const prop of ['padding-right', 'margin-right', '--scrollbar-width', 'overflow']) {
		if (before[prop]) document.body.style.setProperty(prop, before[prop])
		else document.body.style.removeProperty(prop)
	}
}

const settle = () => new Promise((resolve) => setTimeout(resolve))
const root = document.documentElement

const held = () => [root.style.getPropertyValue('overflow-y'), document.body.style.position, document.body.style.top, document.body.style.bottom]

describe('keepScrollGutter', () => {
	// jsdom doesn't scroll; the hold's release scrolls back.
	window.scrollTo = (() => {}) as typeof window.scrollTo
	keepScrollGutter()

	it('keeps the scrollbar and holds the page instead of padding <body> while Bits locks', async () => {
		bitsLock()
		await settle()
		expect(held()).toEqual(['scroll', 'fixed', '0px', '0px'])
		expect(document.body.style.getPropertyValue('padding-right')).toBe('')
		expect(document.body.style.getPropertyValue('margin-right')).toBe('')
		// The lock itself stays.
		expect(document.body.style.getPropertyValue('overflow')).toBe('hidden')

		bitsUnlock()
		await settle()
		expect(held()).toEqual(['', '', '', ''])
		expect(root.getAttribute('style') ?? '').toBe('')
		expect(document.body.getAttribute('style') ?? '').toBe('')
	})

	it('takes off the padding a second overlay adds while the page is held (a menu in a dialog)', async () => {
		bitsLock()
		await settle()
		expect(held()).toEqual(['scroll', 'fixed', '0px', '0px'])
		// Bits pads <body> again for the second lock, measuring the kept scrollbar.
		document.body.style.setProperty('padding-right', '15px')
		document.body.style.setProperty('margin-right', '0px')
		await settle()
		expect(document.body.style.getPropertyValue('padding-right')).toBe('')
		expect(document.body.style.getPropertyValue('margin-right')).toBe('')
		expect(held()).toEqual(['scroll', 'fixed', '0px', '0px'])

		bitsUnlock()
		await settle()
		expect(held()).toEqual(['', '', '', ''])
		expect(document.body.getAttribute('style') ?? '').toBe('')
	})

	it("keeps the page's own body padding and its own styles after", async () => {
		root.style.setProperty('overflow-y', 'auto')
		document.body.style.setProperty('padding-right', '2rem')
		document.body.style.setProperty('position', 'relative')
		await settle()
		bitsLock(47)
		await settle()
		expect(document.body.style.getPropertyValue('padding-right')).toBe('2rem')
		expect(held()).toEqual(['scroll', 'fixed', '0px', '0px'])

		bitsUnlock({ 'padding-right': '2rem' })
		await settle()
		expect(document.body.style.getPropertyValue('padding-right')).toBe('2rem')
		expect(held()).toEqual(['auto', 'relative', '', ''])
		root.removeAttribute('style')
		document.body.removeAttribute('style')
		await settle()
	})

	// <body> becomes the scroller at the page's offset rather than moving up by it, so a sticky
	// header in the page stays at the top of the window while a menu is open.
	it('holds the page by scrolling <body> to its offset, not by moving <body> up', async () => {
		const to: unknown[] = []
		const was = window.scrollTo
		let bodyTop = 0
		Object.defineProperty(document.body, 'scrollTop', { get: () => bodyTop, set: (v: number) => void (bodyTop = v), configurable: true })
		Object.defineProperty(window, 'scrollY', { value: 120, configurable: true })
		window.scrollTo = ((options: unknown) => void to.push(options)) as typeof window.scrollTo
		try {
			bitsLock()
			await settle()
			expect(document.body.style.top).toBe('0px')
			expect(document.body.style.bottom).toBe('0px')
			expect(bodyTop).toBe(120)
			bitsUnlock()
			await settle()
			expect(to).toEqual([{ left: 0, top: 120, behavior: 'instant' }])
		} finally {
			window.scrollTo = was
			delete (document.body as { scrollTop?: number }).scrollTop
			Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
		}
	})

	it('leaves a page that is already held (a full-screen view) as it is', async () => {
		document.body.style.setProperty('position', 'fixed')
		await settle()
		bitsLock()
		await settle()
		expect(document.body.style.getPropertyValue('padding-right')).toBe('')
		expect(root.style.getPropertyValue('overflow-y')).toBe('')
		bitsUnlock()
		await settle()
		expect(document.body.style.position).toBe('fixed')
		document.body.removeAttribute('style')
		await settle()
	})

	it('leaves a lock alone when Bits added no padding (overlay scrollbars, short pages)', async () => {
		document.body.style.setProperty('overflow', 'hidden')
		document.body.style.setProperty('pointer-events', 'none')
		await settle()
		expect(held()).toEqual(['', '', '', ''])
		document.body.removeAttribute('style')
		await settle()
	})
})
