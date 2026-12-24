// createTheme: the app's theme. It applies the saved theme at once, remembers the choice under its
// key, follows the computer for System, and a pinned theme is shown but never remembered.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { createTheme, themeAction, themeGroups, themeLabel } from './theme.svelte'

const KEY = 'test:theme'
const root = document.documentElement

/** A computer whose light / dark setting the test can change. */
function computer(dark: boolean) {
	const listeners = new Set<() => void>()
	const media = {
		get matches() {
			return dark
		},
		addEventListener: (_: string, fn: () => void) => listeners.add(fn),
		removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
	}
	vi.spyOn(window, 'matchMedia').mockImplementation(() => media as unknown as MediaQueryList)
	return (next: boolean) => {
		dark = next
		for (const fn of listeners) fn()
	}
}

beforeEach(() => {
	localStorage.clear()
	root.className = ''
	root.style.colorScheme = ''
})
afterEach(() => vi.restoreAllMocks())

describe('createTheme', () => {
	it('prints in light and puts the theme back after (flourish 107, styles/print.css)', () => {
		computer(false)
		const theme = createTheme({ key: KEY })
		theme.set('nordDark')
		expect(root.classList.contains('parasol-nordDark')).toBe(true)
		window.dispatchEvent(new Event('beforeprint'))
		expect(theme.shown).toBe('light')
		expect(root.classList.contains('parasol-nordDark')).toBe(false)
		expect(root.classList.contains('light-mode')).toBe(true)
		expect(root.style.colorScheme).toBe('light')
		window.dispatchEvent(new Event('afterprint'))
		expect(theme.shown).toBe('nordDark')
		expect(root.classList.contains('parasol-nordDark')).toBe(true)
		expect(root.style.colorScheme).toBe('dark')
		expect(theme.choice).toBe('nordDark')
	})

	it('starts on the fallback (System by default) and shows light or dark from the computer', () => {
		computer(true)
		const theme = createTheme({ key: KEY })
		expect(theme.choice).toBe('system')
		expect(theme.label).toBe('System')
		expect(theme.shown).toBe('dark')
		expect(root.classList.contains('parasol-dark')).toBe(true)
		expect(root.classList.contains('dark-mode')).toBe(true)
		expect(root.style.colorScheme).toBe('dark')
	})

	it('System follows the computer when it changes', () => {
		const setDark = computer(false)
		const theme = createTheme({ key: KEY })
		expect(theme.shown).toBe('light')
		expect(root.classList.contains('light-mode')).toBe(true)
		setDark(true)
		expect(theme.shown).toBe('dark')
		expect(root.classList.contains('parasol-dark')).toBe(true)
		expect(root.classList.contains('light-mode')).toBe(false)
	})

	it('set applies a theme: its root class and mode classes, and no other theme’s', () => {
		computer(false)
		const theme = createTheme({ key: KEY, fallback: 'dark' })
		theme.set('nordDark')
		expect(theme.shown).toBe('nordDark')
		expect(theme.label).toBe('Nord Dark')
		expect([...root.classList].sort()).toEqual(['dark-mode', 'parasol-nordDark', 'nordDark-mode'].sort())
		theme.set('light')
		expect([...root.classList]).toEqual(['light-mode'])
		expect(root.style.colorScheme).toBe('light')
	})

	it('remembers the choice under its key, and a new state applies it at once', () => {
		computer(false)
		createTheme({ key: KEY }).set('sepia')
		flushSync()
		expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ choice: 'sepia' })
		root.className = ''
		const again = createTheme({ key: KEY })
		expect(again.choice).toBe('sepia')
		expect(root.classList.contains('parasol-sepia')).toBe(true)
	})

	it('ignores a saved value that is not a theme', () => {
		computer(false)
		localStorage.setItem(KEY, JSON.stringify({ choice: 'neon' }))
		expect(createTheme({ key: KEY, fallback: 'dark' }).choice).toBe('dark')
	})

	it('a pinned theme is shown but the choice stays', () => {
		computer(false)
		const theme = createTheme({ key: KEY, fallback: 'sepia' })
		theme.pinned = 'dark'
		theme.apply()
		expect(theme.shown).toBe('dark')
		expect(theme.choice).toBe('sepia')
		expect(root.classList.contains('parasol-dark')).toBe(true)
	})

	it('keeps .dark on <html> for a dark theme with darkClass', () => {
		computer(false)
		const theme = createTheme({ key: KEY, darkClass: true, fallback: 'dark' })
		expect(root.classList.contains('dark')).toBe(true)
		theme.set('light')
		expect(root.classList.contains('dark')).toBe(false)
	})
})

