/**
 * Only the theme on screen. `parasol.css` carries the tokens of Light and Dark alone (`@parasolui/tokens/base.css`), so a
 * first visit doesn't wait for, or style, every theme. Each other theme's file (`@parasolui/tokens/themes/<id>.css`)
 * loads when it is first wanted:
 *
 * - the theme state (`createTheme`) asks for the chosen theme's file, and puts its classes on <html> only once it has
 *   loaded, so a switch never shows a theme half drawn: the old theme stays until then;
 * - a theme set on any element (`.<id>-mode`, `.ui-lab-<id>`, or `parasol-<id>` on <html> from an app's own theme
 *   state) loads its file when the class appears, so it gets its own tokens;
 * - a theme preview (ThemeSwatch) asks for its file, so the picker's cards show every theme's colors.
 *
 * It turns on by itself when base.css is on the page: base.css sets `--parasol-theme-files: on` on :root and
 * `parasol-all-themes.css` sets it `off`. Until the page's CSS has said either, nothing is decided, and the check runs
 * again as stylesheets arrive (a page that loads the kit's CSS after its first script). Loaded files stay, so switching
 * back is instant (each theme's rules only match its own classes).
 *
 * Where a file's address comes from, first found: `useThemeSheets(map)`; the map the kit's Vite plugin writes into the
 * page (`<script type="application/json" id="parasol-theme-sheets">`, only for addresses on the page's origin or the
 * build's); or `@parasolui/tokens/theme-sheets`, which needs Vite (`import.meta.glob`). It is imported only when a file is
 * wanted, so `@parasolui/ui/theme` imports fine in any bundler; without Vite and without a map, a theme other than
 * Light or Dark draws in its Light or Dark fallback and the console says why.
 *
 * A file that doesn't load (offline, or gone after a new deploy) leaves the theme drawn in Light or Dark, whichever its
 * mode is (base.css's rules match the mode classes), and is fetched again the next time it is asked for.
 */
import { baseThemes, themes } from '@parasolui/tokens/themes'

/** The custom property base.css sets `on` on :root (and parasol-all-themes.css `off`). */
const MARKER = '--parasol-theme-files'

/** The id of the JSON map of theme files the kit's Vite plugin writes into the page (theme-boot.mjs reads it too). */
export const THEME_SHEETS_ID = 'parasol-theme-sheets'

const base = new Set<string>(baseThemes)
let given: Record<string, string> | undefined
/** What the page's CSS said: 'on' (base.css), 'off' (every theme on the page), or nothing yet. */
let said: 'on' | 'off' | undefined
const loading = new Map<string, Promise<boolean>>()
const loaded = new Set<string>()
/** Themes whose last load failed: a class on an element doesn't fetch them again; a direct ask does. */
const failed = new Set<string>()
const listeners = new Set<() => void>()
let kit: Promise<Record<string, string>> | undefined
let cssWatch: (() => void) | undefined
let scopeWatch: MutationObserver | undefined
const warned = new Set<string>()

/** Turns per-theme loading on whatever the page's CSS says: theme id → URL of its file. */
export function useThemeSheets(sheets: Record<string, string>) {
	given = sheets
	watchScopes()
}

/** Reads the marker. Only a definite answer is kept. */
function read(): 'on' | 'off' | undefined {
	if (said || typeof document === 'undefined' || typeof getComputedStyle !== 'function') return said
	const v = getComputedStyle(document.documentElement).getPropertyValue(MARKER).trim()
	if (v !== 'on' && v !== 'off') return undefined
	said = v
	cssWatch?.()
	cssWatch = undefined
	if (v === 'on') watchScopes()
	return v
}

/** Per-theme files are on: `useThemeSheets` was called, or the page's CSS is base.css. */
function filesOn(): boolean {
	if (given) return true
	const v = read()
	if (v === undefined) waitForCss()
	return v === 'on'
}

