/**
 * `parasol({ offline: true })`: the build writes sw.js, a service worker (offline-worker.mjs) that saves the build's
 * files and those in public/, so an app that keeps its data on the device also loads with no network. The app
 * starts it with `offline.start()` from `@parasolui/ui/offline`. `offline: false` writes an sw.js that removes an
 * earlier build's copy instead. Left out, a build has no sw.js. The dev server never has one.
 *
 * The files are listed and hashed once the whole build is on disk, so the version covers what is served: index.html
 * after every plugin, CSS, assets and public files by their content. An identical build has an identical sw.js.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { offlineWorker } from './offline-worker.mjs'

/**
 * A file or address under the app's base path, with no leading slash: a glob (`*` within a folder, `**` across them:
 * 'dictionaries/**'; `?` is one character) or a RegExp.
 * @typedef {string | RegExp} OfflinePattern
 */

/**
 * @typedef {object} OfflineOptions
 * @property {OfflinePattern[]} [skip] Files not to save: they load from the network each time.
 * @property {OfflinePattern[]} [saveOnUse] Files to save the first time they're used, not on the first visit. A new
 *   build keeps the saved copy unless the file changed.
 * @property {OfflinePattern[]} [serverPaths] Addresses the server answers, so opening one isn't given the app's page
 *   ('auth/**'). `api/**` always is one.
 */

/** Never saved: files a host reads and doesn't serve (or serves as an error page), source maps, and dotfiles. */
const HOST_FILES = [/(^|\/)\./, /\.map$/, /^sw\.js$/, /^(_headers|_redirects|_routes\.json|CNAME|web\.config|vercel\.json|netlify\.toml|staticwebapp\.config\.json)$/, /^_worker\.js(\/|$)/, /^[1-5]\d\d\.html$/]

/** Addresses that are always the server's. Cloudflare answers cdn-cgi/ (signing out of Access) itself. */
const SERVER_PATHS = ['api/**', 'cdn-cgi/**', /(^|\/)\./]

/**
 * A pattern as a RegExp over a path with no leading slash.
 * @param {OfflinePattern} pattern
 */
export function offlinePattern(pattern) {
	// `g` and `y` would make a test depend on the one before it.
	if (pattern instanceof RegExp) return new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ''))
	const source = pattern
		.replace(/^\.?\//, '')
		.replace(/[\\^$+.()|[\]{}]/g, '\\$&')
		.replace(/\/\*\*$|\*\*\/|\*\*|\*|\?/g, (m) => ({ '/**': '(/.*)?', '**/': '(.*/)?', '**': '.*', '*': '[^/]*', '?': '[^/]' })[m] ?? m)
	return new RegExp(`^${source}$`)
}

/** @param {OfflinePattern[]} patterns */
const matcher = (patterns) => {
	const all = patterns.map(offlinePattern)
	return (/** @type {string} */ path) => all.some((re) => re.test(path))
}

const hashOf = (/** @type {string | Buffer<ArrayBufferLike>} */ content) => createHash('sha256').update(content).digest('hex').slice(0, 16)

/** Every file under `dir`, as paths with `/`. @returns {string[]} */
function filesIn(/** @type {string} */ dir, at = '') {
	if (!existsSync(join(dir, at))) return []
	return readdirSync(join(dir, at)).flatMap((name) => {
		const path = at + name
		return statSync(join(dir, path)).isDirectory() ? filesIn(dir, `${path}/`) : [path]
	})
}

/**
 * sw.js for the files at `paths` in `outDir`, and how much the first visit saves.
 * @param {{ outDir: string, paths: string[], assetsDir: string, options: OfflineOptions }} build
 */
