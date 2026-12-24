// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fitBar, refitBar } from './fit-bar'

/** What each form of a fake bar needs, fullest first. */
const NEED = [1016, 581, 483, 370, 198]

/** A bar `width` wide whose content needs NEED[step]; `onSet` runs as Svelte's effects would, inside the step's flush. */
function fakeBar(width: number, onSet?: (bar: HTMLElement) => void) {
	let step = 0
	const bar = document.createElement('div')
	Object.defineProperty(bar, 'clientWidth', { get: () => width })
	Object.defineProperty(bar, 'offsetWidth', { get: () => (bar.style.width === 'max-content' ? NEED[step] : width) })
	document.body.append(bar)
	const attach = fitBar({
		steps: 4,
		step: () => step,
		set: (n) => {
			step = n
			onSet?.(bar)
		},
	})
	return { bar, attach, step: () => step }
}

describe('fitBar', () => {
	// Like the browser's, it reports once as it starts watching: that is the bar's first fit.
	vi.stubGlobal(
		'ResizeObserver',
		class {
			started = false
			constructor(private report: () => void) {}
			observe() {
				if (this.started) return
				this.started = true
				this.report()
			}
			disconnect() {}
		},
	)

	it('mounts in the largest form that fits', () => {
		const b = fakeBar(286)
		b.attach(b.bar)
		expect(b.step()).toBe(4)
		const c = fakeBar(500)
		c.attach(c.bar)
		expect(c.step()).toBe(2)
	})

	// A refit asked for while the bar was still being measured left it in
	// a form too wide for it (step 1 in a 286px bar), and it stayed that way.
	it('a refit asked for mid-fit waits, and the bar still ends in the form that fits', () => {
		let asked = false
		const b = fakeBar(286, (bar) => {
			if (asked) return
			asked = true
			refitBar(bar)
		})
		b.attach(b.bar)
		expect(b.step()).toBe(4)
	})

	it('min keeps the bar at that form or smaller while a popup is open, and refitBar lets it grow after', () => {
		let min = 2
		let step = 0
		const bar = document.createElement('div')
		Object.defineProperty(bar, 'clientWidth', { get: () => 700 })
		Object.defineProperty(bar, 'offsetWidth', { get: () => (bar.style.width === 'max-content' ? NEED[step] : 700) })
		fitBar({ steps: 4, step: () => step, set: (n) => (step = n), min: () => min })(bar)
		expect(step).toBe(2)
		min = 0
		refitBar(bar)
		expect(step).toBe(1)
	})

	// PageHeader's title ellipsized while its actions kept their full labels (the help desk's
	// "Two-factor codes are…" beside "Close conversation"): with `within`, the bar steps down until
	// the whole header fits, title and all, and only then does the title give way.
	it('within: steps down until the whole box fits, not just the bar', () => {
		const TITLE = 244
		let step = 0
		const bar = document.createElement('div')
		const box = document.createElement('header')
		box.append(bar)
		// The bar alone has 600px beside a squeezed title, so on its own it would keep step 1 (581).
		Object.defineProperty(bar, 'clientWidth', { get: () => 600 })
		Object.defineProperty(bar, 'offsetWidth', { get: () => (bar.style.width === 'max-content' ? NEED[step] : 600) })
		Object.defineProperty(box, 'offsetWidth', { get: () => (box.style.width === 'max-content' ? TITLE + NEED[step] : 785) })
		fitBar({ steps: 4, step: () => step, set: (n) => (step = n), within: () => box })(bar)
		// 244 + 483 fits 785; 244 + 581 doesn't.
		expect(step).toBe(2)
		// The box is measured as a plain box (a size container has no content width), then put back.
		expect(box.style.containerType).toBe('')
	})

	// Fitting inside the attachment's setup flushed Svelte mid-flush and threw; the first fit
	// is now the ResizeObserver's, so attaching alone sets no step.
	it('leaves the first fit to the ResizeObserver', () => {
		const real = globalThis.ResizeObserver
		vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
		const b = fakeBar(286)
		b.attach(b.bar)
		expect(b.step()).toBe(0)
		vi.stubGlobal('ResizeObserver', real)
	})

	it('watches children added later', async () => {
		const watched: Element[] = []
		const real = globalThis.ResizeObserver
		vi.stubGlobal('ResizeObserver', class { observe(el: Element) { watched.push(el) } disconnect() {} })
		const b = fakeBar(1200)
		b.attach(b.bar)
		const late = document.createElement('button')
		b.bar.append(late)
		await Promise.resolve()
		expect(watched).toContain(late)
		vi.stubGlobal('ResizeObserver', real)
	})
})
