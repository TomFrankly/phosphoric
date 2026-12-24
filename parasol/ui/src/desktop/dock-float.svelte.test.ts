// DockPane `float`: shut while floating, it stays over the main area until its width has eased to
// 0 (in the row again at once, it squeezed the document beside it while it shut).
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { createRawSnippet, flushSync, tick } from 'svelte'
import DockPane from './DockPane.svelte'

const text = createRawSnippet(() => ({ render: () => '<p>pane</p>' }))
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))
const width = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')

afterEach(() => {
	cleanup()
	delete (HTMLElement.prototype as { getAnimations?: unknown }).getAnimations
	if (width) Object.defineProperty(Element.prototype, 'clientWidth', width)
	localStorage.clear()
})

async function mount() {
	// A 400px row: a 280px pane and 280px of room don't both fit, so it floats.
	Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get: () => 400 })
	let finish = () => {}
	HTMLElement.prototype.getAnimations = function () {
		return this.classList.contains('parasol-dock-clip') ? [{ finished: new Promise<void>((r) => (finish = r)) } as unknown as Animation] : []
	}
	const props = $state({ side: 'end' as const, open: true, size: 280, min: 280, room: 280, float: true, label: 'Details width', children: text })
	const { container } = render(DockPane, { props })
	flushSync()
	await tick()
	const dock = () => container.querySelector<HTMLElement>('.parasol-dock')!
	return { props, dock, finish: () => finish() }
}

describe('DockPane float', () => {
	it('floats when the row has no room for it', async () => {
		const { dock } = await mount()
		expect(dock().hasAttribute('data-floating')).toBe(true)
	})

	it('shut, it stays floating until its width has eased to 0', async () => {
		const { props, dock, finish } = await mount()
		props.open = false
		flushSync()
		expect(dock().hasAttribute('data-open')).toBe(false)
		expect(dock().hasAttribute('data-floating')).toBe(true)
		await frame()
		await tick()
		expect(dock().hasAttribute('data-floating')).toBe(true)
		finish()
		await tick()
		await tick()
		flushSync()
		expect(dock().hasAttribute('data-floating')).toBe(false)
	})

	it('opened again while it shuts, it is still floating and stays so', async () => {
		const { props, dock, finish } = await mount()
		props.open = false
		flushSync()
		props.open = true
		flushSync()
		finish()
		await tick()
		expect(dock().hasAttribute('data-floating')).toBe(true)
	})
})
