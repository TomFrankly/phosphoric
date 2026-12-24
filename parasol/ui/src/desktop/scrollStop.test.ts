// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { markScrolls, needsStop } from './scrollStop'

/** A box that scrolls (or not) by its sizes, as jsdom does no layout. */
function box(html: string, scrolls: boolean) {
	const el = document.createElement('div')
	el.style.overflowY = 'auto'
	el.innerHTML = html
	Object.defineProperty(el, 'clientHeight', { value: 100 })
	Object.defineProperty(el, 'scrollHeight', { value: scrolls ? 300 : 100 })
	document.body.append(el)
	return el
}

describe('scrollStop', () => {
	it('a region that scrolls with nothing focusable inside needs its own tab stop', () => {
		expect(needsStop(box('<p>Release notes</p>', true))).toBe(true)
	})
	it('one that holds a button or a link, or does not scroll, does not', () => {
		expect(needsStop(box('<button>Copy</button>', true))).toBe(false)
		expect(needsStop(box('<a href="/x">x</a>', true))).toBe(false)
		expect(needsStop(box('<p>Short</p>', false))).toBe(false)
	})
	it('a disabled button or a tabindex -1 element is no stop', () => {
		expect(needsStop(box('<button disabled>Copy</button><div tabindex="-1">x</div>', true))).toBe(true)
	})
})

describe('markScrolls', () => {
	it('marks the axis it scrolls on, follows a change in its content, and clears on removal', async () => {
		const el = document.createElement('div')
		el.style.overflowX = 'auto'
		el.style.overflowY = 'auto'
		let tall = 100
		Object.defineProperty(el, 'clientHeight', { value: 100 })
		Object.defineProperty(el, 'scrollHeight', { get: () => tall })
		Object.defineProperty(el, 'clientWidth', { value: 200 })
		Object.defineProperty(el, 'scrollWidth', { value: 200 })
		document.body.append(el)
		const stop = markScrolls()(el)
		// Grown to fit its rows: nothing to scroll, so no mark and the wheel goes on to the page.
		expect(el.hasAttribute('data-scrolls-y')).toBe(false)
		tall = 400
		el.append(document.createElement('p'))
		await new Promise((r) => setTimeout(r))
		expect(el.hasAttribute('data-scrolls-y')).toBe(true)
		expect(el.hasAttribute('data-scrolls-x')).toBe(false)
		stop()
		expect(el.hasAttribute('data-scrolls-y')).toBe(false)
	})

	it('a box that only clips is never marked', () => {
		const el = document.createElement('div')
		el.style.overflowX = 'hidden'
		el.style.overflowY = 'hidden'
		Object.defineProperty(el, 'clientHeight', { value: 100 })
		Object.defineProperty(el, 'scrollHeight', { value: 400 })
		document.body.append(el)
		markScrolls()(el)
		expect(el.hasAttribute('data-scrolls-y')).toBe(false)
	})
})
