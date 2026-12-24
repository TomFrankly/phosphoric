// SidePane: the right pane's rules. With no room, the window shuts it; opened by
// someone, it floats over the main area, and a click outside or Escape on its button shuts it.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import Fixture from './SidePaneFixture.test.svelte'

const width = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')

afterEach(() => {
	cleanup()
	if (width) Object.defineProperty(Element.prototype, 'clientWidth', width)
	localStorage.clear()
})

/** A row `row` px wide: 400 has no room for a 280px pane beside 280px of main area, 1200 has. */
async function mount(row: number, open: boolean) {
	Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get: () => row })
	const state = $state({ open })
	const { container, getByTestId } = render(Fixture, { props: { state } })
	flushSync()
	await tick()
	const dock = () => container.querySelector<HTMLElement>('.parasol-dock')!
	const settle = async () => {
		flushSync()
		await tick()
		await new Promise((r) => setTimeout(r, 0))
		flushSync()
	}
	return { state, dock, getByTestId, settle }
}

describe('SidePane', () => {
	it('docks beside the main area when there is room', async () => {
		const { dock } = await mount(1200, true)
		expect(dock().hasAttribute('data-open')).toBe(true)
		expect(dock().hasAttribute('data-floating')).toBe(false)
	})

	it('with no room, the window shuts it rather than floating it', async () => {
		const { state, dock } = await mount(400, true)
		expect(state.open).toBe(false)
		expect(dock().hasAttribute('data-floating')).toBe(false)
	})

	it('opened by someone with no room, it floats; a click in the main area shuts it', async () => {
		const { state, dock, getByTestId, settle } = await mount(400, false)
		state.open = true
		await settle()
		expect(dock().hasAttribute('data-floating')).toBe(true)
		expect(getByTestId('floating').textContent).toBe('true')
		getByTestId('text').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
		await settle()
		expect(state.open).toBe(false)
	})

	it('a click on its own button is not a click outside', async () => {
		const { state, getByTestId, settle } = await mount(400, false)
		state.open = true
		await settle()
		getByTestId('toggle').dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
		await settle()
		expect(state.open).toBe(true)
	})

	it('Escape with the keyboard on its button shuts it', async () => {
		const { state, getByTestId, settle } = await mount(400, false)
		state.open = true
		await settle()
		getByTestId('toggle').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
		await settle()
		expect(state.open).toBe(false)
	})
})
