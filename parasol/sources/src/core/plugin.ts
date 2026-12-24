/**
 * How a source plugin is written. A plugin is one file that describes a place on the web and how
 * to search it:
 *
 *   export const myBooks = defineSource({
 *     id, name, icon, desc, group, gives, hosts,         // how it shows; what it carries; where it asks
 *     auth: { send, keys, steps, check },                // only when its API needs a key
 *     headers, proxy,                                    // sent with every request; through the app's relay
 *     collections(ctx), search(query, page, ctx),        // what it has, and finding it
 *     get(key, ctx),                                     // one item again, for Refresh
 *     explain(status, body)                              // its API's errors in plain words
 *   })
 *
 * Requests go only through `ctx.json`, which:
 * - refuses any host the plugin didn't declare in `hosts`;
 * - sends no cookies and no referrer, and gives up after TIMEOUT;
 * - follows no redirect when it carries a key, and takes no reply a redirect brought from another host;
 * - refuses a reply bigger than REPLY_MAX or one that isn't JSON;
 * - adds the person's API key the way `auth.send` says (the plugin never sees where keys are kept)
 *   and turns a refused key into a KeyError, so the app can ask for a new one;
 * - says a 429 in plain words, with how long to wait.
 *
 * Whatever the plugin returns goes through the cleaner (clean.ts) before anyone sees it.
 */
import { cleanItem, cleanPage, scrubbed, type CleanOptions } from './clean'
import type { ApiKey, Collection, ListResult, Query, SearchPage, Source, SourceItem } from './model'
import { memoryKeyStore, type KeyStore } from './keys'

/** What a plugin gets with each call. */
export type SourceContext = {
	/** Aborts when the search is replaced or the picker closes. */
	signal?: AbortSignal
	/** Fetches JSON from one of the plugin's hosts, with its key added: a GET, or a POST of `body` as JSON. `missing` comes back for a 404. */
	json<T>(url: string, opts?: { body?: unknown; missing?: T; signal?: AbortSignal }): Promise<T>
}

export type SourcePlugin = Omit<Source, 'key' | 'collections' | 'search' | 'get' | 'use' | 'list'> & {
	auth?: ApiKey
	/** Headers every request carries, such as an API version. */
	headers?: Record<string, string>
	/** Asks through the app's relay, for an API that doesn't let browsers call it. */
	proxy?: boolean
	/** The app made this source's data itself (its samples): its pictures may be data: addresses. */
	own?: boolean
	collections?(ctx: SourceContext): Promise<Collection[]>
	search(query: Query, page: number, ctx: SourceContext): Promise<SearchPage>
	get?(key: string, ctx: SourceContext): Promise<SourceItem | null>
	/** A person picked `item`: return it ready to use (or nothing to keep it as it is), and tell the API when its terms ask (some count downloads). */
	use?(item: SourceItem, ctx: SourceContext): Promise<SourceItem | void>
	list?: { hint: string; about?: string; find(text: string, ctx: SourceContext): Promise<ListResult> }
	/** Its API's error reply in plain words, or nothing for the usual ones. Never put the request's address in it. */
	explain?(status: number, body: unknown): Error | undefined
}

/** Thrown when a source needs an API key and has none, or the API refused the one it has. */
export class KeyError extends Error {
	readonly reason: 'missing' | 'refused'
	constructor(reason: 'missing' | 'refused', message: string) {
		super(message)
		this.name = 'KeyError'
		this.reason = reason
	}
}

/** Thrown when a plugin asks a host it didn't declare. A bug in the plugin, so it says which. */
export class HostError extends Error {
	constructor(source: string, host: string) {
		super(`${source} asked ${host}, which it doesn't list in its hosts.`)
		this.name = 'HostError'
	}
}

/** A request the relay sends for a `proxy` source. */
export type RelayRequest = { url: string; method: 'GET' | 'POST'; headers: Record<string, string>; body?: string }

/** What the app gives every source: where keys are kept, its relay, and how to tell people a service is busy. */
export type SourceHost = {
	keys: KeyStore
	/** Sends a proxy source's request from the app's server. Without one, proxy sources can't search. */
	relay?: (req: RelayRequest) => Promise<Response>
	/** A service is limiting requests: the app can show it once (a toast). */
	notify?: (source: string, message: string) => void
	/** Where a person adds a key, for the "needs a key" message: "Settings › Sources". */
	keysAt?: string
}

let host: SourceHost = { keys: memoryKeyStore() }
/** Sets where every source reads keys, its relay and its notices. The app calls it once at its root. */
export const setSourceHost = (h: Partial<SourceHost>): void => void (host = { ...host, ...h })

