// Popover content is a non-modal dialog, named by its title, else by the button that opened it.
// (jsdom can't place the floating wrapper, so it counts the content as hidden and computes no
// name for it: the tests read the naming attributes instead.)
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './Fixture.test.svelte'
import FallbackFixture from './FallbackFixture.test.svelte'

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})
/** A touch screen: its main pointer is a finger. */
const coarse = (query: string) => ({ matches: query === '(pointer: coarse)', media: query, addEventListener() {}, removeEventListener() {} })

const dialog = () => screen.getByRole('dialog', { hidden: true })
const namedBy = () => document.getElementById(dialog().getAttribute('aria-labelledby') ?? '')?.textContent?.trim()

describe('Popover content', () => {
	it('is a non-modal dialog named by the button that opened it', async () => {
		render(Fixture)
		await waitFor(() => expect(namedBy()).toBe('Filter'))
		expect(dialog().getAttribute('aria-modal')).toBeNull()
	})

	it('is named by its title when it has one', async () => {
		render(Fixture, { title: true })
		await waitFor(() => expect(namedBy()).toBe('Sort by'))
	})

	it("keeps the caller's own name", async () => {
		render(Fixture, { label: 'Options' })
		await new Promise((r) => requestAnimationFrame(r))
		expect(dialog().getAttribute('aria-label')).toBe('Options')
		expect(dialog().hasAttribute('aria-labelledby')).toBe(false)
	})
})

describe('Popover content’s first focus', () => {
	const focused = async (field: string) => {
		// jsdom has no layout, and Bits counts what has no client rect as hidden: every element gets one.
		vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{ width: 1, height: 1 }] as unknown as DOMRectList)
		render(Fixture, { field })
		await waitFor(() => expect(dialog().contains(document.activeElement)).toBe(true))
		return document.activeElement
	}

	it('a search takes the caret with a mouse', async () => {
		expect(((await focused('search')) as HTMLInputElement).type).toBe('search')
	})

	it('under a finger a search waits for its tap (it would raise the keyboard): the popover itself takes focus', async () => {
		vi.stubGlobal('matchMedia', coarse)
		expect(await focused('search')).toBe(dialog())
	})

	it('under a finger a field that is there to be typed in still takes the caret', async () => {
		vi.stubGlobal('matchMedia', coarse)
		expect(((await focused('text')) as HTMLInputElement).type).toBe('text')
	})
})

// A popover taller than the room on either side (a wide date range picker in a 760 × 520 window)
// ran off the top of the window: Bits flips and shifts it sideways, but never
// shortens it. Every floating panel the kit hangs from a trigger caps its height at Bits' room on
// the side it opened and scrolls inside, as the menus already did.
describe('Floating panels in a short window', () => {
	it('a popover is no taller than the room on its side, and scrolls inside', async () => {
		render(Fixture)
		await waitFor(() => expect(dialog()).toBeTruthy())
		expect(dialog().className).toContain('max-h-[calc(var(--bits-popover-content-available-height)/var(--parasol-ui-scale,1))]')
		expect(dialog().className).toContain('overflow-y-auto')
	})

	it('every floating panel in the kit caps its height at the available room', () => {
		const panels = {
			'./popover-content.svelte': 'popover',
			'../dropdown-menu/dropdown-menu-content.svelte': 'dropdown-menu',
			'../dropdown-menu/dropdown-menu-sub-content.svelte': 'menu',
			'../select/select-content.svelte': 'select',
			'../combobox/combobox.svelte': 'popover',
		}
		for (const [file, bits] of Object.entries(panels)) {
			const src = readFileSync(new URL(file, import.meta.url), 'utf8')
			expect(src, file).toMatch(new RegExp(`max-h-\\[[^\\]]*var\\(--bits-${bits}-content-available-height\\)`))
		}
	})
})

// A picker whose opener goes away with the pick (Add cover, Add icon) gives focus to its
// `focusFallback` (the page around it), not the document's first link, so the page's keys
// (⌘Z) still have it.
describe('Popover focusFallback', () => {
	it('takes focus when the opener has gone', async () => {
		const view = render(FallbackFixture, { open: false })
		screen.getByTestId('opener').focus()
		await view.rerender({ open: true })
		await waitFor(() => expect(screen.getByTestId('pick')).toBeTruthy())
		screen.getByTestId('pick').focus()
		await view.rerender({ open: false, opener: false })
		await tick()
		await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('page')))
	})
})
