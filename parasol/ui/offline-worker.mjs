/**
 * The service worker behind `parasol({ offline: true })`: what offline.mjs writes to sw.js, given the build's files. It
 * runs as a string (`offlineWorker.toString()`), so it imports nothing and reads only `o` and the browser's globals.
 *
 * - Install saves every file, all or nothing: one that doesn't load fails the install, and the version before it stays
 *   in use until the browser tries again. A file whose content an earlier version has is copied from there; the rest
 *   are fetched past the HTTP cache.
 * - A page load gets the saved page, or the app's index.html. A GET for a saved file gets the saved copy, and a part of
 *   it for a Range request (audio and video). Everything else (an API, another origin, `serverPaths`) isn't touched.
 * - A new version waits until the page posts `skip-waiting` (offline.svelte.ts) or every tab of the old one is closed.
 * - Tabs still on an older version keep getting their chunks from its cache, which goes once they're closed (`tidy`).
 * - With no files (`offline: false`), the worker is the way out: it serves nothing, deletes what earlier ones
 *   saved and unregisters itself.
 *
 * Cache names hold the registration's scope, so two apps on one origin never touch each other's.
 *
 * @param {OfflineWorkerOptions} o
 */
export function offlineWorker(o) {
	/** @type {any} The worker's global scope: TypeScript's DOM types don't have it. */
	const sw = self
	const scope = new URL(sw.registration.scope)
	const root = scope.pathname
	const PREFIX = `parasol-offline:${root}:`
	const CACHE = PREFIX + o.version
	/** Files saved the first time they're used. No version in its name: it outlives builds. */
	const USED = `${PREFIX}used`
	const files = new Map(Object.entries(o.files))
	const onUse = new Map(Object.entries(o.onUse))
	const server = o.server.map(([source, flags]) => new RegExp(source, flags))

	const address = (/** @type {string} */ path) => new URL(path.split('/').map(encodeURIComponent).join('/'), scope).href
	/** A file's key names its content, so the same file is known in another version's cache, and a changed one isn't. */
	const keyOf = (/** @type {string} */ path, /** @type {string} */ hash) => `${address(path)}?rev=${hash}`
	/** The tabs that were open when a version was replaced, kept in its cache. */
	const TABS = `${scope.href}?tabs`
	/** An earlier version's cache of this app's (a deeper scope's name has another `:` after the prefix). */
	const isOld = (/** @type {string} */ name) => name.startsWith(PREFIX) && !name.slice(PREFIX.length).includes(':') && name !== CACHE && name !== USED

	/** Saves one file, or throws saying why it can't be. */
	async function save(/** @type {Cache} */ cache, /** @type {string} */ path, /** @type {string} */ hash) {
		const key = keyOf(path, hash)
		const had = await caches.match(key)
		if (had) return cache.put(key, had)
		const res = await fetch(address(path), { cache: 'reload' })
		// A host that answers a missing file with the app's page, or the app's address with a sign-in page, isn't sending the file.
		const wrongPage = path === '' || path.endsWith('/') ? res.redirected : !/\.x?html?$/.test(path) && /^text\/html/.test(res.headers.get('content-type') || '')
		if (!res.ok || wrongPage) throw new Error(`Offline copy not saved: ${address(path)} answered ${wrongPage ? 'with another page' : res.status}. If the host never serves it, add it to parasol({ offline: { skip } }).`)
		// A copy, as a redirected response can't answer a page load, and `Vary` would keep it from being found.
		const headers = new Headers(res.headers)
		headers.delete('vary')
		await cache.put(key, new Response(res.body, { headers }))
	}

	/** The bytes a Range request asked for, or the whole answer. */
	async function rangeOf(/** @type {Response} */ res, /** @type {Request} */ req) {
		const [, first, last] = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '') || []
		if (!first && !last) return res
		const body = await res.blob()
		const from = first ? Number(first) : Math.max(0, body.size - Number(last))
		const to = first && last ? Math.min(Number(last), body.size - 1) : body.size - 1
		const headers = new Headers(res.headers)
		headers.delete('content-encoding')
		headers.set('accept-ranges', 'bytes')
		if (from > to) {
			headers.set('content-range', `bytes */${body.size}`)
			headers.set('content-length', '0')
			return new Response(null, { status: 416, headers })
		}
		headers.set('content-range', `bytes ${from}-${to}/${body.size}`)
		headers.set('content-length', String(to - from + 1))
		return new Response(body.slice(from, to + 1), { status: 206, headers })
	}

	async function saved(/** @type {string} */ path, /** @type {Request} */ req) {
		const hit = await caches.match(keyOf(path, files.get(path) || ''), { cacheName: CACHE })
		return hit ? rangeOf(hit, req) : fetch(req)
	}

	/** A file saved on its first use. When a new build changed it and there's no network, the copy from before answers. */
	async function used(/** @type {string} */ path, /** @type {Request} */ req) {
		const cache = await caches.open(USED)
		const key = keyOf(path, onUse.get(path) || '')
		let hit = await cache.match(key)
		if (!hit) {
			try {
				await save(cache, path, onUse.get(path) || '')
				for (const old of await cache.keys(address(path), { ignoreSearch: true })) if (old.url !== key) await cache.delete(old)
			} catch {
				// Offline, not on the host, or no room for it: the older copy, else the network's own answer.
			}
			hit = await cache.match(address(path), { ignoreSearch: true })
		}
		return hit ? rangeOf(hit, req) : fetch(req)
	}

	/** A built file this version doesn't have: a tab still open on an older one is asking for its own. */
	async function older(/** @type {string} */ path, /** @type {Request} */ req) {
		for (const name of (await caches.keys()).filter(isOld)) {
			const hit = await caches.match(address(path), { cacheName: name, ignoreSearch: true })
			if (hit) return rangeOf(hit, req)
		}
		return fetch(req)
	}

	let tidied = false
	/** @type {Promise<void> | undefined} */
	let tidying
	/** Deletes an older version's cache once no tab that was open on it is left. */
	const tidy = () =>
		(tidying ??= (async () => {
			// A version on its way has a cache of its own, which isn't an old one.
			const incoming = () => sw.registration.installing || sw.registration.waiting
			if (incoming()) return
			const old = (await caches.keys()).filter(isOld)
			if (incoming()) return
			const windows = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true })
			/** @type {string[]} */
			const open = windows.filter((/** @type {any} */ c) => c.url.startsWith(scope.href)).map((/** @type {any} */ c) => c.id)
			let left = false
			for (const name of old) {
				const cache = await caches.open(name)
				const noted = await cache.match(TABS)
				const tabs = noted ? await noted.json() : open
				if (!tabs.some((/** @type {string} */ id) => open.includes(id))) {
					await caches.delete(name)
					continue
				}
				left = true
				if (!noted) await cache.put(TABS, new Response(JSON.stringify(open)))
			}
			if (left) return
			tidied = true
			if (files.size) return
			await caches.delete(USED)
			await sw.registration.unregister()
		})().finally(() => (tidying = undefined)))
	/** @type {Promise<void> | undefined} */
	let looking
	/** `tidy`, and once more a second later: a page being replaced by a reload is still listed while the new one loads. */
	const tidySoon = () =>
		(looking ??= (async () => {
			await tidy()
			if (tidied) return
			await new Promise((done) => setTimeout(done, 1000))
			await tidy()
		})().finally(() => (looking = undefined)))

	sw.addEventListener('install', (/** @type {any} */ e) => {
		if (!files.size) return
		const install = async () => {
			const cache = await caches.open(CACHE)
			try {
				await Promise.all([...files].map(([path, hash]) => save(cache, path, hash)))
			} catch (error) {
				await caches.delete(CACHE)
				throw error
			}
		}
		e.waitUntil(install())
	})

	sw.addEventListener('activate', (/** @type {any} */ e) => {
		const activate = async () => {
			await tidy()
			if (onUse.size || (await caches.has(USED))) {
				const cache = await caches.open(USED)
				const kept = new Set([...onUse.keys()].map(address))
				for (const req of await cache.keys()) if (!kept.has(req.url.split('?')[0])) await cache.delete(req)
			}
			await sw.clients.claim()
		}
		e.waitUntil(activate())
	})

	sw.addEventListener('message', (/** @type {any} */ e) => {
		if (e.data === 'skip-waiting') sw.skipWaiting()
	})

	sw.addEventListener('fetch', (/** @type {any} */ e) => {
		if (!tidied) e.waitUntil(tidySoon())
		/** @type {Request} */
		const req = e.request
		const url = new URL(req.url)
		if (req.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(root)) return
		let path = ''
		try {
			path = decodeURIComponent(url.pathname.slice(root.length)).replace(/(^|\/)index\.html$/, '$1')
		} catch {
			return
		}
		if (files.has(path)) return e.respondWith(saved(path, req))
		if (onUse.has(path)) return e.respondWith(used(path, req))
		if (req.mode !== 'navigate') {
			// Built files only, so an API's answer never passes through here.
			if (!tidied && (o.assets ? path.startsWith(o.assets) : req.destination)) e.respondWith(older(path, req))
			return
		}
		// A page load. With no files of its own (`offline: false`) the network answers it.
		if (!files.size || server.some((re) => re.test(path))) return
		if (files.has(`${path}.html`)) return e.respondWith(saved(`${path}.html`, req))
		// A page inside a page (an embed, a preview) is the server's.
		if (/^(iframe|frame|embed|object)$/.test(req.destination)) return
		// An address that ends like a file (a PDF opened in a tab) is asked for first; with no network it may still be the app's route.
		if (/\.[^/]*$/.test(path)) return e.respondWith(fetch(req).catch(() => saved('', req)))
		e.respondWith(saved('', req))
	})
}

/**
 * @typedef {object} OfflineWorkerOptions
 * @property {string} version Changes with any file's content or option.
 * @property {Record<string, string>} files Saved at install: each path under the scope ('' is the app's index.html), and its content's hash.
 * @property {Record<string, string>} onUse Saved the first time they're used.
 * @property {string} assets Where the build's hashed files are ('assets/').
 * @property {[source: string, flags: string][]} server Page loads the server answers.
 */
