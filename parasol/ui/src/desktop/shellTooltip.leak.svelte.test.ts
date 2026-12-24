// runtime-tooltip-leak: the list of tipped elements must never keep a removed row alive. Opening
// and closing documents leaked ~566 nodes a cycle through it (ItemTitle's title spans with their
// fadeTruncate observers).
import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import Rows from './ShellTooltipRowsFixture.test.svelte'
import { shellTooltip, shellTipped, shellTippedCount } from './shellTooltip.svelte'

setFlagsFromString('--expose-gc')
const gc = runInNewContext('gc') as () => void

afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
})

const rowsOf = (n: number, round: number) => Array.from({ length: n }, (_, i) => ({ id: `r${(i + round) % (n + 3)}`, title: `Row ${i} of round ${round}` }))

describe('shellTooltip: no leak', () => {
	it('mounting, re-rendering and unmounting keyed rows empties the list and disconnects their observers', async () => {
		// The fadeTruncate observers on title spans, and which of them were disconnected.
		const watching = new Set<MutationObserver>()
		const stopped = new Set<MutationObserver>()
		const observe = MutationObserver.prototype.observe
		const disconnect = MutationObserver.prototype.disconnect
		vi.spyOn(MutationObserver.prototype, 'observe').mockImplementation(function (this: MutationObserver, target, options) {
			if (target instanceof Element && target.classList.contains('dv-title-text')) watching.add(this)
			return observe.call(this, target, options)
		})
		vi.spyOn(MutationObserver.prototype, 'disconnect').mockImplementation(function (this: MutationObserver) {
			stopped.add(this)
			return disconnect.call(this)
		})
		const before = shellTippedCount()
		for (let round = 0; round < 20; round++) {
			const props = $state({ rows: rowsOf(25, round) })
			render(Rows, { props })
			// Re-render: new titles, rows reordered, some keys gone and some new.
			props.rows = rowsOf(25, round + 1).reverse()
			flushSync()
			props.rows = rowsOf(20, round + 2)
			flushSync()
			expect(shellTipped()).toHaveLength(20)
			cleanup()
			await tick()
		}
		expect(shellTippedCount()).toBe(before)
		expect(shellTipped()).toHaveLength(0)
		// Every fadeTruncate observer that was made was disconnected.
		expect(watching.size).toBeGreaterThan(20 * 25)
		expect([...watching].filter((o) => !stopped.has(o))).toHaveLength(0)
	})

	it('a row removed without its teardown is not kept alive by the list', async () => {
		let ref: WeakRef<HTMLElement>
		;(() => {
			const el = document.createElement('span')
			document.body.append(el)
			shellTooltip('A title')(el) // never torn down, as a row the page dropped some other way
			ref = new WeakRef(el)
			el.remove()
		})()
		expect(shellTipped()).not.toContain(ref!.deref())
		for (let i = 0; i < 5 && ref!.deref(); i++) {
			await new Promise((r) => setTimeout(r, 0))
			gc()
		}
		expect(ref!.deref()).toBeUndefined()
		expect(shellTippedCount()).toBe(0)
	})
})