/** Until the page's CSS has said on or off, looks again each time a stylesheet arrives, and tells the theme state. */
function waitForCss() {
	if (cssWatch || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
	let queued = false
	const check = () => {
		if (queued) return
		queued = true
		setTimeout(() => {
			queued = false
			if (read() === 'on') for (const fn of listeners) fn()
		})
	}
	const onLoad = (e: Event) => {
		if (e.target instanceof HTMLLinkElement || e.target instanceof HTMLStyleElement) check()
	}
	const added = new MutationObserver(check)
	added.observe(document.head, { childList: true, subtree: true, characterData: true })
	document.addEventListener('load', onLoad, true)
	cssWatch = () => {
		added.disconnect()
		document.removeEventListener('load', onLoad, true)
	}
}

/** Runs `fn` when per-theme files turn on after the page's CSS arrives late (the theme state applies its theme again). */
export function onThemeSheetsOn(fn: () => void): () => void {
	listeners.add(fn)
	return () => listeners.delete(fn)
}

/** Class → theme, for every class that puts a theme on an element (made the first time it's needed). */
let scopes: Map<string, string> | undefined
function scopeOf(cls: string) {
	if (!scopes) {
		scopes = new Map([['reader-sepia', 'sepia']])
		for (const t of themes)
			if (!base.has(t)) {
				scopes.set(`${t}-mode`, t)
				scopes.set(`ui-lab-${t}`, t)
				scopes.set(`parasol-${t}`, t)
			}
	}
	return scopes.get(cls)
}
/** Elements that may carry one: every scope class has `-mode`, `ui-lab-` or `reader-sepia` in it, but `parasol-<id>` (only on <html>). */
const SCOPED = '[class*="-mode"], [class*="ui-lab-"], [class*="reader-sepia"]'

function scan(el: Element) {
	for (const c of el.classList) {
		const t = scopeOf(c)
		if (t && !failed.has(t)) void load(t)
	}
}

/** Loads the file of every theme set on an element, now and as such classes appear. */
function watchScopes() {
	if (scopeWatch || typeof document === 'undefined' || typeof MutationObserver === 'undefined') return
	const root = document.documentElement
	scopeWatch = new MutationObserver((records) => {
		for (const r of records) {
			if (r.type === 'attributes') scan(r.target as Element)
			else
				for (const n of r.addedNodes)
					if (n instanceof Element) {
						if (n.matches(SCOPED)) scan(n)
						for (const el of n.querySelectorAll(SCOPED)) scan(el)
					}
		}
	})
	scopeWatch.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] })
	scan(root)
	for (const el of root.querySelectorAll(SCOPED)) scan(el)
}

/**
 * For an app with its own theme state: turns on the checks above without `createTheme`, so a theme it puts on <html>
 * (`parasol-<id>`) or on any element loads its file. Its own switch should still wait on `loadThemeSheet(id)` first,
 * or the page shows the theme's Light or Dark fallback until the file is in.
 */
export function watchThemeSheets() {
	if (filesOn()) watchScopes()
}

/** True when themes load as they're wanted: `useThemeSheets` was called, or the page has base.css in place of every theme. */
export const themeSheetsOn = () => filesOn()

/** True when a theme can be shown now: its file has loaded, it has none (Light and Dark are in base.css), or files are off. */
export const themeSheetLoaded = (theme: string) => base.has(theme) || !filesOn() || loaded.has(theme)

/** The map the kit's Vite plugin wrote into the page: only addresses on the page's origin or the build's own. */
function pageMap(): Record<string, string> | undefined {
	const el = document.getElementById(THEME_SHEETS_ID)
	if (!el) return undefined
	try {
		const { sheets, origins = [] } = JSON.parse(el.textContent || '{}') as { sheets?: Record<string, string>; origins?: string[] }
		const ok = new Set([location.origin, ...origins])
		return Object.fromEntries(Object.entries(sheets ?? {}).filter(([, url]) => ok.has(new URL(url, document.baseURI).origin)))
	} catch {
		return undefined
	}
}

