// TagList measures in its ResizeObserver's report, never while it mounts: a table drawing a
// screenful of rows used to force a style and layout pass per list (bench traces: most of a fast
// board or gallery scroll's style time). The report comes after the frame's layout, so all the
// lists drawn in a frame are read in one pass.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'

let report: ((entries: { target: Element }[]) => void) | undefined
const observed = new Set<Element>()
class FakeObserver {
	constructor(cb: (entries: { target: Element }[]) => void) {
		report = cb
	}
	observe(el: Element) {
		observed.add(el)
	}
	unobserve(el: Element) {
		observed.delete(el)
	}
	disconnect() {}
}

beforeEach(() => {
	vi.stubGlobal('ResizeObserver', FakeObserver)
})
afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})

const items = [{ label: 'Grass', hue: 'green' as const }, { label: 'Poison', hue: 'purple' as const }, { label: 'Fire' }]

describe('TagList measuring', () => {
	it('reads no layout while 50 lists mount, then measures each once in the observer report', async () => {
		const { default: TagList } = await import('./tag-list.svelte')
		const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect')
		const style = vi.spyOn(window, 'getComputedStyle')
		for (let i = 0; i < 50; i++) render(TagList, { items })
		flushSync()
		expect(rect).not.toHaveBeenCalled()
		expect(style).not.toHaveBeenCalled()
		// Each list's row and its "+N" are observed; one report holding both measures the list once.
		expect(observed.size).toBe(100)
		report!([...observed].map((target) => ({ target })))
		expect(style).toHaveBeenCalledTimes(50)
		// Three tags and the "+N", per list.
		expect(rect).toHaveBeenCalledTimes(50 * 4)
	})
})
