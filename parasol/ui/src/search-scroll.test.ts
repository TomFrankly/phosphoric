// Typing in a list's search scrolls it back to the top (design rule 22).
import { describe, expect, it } from 'vitest'
import { scrollListToTop, searchScrollsToTop } from './search-scroll'

/** A scroller whose scrollTop can be read and written (jsdom doesn't lay out). */
function scroller(top = 0) {
	const el = document.createElement('div')
	let value = top
	Object.defineProperty(el, 'scrollTop', {
		get: () => value,
		set: (next: number) => (value = next),
	})
	return el
}

/** Runs the attachment as Svelte does: again, with the new value, each time the query changes. */
function attach(el: HTMLElement, query: unknown) {
	searchScrollsToTop(query)(el)
}

describe('searchScrollsToTop', () => {
	it('leaves a list where it opened', () => {
		const el = scroller(240)
		attach(el, '')
		expect(el.scrollTop).toBe(240)
	})

	it('scrolls back to the top when the query changes', () => {
		const el = scroller()
		attach(el, '')
		el.scrollTop = 300
		attach(el, 'a')
		expect(el.scrollTop).toBe(0)
		el.scrollTop = 120
		attach(el, 'au')
		expect(el.scrollTop).toBe(0)
		el.scrollTop = 80
		attach(el, '')
		expect(el.scrollTop).toBe(0)
	})

	it('does nothing when the attachment re-runs with the same query', () => {
		const el = scroller()
		attach(el, 'au')
		el.scrollTop = 90
		attach(el, 'au')
		expect(el.scrollTop).toBe(90)
	})

	it('reads the scroll offset once per query change, and never as it mounts or re-runs unchanged', () => {
		const el = document.createElement('div')
		let reads = 0
		let value = 0
		Object.defineProperty(el, 'scrollTop', {
			get: () => (reads++, value),
			set: (next: number) => (value = next),
		})
		attach(el, '')
		attach(el, '')
		expect(reads).toBe(0)
		attach(el, 'a')
		value = 40
		attach(el, 'au')
		expect(reads).toBe(2)
		expect(value).toBe(0)
	})

	it('scrolls an outer scroller when given one', () => {
		const list = scroller()
		const outer = scroller()
		searchScrollsToTop('', () => outer)(list)
		outer.scrollTop = 200
		list.scrollTop = 50
		searchScrollsToTop('x', () => outer)(list)
		expect(outer.scrollTop).toBe(0)
		expect(list.scrollTop).toBe(50)
	})
})

describe('scrollListToTop', () => {
	it('scrolls a list to its top and ignores a missing one', () => {
		const el = scroller(64)
		scrollListToTop(el)
		expect(el.scrollTop).toBe(0)
		expect(() => scrollListToTop(null)).not.toThrow()
	})

	it("doesn't write scrollTop when the list is already at the top (no scroll event)", () => {
		const el = document.createElement('div')
		let writes = 0
		Object.defineProperty(el, 'scrollTop', { get: () => 0, set: () => writes++ })
		scrollListToTop(el)
		expect(writes).toBe(0)
	})
})
