import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { themeSheets as kitSheets } from '@parasolui/tokens/theme-sheets'
import { THEME_SHEETS_ID, loadThemeSheet, resetThemeSheets, themeSheetLoaded, themeSheetsOn, useThemeSheets, watchThemeSheets } from './theme-sheets'
import { createTheme } from './theme.svelte'

const SHEETS = { nordDark: '/t/nordDark.css', sepia: '/t/sepia.css' }
const link = (theme: string) => document.head.querySelector<HTMLLinkElement>(`link[data-parasol-theme="${theme}"]`)
const finish = async (theme: string, event: 'load' | 'error' = 'load') => {
	link(theme)!.dispatchEvent(new Event(event))
	await Promise.resolve()
	await Promise.resolve()
}
/** What base.css says on :root (THEME_FILES_MARKER): the page has the base themes only. */
const baseCss = () => {
	const style = document.createElement('style')
	style.dataset.test = ''
	style.textContent = ':root { --parasol-theme-files: on; }'
	document.head.append(style)
}
const classes = () => [...document.documentElement.classList].sort()
/** The map the kit's Vite plugin writes into the page. */
const pageMap = (sheets: Record<string, string>, origins: string[] = []) => {
	const el = document.createElement('script')
	el.type = 'application/json'
	el.id = THEME_SHEETS_ID
	el.textContent = JSON.stringify({ sheets, origins })
	document.head.append(el)
}
const tick = () => new Promise((r) => setTimeout(r, 0))

afterEach(() => {
	resetThemeSheets()
	localStorage.clear()
	document.documentElement.className = ''
	document.documentElement.removeAttribute('style')
	for (const el of document.head.querySelectorAll(`style[data-test], link, #${THEME_SHEETS_ID}`)) el.remove()
	for (const el of document.body.querySelectorAll('[data-test]')) el.remove()
	vi.restoreAllMocks()
})

