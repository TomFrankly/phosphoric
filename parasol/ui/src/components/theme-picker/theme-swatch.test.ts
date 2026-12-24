// ThemeSwatch on a page that loads only the theme on screen (theme-sheets.ts): a card loads its theme's file once it
// scrolls into view, not when the picker opens, and until the file is in (or when it fails) shows the theme's Light or
// Dark, so a dark theme's card is never drawn light.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import ThemeSwatch from './theme-swatch.svelte'
import { resetThemeSheets, useThemeSheets } from '../../theme-sheets'

const link = (theme: string) => document.head.querySelector<HTMLLinkElement>(`link[data-parasol-theme="${theme}"]`)
let seen: (() => void)[] = []
class StubObserver {
	constructor(private fn: IntersectionObserverCallback) {}
	observe() {
		seen.push(() => this.fn([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver))
	}
	disconnect() {}
	unobserve() {}
	takeRecords(): IntersectionObserverEntry[] {
		return []
	}
}

beforeEach(() => {
	seen = []
	vi.stubGlobal('IntersectionObserver', StubObserver)
	useThemeSheets({ nordDark: '/t/nordDark.css', sepia: '/t/sepia.css' })
})
afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
	resetThemeSheets()
})

const card = (c: HTMLElement) => c.querySelector<HTMLElement>('span')!

describe('ThemeSwatch', () => {
	it('loads its theme’s file only once it scrolls into view', () => {
		const { container } = render(ThemeSwatch, { id: 'nordDark' })
		expect(link('nordDark')).toBeNull()
		expect(card(container).classList.contains('ui-lab-dark')).toBe(true)
		seen.forEach((f) => f())
		expect(link('nordDark')).not.toBeNull()
	})

	it('shows its theme once the file is in, and its Light or Dark mode if the file fails', async () => {
		const a = render(ThemeSwatch, { id: 'nordDark' })
		const b = render(ThemeSwatch, { id: 'sepia' })
		seen.forEach((f) => f())
		link('nordDark')!.dispatchEvent(new Event('error'))
		link('sepia')!.dispatchEvent(new Event('load'))
		await vi.waitFor(() => {
			flushSync()
			expect(card(b.container).classList.contains('ui-lab-sepia')).toBe(true)
		})
		expect(card(a.container).classList.contains('ui-lab-dark')).toBe(true)
		expect(card(a.container).classList.contains('ui-lab-nordDark')).toBe(false)
	})

	it('shows Light and Dark at once (they need no file)', () => {
		const { container } = render(ThemeSwatch, { id: 'dark' })
		expect(card(container).classList.contains('ui-lab-dark')).toBe(true)
		expect(seen).toEqual([])
		expect(document.head.querySelector('link[data-parasol-theme]')).toBeNull()
	})
})
