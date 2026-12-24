// DockPane `fill`: full page grows the pane over the row from its edge and shrinks
// it back, instead of a page popping in over the view. The pane keeps its place in the row (what's
// beside keeps its width under it), the clip lies over the row, and the phases say where it is.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { createRawSnippet, flushSync, tick } from 'svelte'
import DockPane from './DockPane.svelte'

const text = createRawSnippet(() => ({ render: () => '<p>page</p>' }))
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))

afterEach(() => {
	cleanup()
	delete (HTMLElement.prototype as { getAnimations?: unknown }).getAnimations
	localStorage.clear()
})

function mount(fill = false) {
	const props = $state({ side: 'end' as const, open: true, size: 400, fill, label: 'Page width', children: text })
	const { container } = render(DockPane, { props })
	flushSync()
	const dock = () => container.querySelector<HTMLElement>('.parasol-dock')!
	const clip = () => container.querySelector<HTMLElement>('.parasol-dock-clip')!
	return { props, dock, clip }
}

describe('DockPane fill', () => {
	it('stays a pane beside the content by default', () => {
		const { dock, clip } = mount()
		expect(dock().dataset.fill).toBeUndefined()
		expect(clip().style.width).toBe('400px')
	})

	it('starting filled, it is full at once', () => {
		const { dock, clip } = mount(true)
		expect(dock().dataset.fill).toBe('full')
		expect(clip().style.width).toBe('100%')
		// Its place in the row keeps the pane's width, so what's beside it doesn't reflow underneath.
		expect(dock().style.width).toBe('400px')
	})

	it('grows, is full once the ease ends, then shrinks back and is a pane again', async () => {
		let finish = () => {}
		const finished = new Promise<void>((r) => (finish = r))
		;(HTMLElement.prototype as { getAnimations?: unknown }).getAnimations = function (this: HTMLElement) {
			return this.classList.contains('parasol-dock-clip') ? [{ finished }] : []
		}
		const { props, dock, clip } = mount()
		props.fill = true
		flushSync()
		expect(dock().dataset.fill).toBe('grow')
		expect(clip().style.width).toBe('100%')
		await frame()
		finish()
		await finished
		await tick()
		flushSync()
		expect(dock().dataset.fill).toBe('full')

		delete (HTMLElement.prototype as { getAnimations?: unknown }).getAnimations
		props.fill = false
		flushSync()
		// Shrinking: still over the row (so the body follows the clip), back to its width.
		expect(dock().dataset.fill).toBe('shrink')
		expect(clip().style.width).toBe('400px')
		await frame()
		flushSync()
		expect(dock().dataset.fill).toBeUndefined()
		expect(dock().style.width).toBe('')
	})

})
