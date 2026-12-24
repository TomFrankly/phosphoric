/**
 * The kit's Vite plugin. Every app on @parasolui/ui adds it:
 *
 *   import { parasol } from '@parasolui/ui/vite'
 *   export default defineConfig({ plugins: [svelte(), tailwindcss(), parasol({ icons: 'src/app-icons.ts' })] })
 *
 * - `icons`: the app's icon module (it registers its icons with Iconify), which the kit's ParasolIcon
 *   imports as `#app-icons`. Left out, icons are fetched from Iconify's API as they're drawn, so each
 *   shows a moment late, and the plugin says so when the app starts (`iconsWarning`). `icons: false`
 *   fetches them on purpose, without the warning.
 * - Flourish flags: each piece in ../flourishes/<id>.json has a `default`; `flag('<id>')` in the
 *   kit reads them from `__PARASOL_FLOURISH_DEFAULTS__`, which this defines. `flourishes: { id: bool }`
 *   overrides a default for one app.
 * - `theme`: `{ key, fallback?, darkClass?, pageColors? }`, the options the app gives `createTheme`. The saved theme
 *   goes on <html> from a small script at the top of index.html's <head> (theme-boot.mjs), and a theme that isn't in
 *   parasol.css has its file fetched before the first frame (for at most a second), so a reload paints in the saved
 *   theme with no flash of the default. Before it, a JSON map of each theme's file as the build named it
 *   (`#parasol-theme-sheets`), which the boot script and the theme state read, so storage only ever holds a theme id.
 *   Under a strict Content Security Policy, allow the script by `themeBootHash(theme)` or set Vite's `html.cspNonce`.
 * - `offline: true`: the build writes sw.js, which saves the app's files so it loads with no network (offline.mjs), for an
 *   app whose data is on the device. `{ skip, saveOnUse, serverPaths }` says which files and addresses are different.
 *   The app starts it with `offline.start()` (`@parasolui/ui/offline`). To turn it off later, set `false`: that
 *   build's sw.js removes the saved copy. Left out, there is no sw.js.
 * - Markup mode lives in its own package now: `@parasolui/markup`, with its own plugin (`@parasolui/markup/vite`).
 * - Direct imports (./barrels.mjs): on the dev server, `import { A } from '@parasolui/ui/desktop'` (or any
 *   index that only re-exports) is served as an import of A's own file, so a page doesn't wait for
 *   every module the index names. A build is unchanged. `directImports: false` turns it off;
 *   `directImports: 'always'` does it in a build too, for an app that puts modules in chunks by hand
 *   (`manualChunks`): there an index import takes every module the index names into the chunk.
 * - Build defaults (buildDefaults): with no `build.target` of the app's own, class fields, private members, `?.` and
 *   `??=` stay native (Vite's default target lowers them).
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { directImports } from './barrels.mjs'
import { offlineBuild } from './offline.mjs'
import { THEME_SHEETS_ID, themeBootScript, themeSheetsJson } from './theme-boot.mjs'

const here = dirname(fileURLToPath(import.meta.url))

/** Each flourish's default, from the registry. */
export function flourishDefaults(dir = resolve(here, 'flourishes')) {
	/** @type {Record<string, boolean>} */
	const out = {}
	for (const file of readdirSync(dir)) {
		if (!file.endsWith('.json')) continue
		const piece = JSON.parse(readFileSync(resolve(dir, file), 'utf8'))
		if (typeof piece.id === 'string' && typeof piece.default === 'boolean') out[piece.id] = piece.default
	}
	return out
}

/**
 * The boot script's hash for a Content Security Policy (`script-src 'sha256-…'`), given the same `theme` options as the
 * plugin. The script's text depends only on them, so the hash changes only when they (or the kit) do.
 * @param {import('./theme-boot.mjs').ThemeBootOptions} theme
 */
export const themeBootHash = (theme) => `'sha256-${createHash('sha256').update(themeBootScript(theme)).digest('base64')}'`

/**
 * Syntax (esbuild's feature names) a build keeps as written when the app sets no `build.target`. Svelte compiles
 * `$state` in a class to private fields, and Vite's default target turns each into a WeakMap and helper calls, and
 * each `a?.b` into a null check. These need Chrome and Edge 91, Firefox 90 and Safari 15, all older than the browsers
 * the kit's CSS needs (README, "Browsers").
 */
const NATIVE_SYNTAX = [
	'class-field',
	'class-static-field',
	'class-private-field',
	'class-private-method',
	'class-private-accessor',
	'class-private-brand-check',
	'class-private-static-field',
	'class-private-static-method',
	'class-private-static-accessor',
	'optional-chain',
	'logical-assignment',
]

/**
 * What the plugin adds to an app's config: with no `build.target` of the app's own, esbuild is told the syntax above
 * is supported, so only that changes: the target, and with it the CSS, stay Vite's.
 * @param {import('vite').UserConfig} config
 * @returns {import('vite').UserConfig}
 */
