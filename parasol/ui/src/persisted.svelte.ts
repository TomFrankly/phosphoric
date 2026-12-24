/**
 * A value remembered across visits, in localStorage. Every app kept writing the same read /
 * try / $effect by hand; this is that, once.
 *
 *   const layout = persisted('myapp:layout', { sidebar: 'open' })
 *   layout.current.sidebar = 'rail'      // deep changes save too
 *
 * - `current` is deep reactive state. It is saved (as JSON) whenever it changes.
 * - A saved value is merged over the default when both are plain objects, so a field added in a
 *   later version gets its default. `valid` can reject what was saved.
 * - Storage that throws (private windows, a full quota) is ignored: remembering is a convenience.
 *   Where it isn't (text a person wrote), `onerror` hears each save that failed, to tell them, and closing the tab asks first.
 *   A save that failed is tried again on the next change and as the page leaves.
 * - `error` is what the storage threw on the last save, until one works.
 * - Two tabs: a save puts this tab's changes into what's stored now, key by key (a list by its items), so
 *   it never takes away what another tab saved. `sync` also shows it here.
 * - What's stored and can't be used (`valid` turned it away, another type, not JSON) is left alone until
 *   something changes here. It's then kept as a copy first (`<key>:copy:…`, KeptCopies in `@parasolui/ui/unsaved`).
 * - It saves for as long as the value is held; `dispose()` stops it (and its `sync`) sooner.
 *
 * Options (the third argument, in place of `valid`):
 * - `store: 'changes'` saves only what differs from the default (for an object, the keys that
 *   differ), so a default changed in a later version reaches everyone who never picked that
 *   setting. A value saved whole by an earlier version is read as before and slimmed on the next
 *   save; the slim form still reads right in an earlier version (it merges over its defaults). Left
 *   out, `'all'`: the whole value, defaults included.
 * - `sync: true` takes a change made in another tab (the `storage` event), so a setting changed in
 *   one tab shows in every open one without a reload.
 * - `onerror(error)` runs when a save throws (a full quota). Left out, a failed save is silent.
 */
import { untrack } from 'svelte'
import { KeptCopies } from './copies.svelte'
import { mergeValue } from './merge-values'
import { askBeforeLeaving, onPageLeave } from './page-leave'

export type Persisted<T> = {
	current: T
	/** What the storage threw on the last save, until a save works. Reactive. */
	readonly error?: unknown
	dispose(): void
}

export type PersistedOptions = {
	/** Rejects what was saved (it reads as the default). */
	valid?: (value: unknown) => boolean
	/** `'changes'`: save only what differs from the default. Left out, `'all'`. */
	store?: 'all' | 'changes'
	/** Take changes made in other tabs. Left out, off. */
	sync?: boolean
	/** A save that failed, with what the storage threw. Left out, failures are silent. */
	onerror?: (error: unknown) => void
}

const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const holds = (v: unknown) => !!v && typeof v === 'object'

/** `odd`: some of what's stored couldn't be used, so it's kept aside before it's saved over. */
type Read<T> = { value: T; odd: boolean }

function parse<T>(raw: string | null, initial: T, valid?: (value: unknown) => boolean): Read<T> {
	if (raw === null) return { value: initial, odd: false }
	try {
		const value: unknown = JSON.parse(raw)
		if (valid && !valid(value)) return { value: initial, odd: true }
		// No default to go by: whatever was saved.
		if (initial === null || initial === undefined) return { value: value as T, odd: false }
		if (value === null) return { value: initial, odd: false }
		if (Array.isArray(value) !== Array.isArray(initial) || typeof value !== typeof initial) return { value: initial, odd: true }
		if (!plain(initial)) return { value: value as T, odd: false }
		const out: Record<string, unknown> = { ...initial, ...(value as object) }
		let odd = false
		// A list or an object the app counts on is never null, or the other of the two.
		for (const [k, was] of Object.entries(initial)) {
			const now = out[k]
			if (!holds(was) || (holds(now) && Array.isArray(now) === Array.isArray(was)) || (now !== null && !holds(now))) continue
			out[k] = was
			odd ||= now !== null
		}
		return { value: out as T, odd }
	} catch {
		return { value: initial, odd: true }
	}
}

function read(key: string): string | null {
	try {
		return localStorage.getItem(key)
	} catch {
		return null
	}
}

export function readPersisted<T>(key: string, initial: T, valid?: (value: unknown) => boolean): T {
	return parse(read(key), initial, valid).value
}

/** What `store: 'changes'` saves: null when nothing differs from the default (the key is removed). */
function changes<T>(value: T, initial: T): string | null {
	const json = JSON.stringify(value)
	if (!plain(initial) || !plain(value)) return json === JSON.stringify(initial) ? null : json
	const out: Record<string, unknown> = {}
	for (const [k, v] of Object.entries(value)) if (!Object.hasOwn(initial, k) || JSON.stringify(v) !== JSON.stringify(initial[k])) out[k] = v
	return Object.keys(out).length ? JSON.stringify(out) : null
}

