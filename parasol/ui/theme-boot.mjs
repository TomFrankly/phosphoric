/**
 * The saved theme on <html> before anything else loads: a small script for the top of a page's <head>, so a reload in a
 * theme other than the default paints in it from the first frame (no flash of the wrong theme). It reads the choice
 * `createTheme` saved under the same key and puts on the same classes the theme state does (`theme.svelte.ts`). For a
 * theme that isn't in base.css it also adds that theme's stylesheet, render-blocking for at most a second
 * (`BOOT_WAIT_MS`): a slow or stalled file never holds the page, which then paints in the theme's Light or Dark
 * fallback and takes the theme's colors when the file arrives.
 *
 * The file's address comes from the page, never from storage: the kit's Vite plugin writes each theme's address as
 * the build made it into `<script type="application/json" id="parasol-theme-sheets">` (`themeSheetsJson`), and only an
 * address on the page's origin or one the map lists (`origins`, the build's own) is used. Storage holds only the theme's
 * id, so a changed entry can't load a stylesheet from anywhere else.
 *
 * The kit's Vite plugin puts both in index.html: `parasol({ theme: { key: 'my-app:theme' } })`, with the key, fallback
 * and darkClass the app gives `createTheme`. A page built some other way inlines `themeBootScript({ key })` in its <head>
 * itself, after the map if it has one (without a map, the theme's classes still go on, so a dark theme starts dark).
 * `pageColors: true` also paints the page's background and text in the saved theme, for a page whose own CSS doesn't
 * have the kit's tokens yet. The script's text depends only on its options, so a strict Content Security Policy can
 * allow it by hash (`themeBootHash` in `@parasolui/ui/vite`) or by nonce (Vite's `html.cspNonce`); the map is JSON,
 * which a policy doesn't block.
 *
 * Plain JS with no imports but the theme list, so Node (the Vite plugin) and the browser both run it.
 */
import data from '@parasolui/tokens/theme-boot.json' with { type: 'json' }

/** The id of the page's JSON map of theme files (theme-sheets.ts reads it too). */
export const THEME_SHEETS_ID = 'parasol-theme-sheets'

/** The longest the saved theme's file holds the first paint (ms); after that the page paints in its Light or Dark fallback. */
export const BOOT_WAIT_MS = 1000

/** The attribute the boot script sets on <html> when it painted the page colours, so the theme state takes them off. */
export const PAGE_COLORS_ATTR = 'data-parasol-page-colors'

/**
 * @typedef {object} ThemeBootOptions
 * @property {string} key The storage key `createTheme` remembers the choice under.
 * @property {string} [fallback] The choice before anything is saved (`createTheme`'s fallback): 'system' when left out.
 * @property {boolean} [darkClass] Also put `.dark` on <html> for a dark theme (`createTheme`'s darkClass).
 * @property {boolean} [pageColors] Paint <html>'s background and text in the theme's page colours, for a page whose own
 *   CSS has no kit tokens yet. The theme state takes them off when it paints.
 */

/**
 * What the script runs, given its options and the theme list. Written to run as a string in an old browser too (`var`,
 * no arrows). Also called directly by the tests.
 * @param {{ key: string, fallback: string, darkClass: boolean, pageColors: boolean, wait: number, id: string }} o
 * @param {{ themes: string[], dark: string[], base: string[], page: Record<string, { background: string, foreground: string }> }} d
 */
export function bootTheme(o, d) {
	var root = document.documentElement
	var list = root.classList
	var choice = o.fallback
	var saved = null
	try {
		saved = JSON.parse(localStorage.getItem(o.key) || 'null')
	} catch (e) {}
	if (saved && (saved.choice === 'system' || d.themes.indexOf(saved.choice) >= 0)) choice = saved.choice
	var theme = choice === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : choice
	if (d.themes.indexOf(theme) < 0) return
	var dark = d.dark.indexOf(theme) >= 0
	list.add(dark ? 'dark-mode' : 'light-mode')
	if (theme !== 'light') list.add('parasol-' + theme)
	if (theme !== 'light' && theme !== 'dark') list.add(theme + '-mode')
	if (o.darkClass && dark) list.add('dark')
	root.style.colorScheme = dark ? 'dark' : 'light'
	var page = o.pageColors && d.page[theme]
	if (page) {
		root.style.backgroundColor = page.background
		root.style.color = page.foreground
		root.setAttribute('data-parasol-page-colors', '')
	}
	if (d.base.indexOf(theme) >= 0) return
	var el = document.getElementById(o.id)
	var map = null
	try {
		map = el && JSON.parse(el.textContent || 'null')
	} catch (e) {}
	var href = map && map.sheets && map.sheets[theme]
	if (typeof href !== 'string') return
	var url = new URL(href, document.baseURI)
	var origins = map.origins || []
	// Only the page's origin or one the map names (a `javascript:` or `data:` address has none).
	if (url.origin !== location.origin && origins.indexOf(url.origin) < 0) return
	var link = document.createElement('link')
	link.rel = 'stylesheet'
	// link-ok: the address the app's build wrote into the page for this theme's file, on its own origin.
	link.href = url.href
	link.setAttribute('blocking', 'render')
	link.setAttribute('data-parasol-theme', theme)
	link.onload = function () {
		link.setAttribute('data-parasol-state', 'loaded')
	}
	link.onerror = function () {
		link.setAttribute('data-parasol-state', 'failed')
	}
	// The file is optional (base.css draws the fallback): it may hold the first paint only so long.
	setTimeout(function () {
		link.removeAttribute('blocking')
	}, o.wait)
	// Before the page's first stylesheet, as theme-sheets.ts does, so the app's own CSS always comes after it.
	var first = document.head.querySelector('link[rel~="stylesheet"]:not([data-parasol-theme]), style')
	document.head.insertBefore(link, first)
}

/**
 * The script's text, to inline as the first thing in <head> (`<script>…</script>`), after the map of theme files if the
 * page has one. About 2.8 KB, or 4.9 KB with `pageColors`. It depends only on the options, so its hash is stable.
 * @param {ThemeBootOptions} options
 * @returns {string}
 */
export function themeBootScript({ key, fallback = 'system', darkClass = false, pageColors = false }) {
	const o = { key, fallback, darkClass, pageColors, wait: BOOT_WAIT_MS, id: THEME_SHEETS_ID }
	const d = { themes: data.themes, dark: data.dark, base: data.base, page: pageColors ? data.page : {} }
	// The function's own text, without its comment lines and indents.
	const fn = bootTheme.toString().replace(/^\s*\/\/.*\n/gm, '').replace(/\n\s*/g, '\n')
	return `(function(){try{(${fn})(${json(o)},${json(d)})}catch(e){}})()`
}

/** JSON for a <script> element: `<` can end the element early, so it is escaped (JSON keeps none but an app's own text). */
const json = (/** @type {unknown} */ v) => JSON.stringify(v).replace(/</g, '\\u003c')

/**
 * The text of the page's map of theme files, for `<script type="application/json" id="parasol-theme-sheets">`: each
 * theme id's address as the build made it, and `origins` other than the page's that the addresses may be on (a build
 * whose base is another host).
 * @param {Record<string, string>} sheets
 * @param {string[]} [origins]
 * @returns {string}
 */
export const themeSheetsJson = (sheets, origins = []) => json({ sheets, origins })

/** Each theme's page colours (background and text), for a page that paints in a theme before the kit's CSS loads. */
export const themePageColors = /** @type {Record<string, { background: string, foreground: string }>} */ (data.page)
