// The boot script (theme-boot.mjs): the saved theme on <html> before the app's code runs. It must put on exactly what
// the theme state does for every theme, so the app's first paint and its own changes agree.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { themes, themeInfo, baseThemes } from '@parasolui/tokens/themes'
import { BOOT_WAIT_MS, THEME_SHEETS_ID as BOOT_ID, themeBootScript, themePageColors, themeSheetsJson } from '../theme-boot.mjs'
import { createTheme } from './theme.svelte'
import { THEME_SHEETS_ID, resetThemeSheets } from './theme-sheets'

const KEY = 'boot:theme'
const root = document.documentElement
const run = (script: string) => new Function(script)()
const state = () => ({ classes: [...root.classList].sort(), scheme: root.style.colorScheme })
const clean = () => {
	root.className = ''
	root.removeAttribute('style')
	root.removeAttribute('data-parasol-page-colors')
	for (const l of document.head.querySelectorAll(`link, #${THEME_SHEETS_ID}`)) l.remove()
}
/** The map the kit's Vite plugin writes before the script. */
const pageMap = (sheets: Record<string, string>, origins?: string[]) => {
	const el = document.createElement('script')
	el.type = 'application/json'
	el.id = BOOT_ID
	el.textContent = themeSheetsJson(sheets, origins)
	document.head.append(el)
}
const computer = (dark: boolean) => vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: dark, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList)
const links = () => [...document.head.querySelectorAll<HTMLLinkElement>('link[data-parasol-theme]')]

beforeEach(() => {
	localStorage.clear()
	clean()
})
afterEach(() => {
	vi.restoreAllMocks()
	resetThemeSheets()
})