describe('theme sheets', () => {
	it('do nothing until an app turns them on', async () => {
		expect(themeSheetLoaded('nordDark')).toBe(true)
		await loadThemeSheet('nordDark')
		expect(link('nordDark')).toBeNull()
	})

	it('turn on by themselves when the page has base.css (parasol.css), with the addresses the page lists', async () => {
		expect(themeSheetsOn()).toBe(false)
		baseCss()
		pageMap({ nordDark: '/t/nordDark.css' })
		expect(themeSheetsOn()).toBe(true)
		expect(themeSheetLoaded('light')).toBe(true)
		const p = loadThemeSheet('nordDark')
		expect(link('nordDark')!.getAttribute('href')).toBe('/t/nordDark.css')
		await finish('nordDark')
		expect(await p).toBe(true)
	})

	it('take only addresses on the page’s origin, or one the map names, from the page', async () => {
		baseCss()
		pageMap({ sepia: 'https://elsewhere.test/sepia.css', nordDark: 'https://cdn.test/a/nordDark.css' }, ['https://cdn.test'])
		vi.spyOn(console, 'warn').mockImplementation(() => {})
		void loadThemeSheet('nordDark')
		expect(link('nordDark')!.href).toBe('https://cdn.test/a/nordDark.css')
		// Not on an allowed origin: no address of the page's own, so the kit's (none in a test) and a warning.
		expect(await loadThemeSheet('sepia')).toBe(false)
		expect(link('sepia')).toBeNull()
		expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('"sepia"'))
	})

	it('stay off with every theme on the page (parasol-all-themes.css says off)', () => {
		const style = document.createElement('style')
		style.dataset.test = ''
		style.textContent = ':root { --parasol-theme-files: off; }'
		document.head.append(style)
		expect(themeSheetsOn()).toBe(false)
		expect(themeSheetLoaded('nordDark')).toBe(true)
	})

	it('turn on when the kit’s CSS arrives after the theme state was made, and load the theme then', async () => {
		// A stylesheet of the page's own is there first; the kit's CSS comes later (loaded with import()).
		const own = document.createElement('style')
		own.dataset.test = ''
		own.textContent = 'body { margin: 0; }'
		document.head.append(own)
		pageMap(SHEETS)
		localStorage.setItem('t:theme', JSON.stringify({ choice: 'nordDark' }))
		const theme = createTheme({ key: 't:theme' })
		expect(themeSheetsOn()).toBe(false)
		expect(link('nordDark')).toBeNull()
		baseCss()
		await vi.waitFor(() => expect(link('nordDark')).not.toBeNull())
		await finish('nordDark')
		expect(classes()).toEqual(['dark-mode', 'parasol-nordDark', 'nordDark-mode'].sort())
		expect(theme.failed).toBeNull()
	})

	it('load the file of a theme set on any element, as it appears', async () => {
		baseCss()
		pageMap(SHEETS)
		watchThemeSheets()
		const scoped = document.createElement('div')
		scoped.dataset.test = ''
		scoped.innerHTML = '<section class="card ui-lab-sepia"></section>'
		document.body.append(scoped)
		await vi.waitFor(() => expect(link('sepia')).not.toBeNull())
		scoped.className = 'nordDark-mode'
		await vi.waitFor(() => expect(link('nordDark')).not.toBeNull())
	})

	it('load a theme set on an element while the page itself shows Light, Dark or System', async () => {
		baseCss()
		pageMap(SHEETS)
		for (const choice of ['light', 'dark', 'system']) {
			localStorage.setItem('t:theme', JSON.stringify({ choice }))
			createTheme({ key: 't:theme' })
			const scoped = document.createElement('div')
			scoped.dataset.test = ''
			scoped.className = 'sepia-mode'
			document.body.append(scoped)
			await vi.waitFor(() => expect(link('sepia')).not.toBeNull())
			resetThemeSheets()
			pageMap(SHEETS)
			scoped.remove()
		}
	})

	it('put a theme’s file before the page’s own CSS, so the app’s overrides of its tokens win', async () => {
		baseCss()
		const app = document.createElement('style')
		app.dataset.test = ''
		app.textContent = ':root.parasol-nordDark { --primary: red; }'
		document.head.append(app)
		const theme = createTheme({ key: 't:theme', fallback: 'light', sheets: SHEETS })
		theme.set('nordDark')
		const sheets = [...document.head.querySelectorAll('link[rel="stylesheet"], style')]
		expect(sheets.indexOf(link('nordDark')!)).toBe(0)
		expect(sheets.indexOf(app)).toBeGreaterThan(0)
	})

	it('load the theme an app’s own theme state puts on <html>', async () => {
		baseCss()
		pageMap(SHEETS)
		watchThemeSheets()
		document.documentElement.classList.add('dark-mode', 'parasol-sepia')
		await vi.waitFor(() => expect(link('sepia')).not.toBeNull())
	})

	it('have no file for Light or Dark: both are in base.css', () => {
		expect(Object.keys(kitSheets)).not.toContain('light')
		expect(Object.keys(kitSheets)).not.toContain('dark')
		expect(Object.keys(kitSheets)).toContain('nordDark')
	})

	it('load a theme once, and light (in base.css) never', async () => {
		useThemeSheets(SHEETS)
		expect(themeSheetLoaded('light')).toBe(true)
		const a = loadThemeSheet('nordDark')
		const b = loadThemeSheet('nordDark')
		expect(document.head.querySelectorAll('link[data-parasol-theme]').length).toBe(1)
		expect(link('nordDark')!.getAttribute('href')).toBe('/t/nordDark.css')
		expect(themeSheetLoaded('nordDark')).toBe(false)
		await finish('nordDark')
		expect(await Promise.all([a, b])).toEqual([true, true])
		expect(themeSheetLoaded('nordDark')).toBe(true)
	})

	it('fall back to the theme’s mode when its file fails, and fetch it again the next time', async () => {
		localStorage.setItem('t:theme', JSON.stringify({ choice: 'light' }))
		const theme = createTheme({ key: 't:theme', sheets: SHEETS })
		theme.set('nordDark')
		await finish('nordDark', 'error')
		// Drawn in Dark (base.css's dark rules match dark-mode), and said so.
		expect(classes()).toEqual(['dark-mode', 'parasol-nordDark', 'nordDark-mode'].sort())
		expect(theme.failed).toBe('nordDark')
		expect(link('nordDark')).toBeNull()
		expect(themeSheetLoaded('nordDark')).toBe(false)
		theme.set('light')
		theme.set('nordDark')
		expect(link('nordDark')).not.toBeNull()
		await finish('nordDark')
		expect(theme.failed).toBeNull()
		expect(themeSheetLoaded('nordDark')).toBe(true)
	})

	it('take over the boot script’s link, and replace one that failed', async () => {
		useThemeSheets(SHEETS)
		const early = (state?: string) => {
			const l = document.createElement('link')
			l.rel = 'stylesheet'
			l.href = '/t/sepia.css'
			l.dataset.parasolTheme = 'sepia'
			if (state) l.dataset.parasolState = state
			document.head.append(l)
			return l
		}
		// Already loaded before the app's code ran: nothing more to fetch.
		early('loaded')
		expect(await loadThemeSheet('sepia')).toBe(true)
		expect(document.head.querySelectorAll('link[data-parasol-theme="sepia"]').length).toBe(1)
		resetThemeSheets()
		useThemeSheets(SHEETS)
		// Still loading: the same link, no second fetch.
		const pending = early()
		const p = loadThemeSheet('sepia')
		expect(document.head.querySelectorAll('link[data-parasol-theme="sepia"]').length).toBe(1)
		pending.dispatchEvent(new Event('load'))
		expect(await p).toBe(true)
		resetThemeSheets()
		useThemeSheets(SHEETS)
		// Failed: a new link, and the failed one goes.
		const bad = early('failed')
		const q = loadThemeSheet('sepia')
		const now = [...document.head.querySelectorAll<HTMLLinkElement>('link[data-parasol-theme="sepia"]')].find((l) => l !== bad)!
		now.dispatchEvent(new Event('load'))
		expect(await q).toBe(true)
		expect(bad.isConnected).toBe(false)
	})

	it('keep only the theme’s id in storage, never a file’s address', async () => {
		const theme = createTheme({ key: 't:theme', fallback: 'light', sheets: SHEETS })
		theme.set('sepia')
		await finish('sepia')
		expect(Object.keys(localStorage)).toEqual(['t:theme'])
		expect(JSON.parse(localStorage.getItem('t:theme')!)).toEqual({ choice: 'sepia' })
	})

	it('clear failed once the theme shown no longer needs the file that failed', async () => {
		const theme = createTheme({ key: 't:theme', fallback: 'light', sheets: SHEETS })
		theme.preview('nordDark')
		await finish('nordDark', 'error')
		expect(theme.failed).toBe('nordDark')
		theme.preview(null)
		expect(theme.failed).toBeNull()
	})

	it('put the saved theme’s Light or Dark mode on <html> at once, while its file loads (no boot script)', () => {
		localStorage.setItem('t:theme', JSON.stringify({ choice: 'nordDark' }))
		createTheme({ key: 't:theme', darkClass: true, sheets: SHEETS })
		expect(classes()).toEqual(['dark', 'dark-mode'])
		expect(document.documentElement.style.colorScheme).toBe('dark')
	})

	it('keep the old theme on <html> until the new one has loaded', async () => {
		localStorage.setItem('t:theme', JSON.stringify({ choice: 'light' }))
		const theme = createTheme({ key: 't:theme', sheets: SHEETS })
		await theme.ready
		expect(classes()).toEqual(['light-mode'])
		theme.set('nordDark')
		flushSync()
		expect(classes()).toEqual(['light-mode'])
		await finish('nordDark')
		expect(classes()).toEqual(['dark-mode', 'parasol-nordDark', 'nordDark-mode'].sort())
		// Back to a theme already loaded: at once.
		theme.set('light')
		expect(classes()).toEqual(['light-mode'])
		theme.set('nordDark')
		expect(classes()).toEqual(['dark-mode', 'parasol-nordDark', 'nordDark-mode'].sort())
	})

	it('paint only the latest choice when an older file finishes last', async () => {
		const theme = createTheme({ key: 't:theme', fallback: 'light', sheets: SHEETS })
		theme.set('sepia')
		theme.set('nordDark')
		await finish('nordDark')
		expect(classes()).toEqual(['dark-mode', 'parasol-nordDark', 'nordDark-mode'].sort())
		await finish('sepia')
		expect(classes()).toEqual(['dark-mode', 'parasol-nordDark', 'nordDark-mode'].sort())
	})

	it('make ready wait for the saved theme', async () => {
		localStorage.setItem('t:theme', JSON.stringify({ choice: 'sepia' }))
		const theme = createTheme({ key: 't:theme', sheets: SHEETS })
		let ready = false
		void theme.ready.then(() => (ready = true))
		await Promise.resolve()
		expect(ready).toBe(false)
		await finish('sepia')
		await theme.ready
		expect(classes()).toEqual(['parasol-sepia', 'light-mode', 'sepia-mode'].sort())
	})
})

