// esc-layer: Esc closes the top layer only.
import { afterEach, describe, expect, it } from 'vitest'
import { escClosedLayer, escLayerOpen, watchEscLayers } from './esc-layer'

afterEach(() => document.body.replaceChildren())

const esc = (target: Element, onBubble: (e: KeyboardEvent) => void) => {
	const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
	window.addEventListener('keydown', onBubble, { once: true })
	target.dispatchEvent(event)
	return event
}

describe('esc-layer', () => {
	it('an open menu takes Esc before the screen; a layer that holds the screen does not', () => {
		const dialog = document.createElement('div')
		dialog.setAttribute('role', 'dialog')
		const pane = document.createElement('div')
		dialog.append(pane)
		document.body.append(dialog)
		expect(escLayerOpen(pane)).toBe(false)
		const menu = document.createElement('div')
		menu.setAttribute('data-parasol-menu', '')
		menu.setAttribute('data-state', 'open')
		document.body.append(menu)
		expect(escLayerOpen(pane)).toBe(true)
		menu.setAttribute('data-state', 'closed')
		expect(escLayerOpen(pane)).toBe(false)
	})

	it('remembers the layer that closed itself before the screen heard the Esc', () => {
		watchEscLayers(window)
		const pane = document.createElement('div')
		const menu = document.createElement('div')
		menu.setAttribute('role', 'menu')
		document.body.append(pane, menu)
		// The menu closes on the way down, as Bits UI's does; the screen hears it after.
		menu.addEventListener('keydown', () => menu.remove())
		let screenClosed = false
		esc(menu, (e) => (screenClosed = !escClosedLayer(e, pane)))
		expect(screenClosed).toBe(false)
		// The next Esc, with no menu open, is the screen's.
		esc(pane, (e) => (screenClosed = !escClosedLayer(e, pane)))
		expect(screenClosed).toBe(true)
	})
})