/** Saves a person's key for a source (after `source.key.test` passed); '' removes it. */
export const saveSourceKey = (sourceId: string, key: string): Promise<void> => host.keys.write(sourceId, key)
/** Where the app says keys are added ("Settings › Sources"), if it said. */
export const keysAt = (): string | undefined => host.keysAt

/** How long a request may take. */
export const TIMEOUT = 15_000
/** The biggest reply read, in characters. */
export const REPLY_MAX = 5_000_000

/** Whether `hostname` is one of `hosts` ("api.example.com", or "*.example.com" for its subdomains). */
export function hostAllowed(hostname: string, hosts: string[]): boolean {
	const h = hostname.toLowerCase()
	return hosts.some((pattern) => {
		const p = pattern.toLowerCase()
		return p.startsWith('*.') ? h.endsWith(p.slice(1)) && h.length > p.length - 1 : h === p
	})
}

/** "in about 4 minutes", from a Retry-After header. */
function waitFrom(header: string | null): string {
	const s = header ? (Number.isFinite(Number(header)) ? Number(header) : (Date.parse(header) - Date.now()) / 1000) : NaN
	if (!Number.isFinite(s)) return 'in a minute or two'
	if (s < 60) return 'in a moment'
	const m = Math.round(s / 60)
	return m <= 1 ? 'in about a minute' : m < 60 ? `in about ${m} minutes` : 'in an hour or so'
}

/** `url` with `key` added the way `send` says, and the request's headers. */
function withKey(url: URL, key: string, send: ApiKey['send'] | undefined, extra: Record<string, string> = {}): [URL, Record<string, string>] {
	const headers: Record<string, string> = { Accept: 'application/json', ...extra }
	if (!send || !key) return [url, headers]
	if ('header' in send) return [url, { ...headers, [send.header]: (send.prefix ?? '') + key }]
	const u = new URL(url)
	u.searchParams.set(send.query, key)
	return [u, headers]
}

/** `work`, or the signal's reason as soon as it aborts: a relay isn't handed the signal, so nothing else would end its wait. */
async function until<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
	let stop = () => {}
	const aborted = new Promise<never>((_, reject) => {
		stop = () => reject(signal.reason)
		if (signal.aborted) stop()
		else signal.addEventListener('abort', stop, { once: true })
	})
	try {
		return await Promise.race([work, aborted])
	} finally {
		signal.removeEventListener('abort', stop)
	}
}

/** A reply's JSON, read a piece at a time so one that never says how big it is stops at REPLY_MAX. */
async function readJson(r: Response, signal: AbortSignal): Promise<unknown> {
	const tooBig = () => new Error('The reply was too big to read.')
	const length = Number(r.headers.get('content-length'))
	if (Number.isFinite(length) && length > REPLY_MAX) throw tooBig()
	let text = ''
	const reader = r.body?.getReader()
	if (reader) {
		const decoder = new TextDecoder()
		try {
			for (;;) {
				const { done, value } = await until(reader.read(), signal)
				text += done ? decoder.decode() : decoder.decode(value, { stream: true })
				if (text.length > REPLY_MAX) throw tooBig()
				if (done) break
			}
		} catch (e) {
			reader.cancel().catch(() => {})
			throw e
		}
	}
	try {
		return JSON.parse(text)
	} catch {
		throw new Error('The reply wasn’t data this app can read.')
	}
}

