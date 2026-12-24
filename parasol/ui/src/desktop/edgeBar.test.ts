/** edgeBar: a hidden bar gives up its room and comes back at the window edge; showHideLabel. */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './EdgeBarFixture.test.svelte'
import { showHideLabel } from './edgeBar'

afterEach(() => cleanup())

const bar = () => screen.getByTestId('bar')
// jsdom has no PointerEvent: a MouseEvent of that type carries clientY.
const move = async (y: number) => {
	window.dispatchEvent(new MouseEvent('pointermove', { clientY: y }))
	await tick()
}

describe('edgeBar', () => {
	it('shown by default, untouched', () => {
		render(Fixture)
		expect(bar().style.transform).toBe('')
		expect(bar().hasAttribute('inert')).toBe(false)
		expect(bar().hasAttribute('data-edge-hidden')).toBe(false)
	})

	it('hidden: no room, out of the tab order, back while the pointer is at the bottom edge', async () => {
		const r = render(Fixture, { hidden: true })
		expect(bar().style.transform).not.toBe('')
		expect(bar().hasAttribute('inert')).toBe(true)
		expect(bar().hasAttribute('data-edge-hidden')).toBe(true)
		await move(window.innerHeight - 10)
		expect(bar().style.transform).toBe('')
		expect(bar().hasAttribute('inert')).toBe(false)
		await move(window.innerHeight / 2)
		expect(bar().style.transform).not.toBe('')
		// Shown again: it stays, wherever the pointer is.
		await r.rerender({ hidden: false })
		await tick()
		expect(bar().style.transform).toBe('')
		await move(10)
		expect(bar().style.transform).toBe('')
	})

	it('a top bar comes back at the top edge', async () => {
		render(Fixture, { hidden: true, edge: 'top' })
		await move(window.innerHeight - 10)
		expect(bar().style.transform).not.toBe('')
		await move(5)
		expect(bar().style.transform).toBe('')
		expect(bar().style.transform).toBe('')
	})

	it('leaving the window hides it again', async () => {
		render(Fixture, { hidden: true })
		await move(window.innerHeight - 1)
		expect(bar().hasAttribute('inert')).toBe(false)
		document.body.dispatchEvent(new MouseEvent('pointerout', { bubbles: true, relatedTarget: null }))
		expect(bar().hasAttribute('inert')).toBe(true)
	})
})

describe('showHideLabel', () => {
	it('says what the command will do, as macOS does', () => {
		expect(showHideLabel('Toolbar', true)).toBe('Hide Toolbar')
		expect(showHideLabel('Status Bar', false)).toBe('Show Status Bar')
	})
})
