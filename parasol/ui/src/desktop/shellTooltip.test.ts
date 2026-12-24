/** The desktop shells' tooltip: the kit Tooltip's timing and keys, without a host overlay layer. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './ShellTooltipFixture.test.svelte'
import { TOOLTIP_DELAY_MS, TOOLTIP_SKIP_DELAY_MS } from '../components/tooltip/tooltip.variants'
import { resetTooltipWindow, tooltips } from '../components/tooltip/tooltip-rules.svelte'
import { overrideShellTip, quietShellTooltips, shellTipOf, shellTipped } from './shellTooltip.svelte'
import { rememberFocus } from '../restore-focus'

class StubObserver {
	observe() {}
	unobserve() {}
	disconnect() {}
}

beforeEach(() => {
	vi.useFakeTimers()
	vi.stubGlobal('ResizeObserver', StubObserver)
	vi.stubGlobal('IntersectionObserver', StubObserver)
})

afterEach(async () => {
	tooltips.enabled = true
	resetTooltipWindow()
	// Let a warm spell from the last test run out.
	await vi.advanceTimersByTimeAsync(TOOLTIP_SKIP_DELAY_MS + 50)
	vi.useRealTimers()
	vi.unstubAllGlobals()
	cleanup()
	document.body.innerHTML = ''
})

const tip = () => document.querySelector('[data-parasol-shell-tooltip]')

async function hover(testid: string) {
	await fireEvent.mouseEnter(screen.getByTestId(testid))
	await fireEvent.mouseMove(screen.getByTestId(testid))
	await tick()
}

describe('shellTooltip', () => {
	it('opens after the kit delay, not before', async () => {
		render(Fixture)
		await hover('plain')
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS - 50)
		expect(tip()).toBeNull()
		await vi.advanceTimersByTimeAsync(100)
		expect(tip()?.textContent).toContain('Reload')
		expect(tip()?.getAttribute('role')).toBe('tooltip')
	})

	it('draws a shortcut as key caps, not text', async () => {
		render(Fixture)
		await hover('keys')
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()?.querySelector('span.whitespace-pre-line')?.textContent).toBe('Fit everything')
		expect([...(tip()?.querySelectorAll('kbd') ?? [])].map((k) => k.textContent)).toEqual(['⇧', '1'])
	})

	it('closes on leave and on Escape, and the next opens at once inside the skip delay', async () => {
		render(Fixture)
		await hover('plain')
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()).not.toBeNull()
		await fireEvent.keyDown(window, { key: 'Escape' })
		await vi.advanceTimersByTimeAsync(100)
		expect(tip()).toBeNull()
		await hover('keys')
		await vi.advanceTimersByTimeAsync(10)
		expect(tip()?.textContent).toContain('Fit everything')
	})

	it('lists every tipped element, and a dev tool can change or take away a tip in place', async () => {
		render(Fixture)
		const plain = screen.getByTestId('plain')
		expect(shellTipped()).toEqual(expect.arrayContaining([plain, screen.getByTestId('keys')]))
		overrideShellTip(plain, 'Reload the page')
		expect(shellTipOf(plain)?.text).toBe('Reload the page')
		await hover('plain')
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()?.textContent).toContain('Reload the page')
		overrideShellTip(plain, null)
		expect(shellTipOf(plain)).toBeUndefined()
		overrideShellTip(plain, undefined)
		expect(shellTipOf(plain)?.text).toBe('Reload')
	})

	it('opens on focus the user moves with Tab, not on focus code puts back', async () => {
		render(Fixture)
		const plain = screen.getByTestId('plain')
		// Tab to the button: the tip opens.
		await fireEvent.keyDown(document.body, { key: 'Tab' })
		plain.focus()
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()?.textContent).toContain('Reload')
		// A palette opens from it and Esc closes it; focus goes back to the button.
		const restore = rememberFocus()
		plain.blur()
		await vi.advanceTimersByTimeAsync(600)
		expect(tip()).toBeNull()
		await fireEvent.keyDown(document.body, { key: 'Escape' })
		restore()
		expect(document.activeElement).toBe(plain)
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()).toBeNull()
		// Code restoring focus right after a Tab doesn't open it either.
		plain.blur()
		await fireEvent.keyDown(document.body, { key: 'Tab' })
		restore()
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()).toBeNull()
	})

	it('closes a tip opened by focus when the pointer moves elsewhere or the page scrolls', async () => {
		render(Fixture)
		const plain = screen.getByTestId('plain')
		await fireEvent.keyDown(document.body, { key: 'Tab' })
		plain.focus()
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()).not.toBeNull()
		await fireEvent.pointerMove(plain)
		await vi.advanceTimersByTimeAsync(50)
		expect(tip()).not.toBeNull()
		await fireEvent.pointerMove(screen.getByTestId('keys'))
		await vi.advanceTimersByTimeAsync(600)
		expect(tip()).toBeNull()
		plain.blur()
		await fireEvent.keyDown(document.body, { key: 'Tab' })
		plain.focus()
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()).not.toBeNull()
		await fireEvent.scroll(document)
		await vi.advanceTimersByTimeAsync(600)
		expect(tip()).toBeNull()
	})

	it('opens on the pointer moving over it, not on a mouseenter from an overlay closing above it', async () => {
		render(Fixture)
		const plain = screen.getByTestId('plain')
		await fireEvent.mouseEnter(plain)
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()).toBeNull()
		await fireEvent.mouseMove(plain)
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()?.textContent).toContain('Reload')
	})

	it("draws a SidebarItem's shortcut as key caps, not as text in brackets", async () => {
		render(Fixture)
		const row = document.querySelector<HTMLElement>('[data-testid="sidebar-search"]') ?? screen.getByText('Search commands').closest<HTMLElement>('button, a, [role]')!
		await fireEvent.mouseEnter(row)
		await fireEvent.mouseMove(row)
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()?.querySelector('span.whitespace-pre-line')?.textContent).toBe('Search commands')
		expect([...(tip()?.querySelectorAll('kbd') ?? [])].map((k) => k.textContent)).toEqual(['⌘', 'K'])
	})

	describe('when a tooltip may show', () => {
		// jsdom's pointer events carry no position; a MouseEvent of the same type does.
		const pointerAt = async (x: number, y: number) => {
			window.dispatchEvent(new MouseEvent('pointermove', { clientX: x, clientY: y }))
			await tick()
		}
		const leave = async (testid: string) => {
			await fireEvent.mouseLeave(screen.getByTestId(testid))
			await tick()
		}
		it('shows none while the app has tooltips off', async () => {
			render(Fixture)
			tooltips.enabled = false
			await hover('plain')
			await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
			expect(tip()).toBeNull()
			tooltips.enabled = true
			await leave('plain')
			await hover('plain')
			await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
			expect(tip()?.textContent).toContain('Reload')
		})
		it("shows none while its trigger's own menu is open, and closes when the menu opens", async () => {
			render(Fixture)
			const menu = screen.getByTestId('menu')
			await hover('menu')
			await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
			expect(tip()?.textContent).toContain('More actions')
			menu.setAttribute('aria-expanded', 'true')
			await vi.advanceTimersByTimeAsync(600)
			expect(tip()).toBeNull()
			await leave('menu')
			await hover('menu')
			await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
			expect(tip()).toBeNull()
		})
		it('keeps the tip of a button that folds a part of the page: expanded, with nothing over it', async () => {
			render(Fixture)
			screen.getByTestId('plain').setAttribute('aria-expanded', 'true')
			await hover('plain')
			await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
			expect(tip()?.textContent).toContain('Reload')
		})
		it('shows none after coming back to the window until the pointer moves', async () => {
			render(Fixture)
			await pointerAt(10, 10)
			await hover('plain')
			await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
			expect(tip()).not.toBeNull()
			// Another tab: the tip closes.
			await fireEvent.blur(window)
			await vi.advanceTimersByTimeAsync(600)
			expect(tip()).toBeNull()
			// Back: the browser's own mouse events at the same spot bring nothing.
			await pointerAt(10, 10)
			await leave('plain')
			await hover('plain')
			await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
			expect(tip()).toBeNull()
			// The pointer really moves: tips are back.
			await pointerAt(14, 12)
			await leave('plain')
			await hover('plain')
			await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
			expect(tip()?.textContent).toContain('Reload')
		})
		it('once one has shown, the next shows at once until the pointer is off every tip for 400ms', async () => {
			render(Fixture)
			await hover('plain')
			await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
			expect(tip()).not.toBeNull()
			// A click closes it, but the pointer is still on a tooltip control: still warm long after.
			await fireEvent.pointerDown(screen.getByTestId('plain'))
			await vi.advanceTimersByTimeAsync(TOOLTIP_SKIP_DELAY_MS * 3)
			expect(tip()).toBeNull()
			await leave('plain')
			await hover('keys')
			await vi.advanceTimersByTimeAsync(10)
			expect(tip()?.textContent).toContain('Fit everything')
			// Off every tip for longer than 400ms: the next waits the full delay again.
			await leave('keys')
			await vi.advanceTimersByTimeAsync(TOOLTIP_SKIP_DELAY_MS + 50)
			await hover('plain')
			await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS - 50)
			expect(tip()).toBeNull()
			await vi.advanceTimersByTimeAsync(100)
			expect(tip()?.textContent).toContain('Reload')
		})
	})

	// Last: the quiet is the module's, and these tests share it.
	it('stays away while quieted (the layout moving under a still pointer), and closes the open one', async () => {
		render(Fixture)
		await hover('plain')
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()).not.toBeNull()
		quietShellTooltips(520)
		await vi.advanceTimersByTimeAsync(100)
		expect(tip()).toBeNull()
		await fireEvent.mouseLeave(screen.getByTestId('plain'))
		await hover('keys')
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()).toBeNull()
		await vi.advanceTimersByTimeAsync(400)
		await fireEvent.mouseLeave(screen.getByTestId('keys'))
		await hover('keys')
		await vi.advanceTimersByTimeAsync(TOOLTIP_DELAY_MS + 50)
		expect(tip()).not.toBeNull()
	})
})