function buildDefaults({ build = {}, esbuild } = {}) {
	if (build.target !== undefined || esbuild === false) return {}
	return { esbuild: { supported: { ...Object.fromEntries(NATIVE_SYNTAX.map((name) => [name, true])), ...esbuild?.supported } } }
}

/**
 * What the plugin tells an app that gave no `icons` (null when it gave a module, or `false` to fetch on purpose): every
 * icon then waits on Iconify's API the first time it's drawn.
 * @param {string | false | undefined} icons
 */
export const iconsWarning = (icons) =>
	icons === undefined
		? "parasol(): no `icons` bundle, so each icon is fetched from Iconify's API the first time it's drawn and shows late. Register your icons in a module and pass it (parasol({ icons: 'src/app-icons.ts' })), or pass `icons: false` to fetch them on purpose."
		: null

/** The folder of the tokens' per-theme files. */
const themesDir = () => resolve(dirname(realpathSync(createRequire(import.meta.url).resolve('@parasolui/tokens/theme-boot.json'))), 'themes')

/** A theme file in a build's bundle (its original path ends in the tokens' generated/themes/<id>.css): its id. */
const themeOfAsset = (/** @type {string} */ path) => /[\\/]tokens[\\/]generated[\\/]themes[\\/]([\w]+)\.css$/.exec(path)?.[1]

/**
 * @param {{ icons?: string | false, flourishes?: Record<string, boolean>, directImports?: boolean | 'always', theme?: import('./theme-boot.mjs').ThemeBootOptions, offline?: boolean | import('./offline.mjs').OfflineOptions }} [options]
 * @returns {import('vite').Plugin}
 */
export function parasol({ icons, flourishes = {}, directImports: direct = true, theme, offline } = {}) {
	const offlineCopy = offlineBuild(offline)
	const imports = direct ? directImports() : null
	let serving = false
	let base = '/'
	return {
		name: 'parasol',
		config(config, { command }) {
			// Vitest serves too, but a test that mocks an index needs its imports left as they are.
			serving = (command === 'serve' || direct === 'always') && !process.env.VITEST
			const root = resolve(config.root ?? process.cwd())
			return {
				define: {
					__PARASOL_FLOURISH_DEFAULTS__: JSON.stringify({ ...flourishDefaults(), ...flourishes }),
					// Whether the build has an sw.js that saves it, for offline.start(): never on the dev server.
					__PARASOL_OFFLINE__: JSON.stringify(command === 'build' && !!offline),
				},
				resolve: {
					alias: [{ find: '#app-icons', replacement: icons ? resolve(root, icons) : resolve(here, 'src/app-icons.ts') }],
				},
				...buildDefaults(config),
			}
		},
		transform(code, id) {
			return serving ? imports?.transform.call(this, code, id) : null
		},
		configResolved(config) {
			base = config.base
			offlineCopy.configResolved(config)
			const warning = process.env.VITEST ? null : iconsWarning(icons)
			if (warning) config.logger.warn(warning, { timestamp: true })
		},
		buildStart() {
			offlineCopy.buildStart()
		},
		writeBundle(options, bundle) {
			offlineCopy.writeBundle(options.dir ?? '', bundle, this.getModuleIds())
		},
		// Last, so the files it hashes are the ones the other plugins left.
		closeBundle: { order: 'post', sequential: true, handler: () => offlineCopy.closeBundle() },
		handleHotUpdate(ctx) {
			imports?.handleHotUpdate(ctx)
		},
		transformIndexHtml: {
			// After the build has named its files, so the map has each theme file's final address.
			order: 'post',
			handler(_html, ctx) {
				if (!theme) return []
				/** @type {Record<string, string>} */
				const sheets = {}
				const at = (/** @type {string} */ path) => (base === '' || base === './' ? './' : base) + path
				if (ctx.bundle) {
					for (const out of Object.values(ctx.bundle)) {
						if (out.type !== 'asset') continue
						const id = (out.originalFileNames ?? []).map(themeOfAsset).find(Boolean)
						if (id) sheets[id] = at(out.fileName)
					}
				} else {
					// The dev server serves the tokens' own files.
					const dir = themesDir()
					for (const f of readdirSync(dir)) if (f.endsWith('.css')) sheets[f.slice(0, -4)] = at(`@fs${dir.split('\\').join('/').replace(/^(?!\/)/, '/')}/${f}`)
				}
				const origins = /^https?:\/\//.test(base) ? [new URL(base).origin] : []
				return [
					{ tag: 'script', attrs: { type: 'application/json', id: THEME_SHEETS_ID }, children: themeSheetsJson(sheets, origins), injectTo: 'head-prepend' },
					{ tag: 'script', children: themeBootScript(theme), injectTo: 'head-prepend' },
				]
			},
		},
	}
}
