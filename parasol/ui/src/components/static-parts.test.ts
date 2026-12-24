// The kit's in-place parts (Popover.ContentStatic, Dialog.Scrim, Dialog.Panel): the Data Picker
// popover and the Capturing dialog place and draw themselves, and take only the semantics.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './static-parts.fixture.test.svelte'

afterEach(cleanup)

describe('Popover.ContentStatic', () => {
	it('is a dialog in place, with its own markup, placed by the caller', async () => {
		render(Fixture)
		await tick()
		const pop = screen.getByTestId('pop')
		expect(pop.getAttribute('role')).toBe('dialog')
		expect(pop.getAttribute('data-slot')).toBe('popover-content-static')
		expect(pop.getAttribute('data-state')).toBe('open')
		expect(pop.className).toBe('mine')
		// Not portaled: it stays where it was rendered, and has no Floating UI wrapper.
		expect(pop.parentElement?.hasAttribute('data-bits-floating-content-wrapper')).toBe(false)
		expect(pop.closest('body > div')).not.toBeNull()
	})

	it('leaves focus, Esc and outside clicks to the caller', async () => {
		render(Fixture)
		await tick()
		const input = screen.getByTestId('pop-input')
		input.focus()
		expect(document.activeElement).toBe(input)
		await fireEvent.keyDown(input, { key: 'Escape' })
		await fireEvent.pointerDown(screen.getByTestId('before'))
		await fireEvent.pointerUp(screen.getByTestId('before'))
		await tick()
		expect(screen.getByTestId('pop')).toBeTruthy()
		expect(document.activeElement).toBe(input)
	})
})

describe('Dialog.Scrim and Dialog.Panel', () => {
	it('stay mounted while closed, without Bits UI catching clicks', async () => {
		render(Fixture, { dialogOpen: false })
		await tick()
		const scrim = screen.getByTestId('scrim')
		const panel = screen.getByTestId('panel')
		expect(scrim.getAttribute('data-state')).toBe('closed')
		expect(panel.getAttribute('data-state')).toBe('closed')
		expect(scrim.style.pointerEvents).toBe('')
		expect(panel.style.pointerEvents).toBe('')
	})

	it('give the open panel the dialog role, and move no focus', async () => {
		const onopen = vi.fn()
		render(Fixture, { dialogOpen: true, onopen })
		await tick()
		const panel = screen.getByTestId('panel')
		expect(panel.getAttribute('role')).toBe('dialog')
		expect(panel.getAttribute('aria-modal')).toBe('true')
		expect(panel.getAttribute('data-slot')).toBe('dialog-panel')
		expect(screen.getByTestId('scrim').getAttribute('data-slot')).toBe('dialog-scrim')
		expect(document.activeElement).not.toBe(screen.getByTestId('panel-button'))
	})

	it('are not closed by Esc or a click on the scrim', async () => {
		render(Fixture, { dialogOpen: true })
		await tick()
		const panel = screen.getByTestId('panel')
		await fireEvent.keyDown(panel, { key: 'Escape' })
		await fireEvent.pointerDown(screen.getByTestId('scrim'))
		await tick()
		expect(panel.getAttribute('data-state')).toBe('open')
	})
})
