// Floating content in a shell (tooltips, menus, popovers, selects) collides with the shell's box,
// so a shell partway down a page or inside a clipped frame keeps its popups inside it.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import PopupBoundaryFixture from './PopupBoundaryFixture.test.svelte'
import PopupBoundaryProbe from './PopupBoundaryProbe.test.svelte'

afterEach(() => cleanup())

describe('popupBoundary', () => {
	it("is the shell's own element inside a DesktopShell", () => {
		let seen: Element | undefined
		const { container } = render(PopupBoundaryFixture, { seen: (b: Element | undefined) => (seen = b) })
		flushSync()
		expect(seen).toBe(container.querySelector('[data-parasol-desktop-shell]'))
	})
	it('is nothing outside one, so popups keep to the window', () => {
		let seen: Element | undefined | null = null
		render(PopupBoundaryProbe, { seen: (b: Element | undefined) => (seen = b) })
		flushSync()
		expect(seen).toBeUndefined()
	})
})