describe('parasol.css', () => {
	const read = (f: string) => readFileSync(resolve(__dirname, '../styles', f), 'utf8')
	const body = (f: string) => read(f).split('*/\n').slice(1).join('*/\n')

	it('is parasol-all-themes.css with base.css (Light and Dark, with their hues) for every theme', () => {
		const kept = /\n\/\* Tailwind writes only[\s\S]*?--parasol-tailwind-kept:[^}]*\}\n/
		const off = /\n\/\* Every theme is here[\s\S]*?--parasol-theme-files: off;\n\}\n/
		expect(body('parasol.css').replace(kept, '')).toBe(body('parasol-all-themes.css').replace(off, '').replace("@import '@parasolui/tokens/shadcn';\n@import '@parasolui/tokens/hues.css';", "@import '@parasolui/tokens/base.css';"))
		expect(read('parasol-one-theme.css')).toContain("@import './parasol.css';")
	})

	// A theme file loaded later reads only variables that are there.
	it('keeps every Tailwind variable the theme files read', () => {
		const gen = resolve(__dirname, '../../tokens/generated')
		const themeFiles = readdirSync(resolve(gen, 'themes')).map((f) => readFileSync(resolve(gen, 'themes', f), 'utf8'))
		const reads = (css: string) => new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]))
		const defined = new Set([...[...themeFiles, readFileSync(resolve(gen, 'base.css'), 'utf8'), readFileSync(resolve(gen, 'effects.css'), 'utf8')].join('\n').matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]))
		const base = reads(readFileSync(resolve(gen, 'base.css'), 'utf8'))
		const sheet = read('parasol.css')
		const missing = [...reads(themeFiles.join('\n'))].filter((v) => !defined.has(v)).sort()
		// Read only where they're set: --parasol-tact-d1 under tact.css's data-parasol-tact levels, and
		// --primary-color by the legacy --outline-hover, which nothing reads.
		const elsewhere = ['--parasol-tact-d1', '--primary-color']
		for (const v of missing.filter((v) => !elsewhere.includes(v))) expect(base.has(v) || sheet.includes(`var(${v})`), v).toBe(true)
		expect(missing).toContain('--color-red-400')
	})
})