describe('themeBootScript', () => {
	it.each([false, true])('sets the same classes and color scheme as the theme state, for every theme (darkClass %s)', (darkClass) => {
		for (const t of themes) {
			localStorage.setItem(KEY, JSON.stringify({ choice: t }))
			clean()
			run(themeBootScript({ key: KEY, darkClass }))
			const booted = state()
			clean()
			createTheme({ key: KEY, darkClass })
			expect(booted, t).toEqual(state())
		}
	})

	it('follows the computer for System and with nothing saved, and takes the fallback', () => {
		computer(true)
		run(themeBootScript({ key: KEY }))
		expect(state().classes).toEqual(['dark-mode', 'parasol-dark'])
		clean()
		computer(false)
		localStorage.setItem(KEY, JSON.stringify({ choice: 'system' }))
		run(themeBootScript({ key: KEY }))
		expect(state()).toEqual({ classes: ['light-mode'], scheme: 'light' })
		clean()
		localStorage.removeItem(KEY)
		run(themeBootScript({ key: KEY, fallback: 'sepia' }))
		expect(state().classes).toEqual(['light-mode', 'parasol-sepia', 'sepia-mode'])
	})

	it('ignores a saved value it doesn’t know, as the theme state does', () => {
		localStorage.setItem(KEY, JSON.stringify({ choice: 'nope' }))
		run(themeBootScript({ key: KEY, fallback: 'dark' }))
		expect(state().classes).toEqual(['dark-mode', 'parasol-dark'])
		clean()
		localStorage.setItem(KEY, '{not json')
		run(themeBootScript({ key: KEY, fallback: 'light' }))
		expect(state().classes).toEqual(['light-mode'])
	})

	it('uses the same id for the page’s map as the theme state', () => {
		expect(BOOT_ID).toBe(THEME_SHEETS_ID)
	})

	it('adds the saved theme’s file, render-blocking, from the address the page’s map gives it', () => {
		pageMap({ nordDark: '/assets/nordDark-abc.css' })
		localStorage.setItem(KEY, JSON.stringify({ choice: 'nordDark' }))
		run(themeBootScript({ key: KEY }))
		const href = new URL('/assets/nordDark-abc.css', document.baseURI).href
		expect(links().map((l) => [l.href, l.getAttribute('blocking'), l.dataset.parasolTheme])).toEqual([[href, 'render', 'nordDark']])
		links()[0].dispatchEvent(new Event('load'))
		expect(links()[0].dataset.parasolState).toBe('loaded')
	})

	it('lets the file hold the first paint for a second at most', () => {
		vi.useFakeTimers()
		try {
			const el = document.createElement('script')
			el.type = 'application/json'
			el.id = 'parasol-theme-sheets'
			el.textContent = JSON.stringify({ sheets: { nordDark: '/assets/nordDark.css' } })
			document.head.append(el)
			localStorage.setItem(KEY, JSON.stringify({ choice: 'nordDark' }))
			// What the earlier boot script read the address from (ignored now), so the test runs against it too.
			localStorage.setItem(KEY + ':sheet', JSON.stringify({ theme: 'nordDark', href: new URL('/assets/nordDark.css', document.baseURI).href }))
			run(themeBootScript({ key: KEY }))
			expect(links().length).toBe(1)
			vi.advanceTimersByTime(BOOT_WAIT_MS - 1)
			expect(links()[0].getAttribute('blocking')).toBe('render')
			vi.advanceTimersByTime(1)
			// Still loading, no longer holding the page: it paints in Dark, the theme's fallback, until the file arrives.
			expect(links()[0].hasAttribute('blocking')).toBe(false)
			expect(links()[0].isConnected).toBe(true)
			expect(BOOT_WAIT_MS).toBeLessThanOrEqual(1000)
		} finally {
			localStorage.clear()
			vi.useRealTimers()
		}
	})

	it('never takes a file’s address from storage, and only the page’s origin or one the map names', () => {
		localStorage.setItem(KEY, JSON.stringify({ choice: 'sepia' }))
		// What the old boot script read: ignored.
		localStorage.setItem(KEY + ':sheet', JSON.stringify({ theme: 'sepia', href: 'https://evil.example/x.css' }))
		run(themeBootScript({ key: KEY }))
		expect(links()).toEqual([])
		pageMap({ sepia: 'https://evil.example/x.css' })
		run(themeBootScript({ key: KEY }))
		expect(links()).toEqual([])
		clean()
		pageMap({ sepia: 'javascript:alert(1)' })
		run(themeBootScript({ key: KEY }))
		expect(links()).toEqual([])
		clean()
		pageMap({ sepia: 'https://cdn.test/a/sepia.css' }, ['https://cdn.test'])
		run(themeBootScript({ key: KEY }))
		expect(links().map((l) => l.href)).toEqual(['https://cdn.test/a/sepia.css'])
	})

	it('puts the file before the page’s first stylesheet, so the app’s own CSS comes after it', () => {
		const app = document.createElement('style')
		app.textContent = ':root.parasol-sepia { --primary: red; }'
		document.head.append(app)
		try {
			pageMap({ sepia: '/assets/sepia.css' })
			localStorage.setItem(KEY, JSON.stringify({ choice: 'sepia' }))
			run(themeBootScript({ key: KEY }))
			expect(links()[0].compareDocumentPosition(app) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
		} finally {
			app.remove()
		}
	})

	it('adds no file for Light or Dark', () => {
		pageMap({ light: '/x.css', dark: '/y.css' })
		for (const t of baseThemes) {
			localStorage.setItem(KEY, JSON.stringify({ choice: t }))
			run(themeBootScript({ key: KEY }))
		}
		expect(links()).toEqual([])
	})

	it('paints the page colors with pageColors, and the theme state takes them off when it paints', () => {
		localStorage.setItem(KEY, JSON.stringify({ choice: 'nordDark' }))
		run(themeBootScript({ key: KEY, pageColors: true }))
		const want = themePageColors.nordDark
		expect(root.style.backgroundColor).not.toBe('')
		expect(root.hasAttribute('data-parasol-page-colors')).toBe(true)
		// jsdom writes colors back as rgb(); compare through a probe.
		const probe = document.createElement('div')
		probe.style.backgroundColor = want.background
		probe.style.color = want.foreground
		expect([root.style.backgroundColor, root.style.color]).toEqual([probe.style.backgroundColor, probe.style.color])
		createTheme({ key: KEY })
		expect([root.style.backgroundColor, root.style.color, root.hasAttribute('data-parasol-page-colors')]).toEqual(['', '', false])
	})

	it('has page colors for every theme, and only when asked', () => {
		for (const t of themes) expect(themePageColors[t], t).toEqual({ background: expect.stringMatching(/^#/), foreground: expect.stringMatching(/^#/) })
		expect(themeBootScript({ key: KEY }).length).toBeLessThan(themeBootScript({ key: KEY, pageColors: true }).length)
		expect(themeBootScript({ key: KEY }).length).toBeLessThan(2900)
		expect(Object.keys(themeInfo)).toEqual([...themes])
	})

	it('keeps a key or an address with `<` from ending the script element early', () => {
		expect(themeBootScript({ key: '</script><b>' })).not.toContain('</script>')
		expect(themeSheetsJson({ sepia: '/</script>.css' })).not.toContain('</script>')
	})
})
