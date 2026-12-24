import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './DialogCardFixture.test.svelte'
import { setKitHost } from '../../host'

setKitHost({ animationDuration: () => 0 })

const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await tick()
		await new Promise((r) => setTimeout(r, 20))
	}
}

afterEach(() => cleanup())

describe('Dialog.Content placement="card" look="parasol"', () => {
	it('is a labeled modal dialog on the card box, drawn by the data-parasol-dialog tokens', async () => {
		render(Fixture)
		await settle()
		const content = screen.getByTestId('content')
		expect(content.getAttribute('role')).toBe('dialog')
		expect(content.getAttribute('data-placement')).toBe('card')
		expect(content.getAttribute('data-parasol-dialog')).toBe('confirm')
		const title = screen.getByText('Archive Flow?')
		expect(content.getAttribute('aria-labelledby')).toBe(title.id)
		expect(title.getAttribute('data-parasol-dialog')).toBe('confirm')
		// In the floating layer, inside the card box, over its own overlay.
		const box = content.closest('[data-slot="dialog-card-box"]')
		expect(box?.parentElement?.hasAttribute('data-parasol-floating-layer')).toBe(true)
		expect(box?.querySelector('[data-slot="dialog-overlay"]')?.getAttribute('data-parasol-dialog')).toBe('confirm')
		// look="parasol" drops the kit's classes (no footer band or line).
		const footer = screen.getByTestId('footer')
		expect(footer.getAttribute('data-parasol-dialog')).toBe('confirm')
		expect(footer.className).not.toMatch(/border-t|bg-muted/)
	})

	it('Escape closes it and focus goes back to returnFocus()', async () => {
		const back = document.createElement('button')
		back.textContent = 'Trigger'
		document.body.append(back)
		const onOpenChange = vi.fn()
		render(Fixture, { returnTo: back, onOpenChange })
		await settle()
		screen.getByText('Archive').focus()
		await fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
		await settle()
		expect(onOpenChange).toHaveBeenCalledWith(false)
		expect(document.activeElement).toBe(back)
		back.remove()
	})

	it('unmounted while open, it puts focus on returnFocus() even when what opened it is gone', async () => {
		const [first, opener, back] = ['button', 'button', 'button'].map((tag) => document.createElement(tag))
		document.body.append(first, opener, back)
		opener.focus()
		const { unmount } = render(Fixture, { returnTo: back })
		await settle()
		opener.remove()
		unmount()
		await settle()
		expect(document.activeElement).toBe(back)
		first.remove()
		back.remove()
	})

	it('a click in the floating layer (an app menu) is not an outside click', async () => {
		const onOpenChange = vi.fn()
		render(Fixture, { onOpenChange })
		await settle()
		const item = screen.getByTestId('menu-item')
		await fireEvent.pointerDown(item)
		await fireEvent.pointerUp(item)
		await fireEvent.click(item)
		await settle()
		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('makes everything outside it inert while open, and gives it back on close', async () => {
		const app = document.createElement('main')
		app.innerHTML = '<button>Behind</button>'
		const toast = document.createElement('div')
		toast.setAttribute('data-parasol-toast', '')
		document.body.append(app, toast)
		const { component } = render(Fixture, { open: true })
		await settle()
		expect(app.hasAttribute('inert')).toBe(true)
		expect(app.getAttribute('aria-hidden')).toBe('true')
		expect(screen.getByTestId('menu-item').closest('[inert]')).not.toBeNull()
		expect(toast.hasAttribute('inert')).toBe(false)
		expect(screen.getByTestId('content').closest('[inert]')).toBeNull()
		await fireEvent.keyDown(screen.getByText('Archive'), { key: 'Escape' })
		await settle()
		expect(app.hasAttribute('inert')).toBe(false)
		expect(app.hasAttribute('aria-hidden')).toBe(false)
		void component
		app.remove()
		toast.remove()
	})
})