export function offlineFile({ outDir, paths, assetsDir, options: { skip = [], saveOnUse = [], serverPaths = [] } }) {
	const isSkipped = matcher([...HOST_FILES, ...skip])
	const isOnUse = matcher(saveOnUse)
	/** @type {Record<string, string>} */
	const files = {}
	/** @type {Record<string, string>} */
	const onUse = {}
	let bytes = 0
	for (const path of [...new Set(paths)].sort()) {
		if (isSkipped(path) || !existsSync(join(outDir, path))) continue
		const content = readFileSync(join(outDir, path))
		// A folder's index.html is its address: '' for the app's.
		const at = path.replace(/(^|\/)index\.html$/, '$1')
		if (at !== '' && isOnUse(path)) onUse[at] = hashOf(content)
		else {
			files[at] = hashOf(content)
			bytes += content.length
		}
	}
	return { source: workerFile({ files, onUse, assets: assetsDir ? `${assetsDir}/` : '', server: [...SERVER_PATHS, ...serverPaths].map(offlinePattern) }), count: Object.keys(files).length, bytes, hasPage: '' in files }
}

/** @param {{ files: Record<string, string>, onUse: Record<string, string>, assets: string, server: RegExp[] }} options */
function workerFile({ server, ...rest }) {
	const o = { ...rest, server: server.map((re) => [re.source, re.flags]) }
	const code = offlineWorker.toString()
	const version = hashOf(code + JSON.stringify(o))
	return `// Written by parasol({ offline }) (@parasolui/ui/vite). Don't edit.\n;(${code})(${JSON.stringify({ version, ...o })})\n`
}

/** sw.js for `offline: false`: it deletes what an earlier build saved and unregisters itself. */
export const offlineRemover = (/** @type {string} */ assetsDir) => workerFile({ files: {}, onUse: {}, assets: assetsDir ? `${assetsDir}/` : '', server: [] })

/**
 * The plugin's part in a build, called from parasol()'s own hooks.
 * @param {boolean | OfflineOptions | undefined} option
 */
export function offlineBuild(option) {
	/** @type {import('vite').ResolvedConfig | undefined} */
	let config
	let outDir = ''
	let started = true
	/** @type {string[]} */
	let built = []
	const client = resolve(realpathSync(dirname(fileURLToPath(import.meta.url))), 'src/offline.svelte.ts')
	return {
		/** @param {import('vite').ResolvedConfig} resolved */
		configResolved(resolved) {
			config = option !== undefined && resolved.command === 'build' && !resolved.build.ssr ? resolved : undefined
			if (!config) return
			if (/^(https?:)?\/\//.test(config.base)) throw new Error(`parasol({ offline }): the base is on another origin (${config.base}), and a service worker can only save files from the app's own. Use a path.`)
			if (config.publicDir && existsSync(join(config.publicDir, 'sw.js'))) throw new Error('parasol({ offline }) writes sw.js, and public/ has one already. Remove one of them.')
		},
		buildStart() {
			built = []
			outDir = ''
		},
		/** @param {string} dir @param {Record<string, unknown>} bundle @param {Iterable<string>} modules */
		writeBundle(dir, bundle, modules) {
			if (!config) return
			outDir = resolve(config.root, dir)
			built.push(...Object.keys(bundle))
			started = [...modules].some((id) => id.split('?')[0] === client)
		},
		closeBundle() {
			// Nothing was written: the build failed, or the app asked for none (`write: false`).
			if (!config || !outDir) return
			const { assetsDir } = config.build
			if (!option) return writeFileSync(join(outDir, 'sw.js'), offlineRemover(assetsDir))
			const publicFiles = config.publicDir && config.build.copyPublicDir ? filesIn(config.publicDir) : []
			const { source, count, bytes, hasPage } = offlineFile({ outDir, paths: [...built, ...publicFiles], assetsDir, options: option === true ? {} : option })
			if (!hasPage) return config.logger.warn('parasol({ offline }): the build has no index.html, so no sw.js was written.')
			writeFileSync(join(outDir, 'sw.js'), source)
			config.logger.info(`sw.js saves ${count} files for offline use, ${(bytes / 1e6).toFixed(1)} MB before compression.`)
			if (!started) config.logger.warn("parasol({ offline }): nothing in the app starts it, so no one gets an offline copy. Call offline.start({ toaster }) from '@parasolui/ui/offline' once the app has mounted.")
		},
	}
}