/** A theme's address: given, from the page's map, or (a promise) from @parasolui/tokens/theme-sheets. '' when none. */
function urlOf(theme: string): string | Promise<string> {
	const now = given?.[theme] ?? pageMap()?.[theme]
	if (now) return now
	// Imported only now: it uses Vite's import.meta.glob, which throws in other bundlers (caught: no address).
	kit ??= import('@parasolui/tokens/theme-sheets').then(
		(m) => m.themeSheets,
		() => ({}),
	)
	return kit.then((m) => m[theme] ?? '')
}

/**
 * Loads a theme's file (once) with a <link> before the page's first stylesheet, or takes over the one the boot script
 * (theme-boot.mjs) added for it. Resolves true once it has loaded; false when it failed or has no address, and the next call tries
 * again (the theme then draws in Light or Dark, which is better than never switching).
 */
export function loadThemeSheet(theme: string): Promise<boolean> {
	failed.delete(theme)
	return load(theme)
}

function load(theme: string): Promise<boolean> {
	if (typeof document === 'undefined' || themeSheetLoaded(theme)) return Promise.resolve(true)
	let p = loading.get(theme)
	if (p) return p
	const early = document.head.querySelector<HTMLLinkElement>(`link[data-parasol-theme="${theme}"]:not([data-parasol-state="failed"])`)
	if (early?.dataset.parasolState === 'loaded') {
		loaded.add(theme)
		return Promise.resolve(true)
	}
	const fetchIt = (url: string) =>
		new Promise<boolean>((done) => {
			let link = early
			if (!link) {
				if (!url) {
					if (!warned.has(theme)) {
						warned.add(theme)
						console.warn(
							`Parasol UI: no address for the "${theme}" theme's file, so it draws in its Light or Dark fallback. Build with Vite (the kit's parasol() plugin, or @parasolui/tokens/theme-sheets), call useThemeSheets({ ${theme}: url }), or import parasol-all-themes.css to have every theme up front.`,
						)
					}
					return done(false)
				}
				link = document.createElement('link')
				link.rel = 'stylesheet'
				// link-ok: a stylesheet address the app's build made (its bundler or the kit's plugin), never a person's link.
				link.href = url
				link.dataset.parasolTheme = theme
			}
			const finish = (ok: boolean) => {
				// Every other copy of the theme's file goes, and this one too if it failed.
				for (const other of document.head.querySelectorAll<HTMLLinkElement>(`link[data-parasol-theme="${theme}"]`)) if (other !== link || !ok) other.remove()
				done(ok)
			}
			link.addEventListener('load', () => finish(true), { once: true })
			link.addEventListener('error', () => finish(false), { once: true })
			if (!link.isConnected) document.head.insertBefore(link, firstSheet())
		})
	const url = early ? '' : urlOf(theme)
	p = (typeof url === 'string' ? fetchIt(url) : url.then(fetchIt)).then((ok) => {
		loading.delete(theme)
		if (ok) loaded.add(theme)
		else failed.add(theme)
		return ok
	})
	loading.set(theme, p)
	return p
}

/**
 * Where a theme's file goes: before the page's first stylesheet, where the boot script puts it and where every theme's
 * tokens were in parasol-all-themes.css, so the app's own CSS (an override of a theme's tokens) always comes after it.
 */
const firstSheet = () => document.head.querySelector('link[rel~="stylesheet"]:not([data-parasol-theme]), style')

/** Forgets every sheet (tests). */
export function resetThemeSheets() {
	given = undefined
	said = undefined
	kit = undefined
	cssWatch?.()
	cssWatch = undefined
	scopeWatch?.disconnect()
	scopeWatch = undefined
	listeners.clear()
	loading.clear()
	loaded.clear()
	failed.clear()
	warned.clear()
	if (typeof document !== 'undefined') for (const link of document.querySelectorAll('link[data-parasol-theme]')) link.remove()
}