/**
 * Listens for the key in other tabs, holding the persisted value only weakly: the window would
 * otherwise keep every one ever made (one per page opened) for good. Module-level on purpose, so
 * its closure doesn't share persisted()'s scope. Once the value is collected it takes itself off.
 */
function listen(key: string, taker: WeakRef<{ take(over: string | null): void }>): () => void {
	const heard = (e: StorageEvent) => {
		const t = taker.deref()
		if (!t) return off()
		// `key` null: the other tab cleared all of storage.
		if (e.key === key || e.key === null) t.take(e.key === null ? null : e.oldValue)
	}
	const off = () => window.removeEventListener('storage', heard)
	window.addEventListener('storage', heard)
	return off
}

export function persisted<T>(key: string, initial: T, options?: PersistedOptions | ((value: unknown) => boolean)): Persisted<T> {
	const { valid, store = 'all', sync = false, onerror } = typeof options === 'function' ? { valid: options } : (options ?? {})
	// A copy: the default stays as it was, to compare against and to start from again.
	const base = $state.snapshot(initial) as T
	/** What's in storage, as this tab last read or wrote it. */
	let saved = read(key)
	const first = parse(saved, initial, valid)
	let odd = first.odd
	let current = $state<T>(first.value)
	/** This tab's value as it last saved it: what it changed since is what the next save puts in. */
	let known: string | undefined = JSON.stringify(first.value)
	/** Nothing is stored yet: the default is, before anything changes. */
	let blank = saved === null
	/** Another tab's changes are in storage and not in this value (no `sync`). */
	let apart = false

	const value = (text: string | undefined): unknown => (text === undefined ? undefined : JSON.parse(text))
	const merge = (was: unknown, mine: unknown, theirs: unknown): T => {
		const merged = mergeValue(was, mine, theirs) as T
		return valid && !valid(merged) ? (mine as T) : merged
	}
	let failed: (() => void)[] = []
	let error = $state.raw<unknown>(null)
	const settle = () => {
		for (const off of failed.splice(0)) off()
	}
	/** Puts `next` in storage. */
	const put = (next: T): boolean => {
		try {
			// What couldn't be used is somebody's: kept before it goes.
			if (odd && saved !== null && !new KeptCopies(key).keepIfRoom({ of: key, value: saved, why: 'unreadable' })) throw new Error('There’s no room to keep what was saved before.')
			const text = store === 'changes' ? changes(next, base) : (JSON.stringify(next) ?? null)
			if (text === null) localStorage.removeItem(key)
			else localStorage.setItem(key, text)
			saved = text
			odd = false
			error = null
			settle()
			return true
		} catch (e) {
			error = e
			if (!failed.length && typeof window !== 'undefined') {
				failed = [onPageLeave(() => save(JSON.stringify(current)))]
				if (onerror) failed.push(askBeforeLeaving(() => failed.length > 0))
			}
			onerror?.(e)
			return false
		}
	}
	const save = (mine: string | undefined) => {
		const now = read(key)
		let next = value(mine) as T
		if (now !== saved || apart) {
			// Another tab saved since: this one's changes go into that.
			const theirs = parse(now, base, valid)
			saved = now
			odd = theirs.odd
			if (!theirs.odd) {
				next = merge(value(known), next, theirs.value)
				apart = JSON.stringify(next) !== mine
			}
		}
		if (!put(next)) return
		known = mine
		if (!sync || !apart) return
		apart = false
		current = next
		known = JSON.stringify(next)
	}

	// Today's rule, kept: a root per call. Svelte detaches a root from the component it was made in
	// rather than destroying it, so it lives until nothing holds the value (then it's collected with
	// it) or until `dispose`.
	let stop = $effect.root(() => {
		$effect(() => {
			const mine = JSON.stringify(current)
			if (mine !== known || blank) untrack(() => save(mine))
			blank = false
		})
	})
	const taker = {
		take(over: string | null) {
			const now = read(key)
			if (now === saved) return
			const theirs = parse(now, $state.snapshot(base) as T, valid)
			// Not something this version can use: left alone, and this tab's value with it.
			if (theirs.odd) return
			const mine = $state.snapshot(current) as T
			// Written over this tab's last save without having seen it (both saved at once): both are put together again.
			const unseen = over !== null && over !== saved
			const next = unseen ? merge(parse(over, base, valid).value, mine, theirs.value) : merge(value(known), mine, theirs.value)
			saved = now
			current = next
			known = JSON.stringify(theirs.value)
		},
	}
	const off = sync && typeof window !== 'undefined' ? listen(key, new WeakRef(taker)) : () => {}
	return {
		get current() {
			return current
		},
		set current(value: T) {
			current = value
		},
		get error() {
			return error
		},
		dispose() {
			off()
			settle()
			stop()
			stop = () => {}
			// (Naming it here also keeps it for as long as this value is held: the listener holds it weakly.)
			taker.take = () => {}
		},
	}
}