describe('themeGroups and themeLabel', () => {
	it('groups every theme once, Standard first', () => {
		expect(themeGroups[0].label).toBe('Standard')
		const all = themeGroups.flatMap((g) => g.themes)
		expect(new Set(all).size).toBe(all.length)
		expect(all).toContain('light')
	})

	it('names System and each theme', () => {
		expect(themeLabel('system')).toBe('System')
		expect(themeLabel('dark')).toBe('Dark')
	})
})

describe('preview and themeAction', () => {
	it('preview shows a theme without choosing it; null and set end it', () => {
		computer(false)
		const theme = createTheme({ key: KEY, fallback: 'light' })
		theme.preview('dark')
		expect(theme.shown).toBe('dark')
		expect(root.classList.contains('parasol-dark')).toBe(true)
		expect(theme.choice).toBe('light')
		expect(localStorage.getItem(KEY) ?? '').not.toContain('dark')
		theme.preview(null)
		expect(theme.shown).toBe('light')
		expect(root.classList.contains('parasol-dark')).toBe(false)
		theme.preview('dark')
		theme.set('sepia')
		expect(theme.trying).toBe(null)
		expect(theme.shown).toBe('sepia')
	})

	it('themeAction is a gallery page: System and every theme, the one in use current; a theme applies only when chosen', async () => {
		computer(false)
		const theme = createTheme({ key: KEY, fallback: 'light' })
		const open = vi.fn()
		const customize = vi.fn()
		const action = themeAction(theme, open, {}, { customize })
		expect(action.pageView).toBe('gallery')
		expect(action.card).toBeTypeOf('function')
		expect(action.restore).toBeUndefined()
		const rows = await action.page!()
		expect(rows.map((r) => r.id)).toEqual(['system', ...themeGroups.flatMap((g) => g.themes), 'customize'])
		expect(rows.filter((r) => r.current).map((r) => r.id)).toEqual(['light'])
		expect(rows.some((r) => r.live)).toBe(false)
		const more = rows.at(-1)!
		expect(more).toMatchObject({ label: 'Customize look', wide: true })
		more.run()
		expect(customize).toHaveBeenCalledOnce()
		rows.find((r) => r.id === 'dark')!.run()
		expect(theme.choice).toBe('dark')
		action.run()
		expect(open).toHaveBeenCalledOnce()
		expect((await themeAction(theme, open).page!()).some((r) => r.id === 'customize')).toBe(false)
	})
})

describe('createTheme store and sync', () => {
	it("store: 'changes' saves the choice only when it differs from the fallback", () => {
		computer(false)
		const theme = createTheme({ key: KEY, store: 'changes' })
		flushSync()
		expect(localStorage.getItem(KEY)).toBeNull()
		theme.set('nordDark')
		flushSync()
		expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ choice: 'nordDark' })
		theme.set('system')
		flushSync()
		expect(localStorage.getItem(KEY)).toBeNull()
	})
	it('saves the whole choice by default, as before', () => {
		computer(false)
		createTheme({ key: KEY })
		flushSync()
		expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ choice: 'system' })
	})
	it('sync: a theme picked in another tab shows here', () => {
		computer(false)
		const theme = createTheme({ key: KEY, sync: true })
		flushSync()
		localStorage.setItem(KEY, JSON.stringify({ choice: 'nordDark' }))
		window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: JSON.stringify({ choice: 'nordDark' }) }))
		flushSync()
		expect(theme.choice).toBe('nordDark')
		expect(root.classList.contains('parasol-nordDark')).toBe(true)
	})
})
