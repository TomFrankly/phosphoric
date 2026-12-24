// DockPane `collapse` shut as it mounts (no room in the row): it was never seen open, so it starts
// shut at once instead of easing shut from its saved width. Flybase's right pane mounts with a page
// opened full page in a narrow window, and its ease made the page grow sideways for 150ms.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { createRawSnippet, flushSync, tick } from 'svelte'
import DockPane from './DockPane.svelte'

const text = createRawSnippet(() => ({ render: () => '<p>pane</p>' }))
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))
const width = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')

afterEach(() => {
	cleanup()
	if (width) Object.defineProperty(Element.prototype, 'clientWidth', width)
	localStorage.clear()
})

async function mount(row: number) {
	Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get: () => row })
	const props = $state({ side: 'end' as const, open: true, size: 380, min: 280, room: 640, collapse: true, label: 'Right pane width', children: text })
	const { container } = render(DockPane, { props })
	flushSync()
	await tick()
	return { props, dock: () => container.querySelector<HTMLElement>('.parasol-dock')! }
}

describe('DockPane mounting with no room', () => {
	it('starts shut without easing (no width transition on its first frames)', async () => {
		const { dock } = await mount(540)
		expect(dock().hasAttribute('data-open')).toBe(false)
		expect(dock().hasAttribute('data-instant'), 'shut at once').toBe(true)
	})

	it('eases again once it has settled: opening and shutting later still slide', async () => {
		const { props, dock } = await mount(1400)
		expect(dock().hasAttribute('data-open')).toBe(true)
		await frame()
		await frame()
		await tick()
		expect(dock().hasAttribute('data-instant')).toBe(false)
		props.open = false
		flushSync()
		expect(dock().hasAttribute('data-instant')).toBe(false)
	})

	it('`ease={false}` stays instant', async () => {
		Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get: () => 1400 })
		const { container } = render(DockPane, { props: { side: 'end', open: true, ease: false, label: 'Pane width', children: text } })
		flushSync()
		await frame()
		await frame()
		await tick()
		expect(container.querySelector('.parasol-dock')!.hasAttribute('data-instant')).toBe(true)
	})
})