/** Turns a plugin into a source the app can use. */
export function defineSource(plugin: SourcePlugin): Source {
	const { auth, headers: always, proxy, own, collections, search, get, use, list, explain, ...shown } = plugin
	const clean: CleanOptions = { own }

	function context(key: string, signal?: AbortSignal): SourceContext {
		return {
			signal,
			async json<T>(address: string, { body, missing, signal: callerSignal = signal }: { body?: unknown; missing?: T; signal?: AbortSignal } = {}) {
				let url: URL
				try {
					url = new URL(address)
				} catch {
					throw new HostError(plugin.name, '(not an address)')
				}
				if (url.protocol !== 'https:' || !hostAllowed(url.hostname, plugin.hosts)) throw new HostError(plugin.name, url.protocol === 'https:' ? url.hostname : `${url.protocol}//${url.hostname}`)
				const [target, headers] = withKey(url, key, auth?.send, always)
				const method = body === undefined ? 'GET' : 'POST'
				const text = body === undefined ? undefined : JSON.stringify(body)
				if (text !== undefined) headers['Content-Type'] = 'application/json'
				const timeout = AbortSignal.timeout(TIMEOUT)
				const own = callerSignal ? AbortSignal.any([callerSignal, timeout]) : timeout
				let r: Response
				try {
					if (proxy) {
						if (!host.relay) throw new Error(`${plugin.name} needs this app’s server, which isn’t set up here.`)
						r = await until(host.relay({ url: target.href, method, headers, body: text }), own)
					} else {
						// A browser keeps a header of one's own across a redirect, so with a key there's no following one.
						r = await fetch(target, { method, headers, body: text, signal: own, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: auth && key ? 'error' : 'follow' })
					}
				} catch (e) {
					if (callerSignal?.aborted) throw e
					if (timeout.aborted) throw new Error(`${plugin.name} didn’t answer in time.`)
					if (e instanceof Error && !(e instanceof TypeError)) throw e
					// A firewall's limit can answer without CORS headers, which reads as no answer.
					throw new Error(`Couldn’t reach ${plugin.name}. It may be limiting requests, or be offline.`)
				}
				// A redirect may have ended at a host the plugin didn't declare.
				if (!proxy && r.url) {
					const from = new URL(r.url)
					if (from.protocol !== 'https:' || !hostAllowed(from.hostname, plugin.hosts)) throw new HostError(plugin.name, from.hostname)
				}
				const read = () =>
					readJson(r, own).catch((e: unknown) => {
						throw timeout.aborted && !callerSignal?.aborted ? new Error(`${plugin.name} didn’t answer in time.`) : e
					})
				if (r.ok) return (await read()) as T
				if (r.status === 404 && missing !== undefined) return missing
				const reply = await read().catch((): unknown => null)
				const said = explain?.(r.status, reply)
				if (said) throw said
				if (auth && (r.status === 401 || r.status === 403)) throw new KeyError('refused', `${plugin.name} didn’t accept that key.`)
				if (r.status === 429) {
					const message = `${plugin.name} is limiting requests. Try again ${waitFrom(r.headers.get('retry-after'))}.`
					host.notify?.(plugin.name, message)
					throw new Error(message)
				}
				throw new Error(`${plugin.name} answered ${r.status}.`)
			},
		}
	}
	/** The context for a call, with the saved key, or a KeyError saying where to add one. */
	async function ctx(signal?: AbortSignal) {
		if (!auth) return context('', signal)
		const key = await host.keys.read(plugin.id)
		if (!key) throw new KeyError('missing', `${plugin.name} needs an API key.${host.keysAt ? ` Add one in ${host.keysAt}.` : ''}`)
		return context(key, signal)
	}
	/** Errors keep no address that might hold a key. */
	const guarded = async <T>(run: () => Promise<T>): Promise<T> => {
		try {
			return await run()
		} catch (e) {
			if (e instanceof Error && /https?:\/\//.test(e.message)) e.message = e.message.replace(/https?:\/\/\S+/g, (u) => scrubbed(u, auth && 'query' in auth.send ? [auth.send.query] : []))
			throw e
		}
	}

	return {
		...shown,
		...(auth
			? {
					key: {
						...auth,
						test: async (key: string, signal?: AbortSignal): Promise<void> =>
							guarded(async (): Promise<void> => void (typeof auth.check === 'string' ? await context(key, signal).json(auth.check) : await context(key, signal).json(auth.check.url, { body: auth.check.body }))),
					},
				}
			: {}),
		...(collections ? { collections: async (signal) => guarded(async () => collections(await ctx(signal))) } : {}),
		search: async (query, page, signal) => guarded(async () => cleanPage(await search(query, page, await ctx(signal)), clean)),
		...(get ? { get: async (key, signal) => guarded(async () => cleanItem(await get(key, await ctx(signal)), clean)) } : {}),
		...(use ? { use: async (item, signal) => guarded(async () => cleanItem((await use(item, await ctx(signal))) ?? item, clean) ?? item) } : {}),
		...(list
			? {
					list: {
						hint: list.hint,
						...(list.about ? { about: list.about } : {}),
						find: async (text, signal) =>
							guarded(async () => {
								const r = await list.find(text, await ctx(signal))
								return { found: r.found.flatMap(({ item, count }) => { const c = cleanItem(item, clean); return c ? [{ item: c, count }] : [] }), missing: r.missing.slice(0, 500) }
							}),
					},
				}
			: {}),
	}
}

/**
 * A source over a fixed list the app made itself (its samples): searches titles and credits as you
 * type. Its pictures may be data: addresses.
 */
export function listSource(o: Omit<SourcePlugin, 'search' | 'local' | 'own' | 'hosts' | 'gives'> & { gives?: SourcePlugin['gives']; items: SourceItem[] }): Source {
	const { items, gives = ['pictures'], ...rest } = o
	return defineSource({
		...rest,
		gives,
		hosts: [],
		local: true,
		own: true,
		browse: true,
		search: async (query) => {
			const q = query.text.trim().toLowerCase()
			const found = q ? items.filter((i) => [i.title, i.subtitle, i.credit?.text].some((t) => t?.toLowerCase().includes(q))) : items
			return { items: found, more: false, total: found.length }
		},
	})
}
