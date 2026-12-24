/**
 * Work that couldn't be used, kept in this browser until the person has dealt with it: a page
 * changed in two places at once, words a closed tab left for a row deleted since, saved data the app
 * can't read. Nothing the kit saves is dropped without one of these.
 *
 * Each is an entry of its own in localStorage, `<key>:copy:<n>`. `SaveNotice` lists them, with Copy and Discard.
 * One the browser has no room for is held in the tab, which asks before it closes, until there's room.
 */
import { askBeforeLeaving, onPageLeave } from './page-leave'

/**
 * Why it wasn't used: `changed` (the same thing was changed elsewhere), `gone` (what it belongs to was
 * deleted), `unreadable` (saved data the app couldn't read), `older` (left by an earlier visit, and since typed over),
 * `refused` (the place it's saved to said no).
 */
export type CopyReason = 'changed' | 'gone' | 'unreadable' | 'older' | 'refused'
export type KeptCopy = {
	/** Its own name, for `discard`. */
	name: string
	/** The thing it's of, as its queue or source knows it (a row's id). */
	of: string
	/** What it is, in words, when what kept it knew ("Meeting notes"). */
	label?: string
	why: CopyReason
	/** When it was kept (ms). */
	at: number
	value: unknown
	/** The browser had no room for it: it's only in this tab, until there is. */
	unkept?: true
}

/** What a copy is made of. */
type Copied = Omit<KeptCopy, 'name' | 'at' | 'unkept'>

/** How often (ms) a copy there was no room for is tried again. */
const TRY_AGAIN = 5000

export class KeptCopies {
	#prefix: string | null
	#list = $state.raw<KeptCopy[]>([])
	/** The names of those only held here, and who hears once one is stored or discarded. */
	#waiting = new Map<string, (() => void)[]>()
	/** Stops trying them again, and asking before the tab closes. */
	#rest: (() => void) | null = null

	/** `key`: the app's prefix in localStorage. Null keeps them for this visit only. */
	constructor(key: string | null) {
		this.#prefix = key === null ? null : `${key}:copy:`
		this.read()
	}
	/** What's kept, oldest first. Reactive. */
	get list(): readonly KeptCopy[] {
		return this.#list
	}
	/** Some are only in this tab: the browser had no room for them. Closing the tab asks first meanwhile. Reactive. */
	get unkept(): boolean {
		return this.#list.some((c) => c.unkept)
	}
	/** Reads them again (another tab may have kept or discarded some). */
	read() {
		if (this.#prefix === null) return
		const found: KeptCopy[] = this.#list.filter((c) => c.unkept)
		try {
			for (let i = 0; i < localStorage.length; i++) {
				const name = localStorage.key(i)!
				if (!name.startsWith(this.#prefix)) continue
				const raw = localStorage.getItem(name) ?? ''
				try {
					found.push({ ...(JSON.parse(raw) as KeptCopy), name })
				} catch {
					found.push({ name, of: '', why: 'unreadable', at: 0, value: raw })
				}
			}
		} catch {
			// Blocked storage holds none.
		}
		this.#list = found.sort((a, b) => a.at - b.at)
	}
	/**
	 * Keeps one. False when the browser has no room for it: it's held in this tab then, closing the tab asks first, and it's
	 * stored once there's room. What it's a copy of must stay where it is until `settled` is called: it's stored by then, or discarded.
	 */
	keep(copy: Copied, settled?: () => void): boolean {
		const one = this.#same(copy) ?? this.#named(copy)
		if (this.#stored(one)) return true
		const heard = this.#waiting.get(one.name)
		if (heard) heard.push(...(settled ? [settled] : []))
		else {
			this.#waiting.set(one.name, settled ? [settled] : [])
			this.#list = [...this.#list, { ...one, unkept: true }]
			this.#watch()
		}
		return false
	}
	/** Keeps one only if the browser has room for it. False, and nothing is held, when it hasn't: for work that's safe where it is. */
	keepIfRoom(copy: Copied): boolean {
		return this.#stored(this.#same(copy) ?? this.#named(copy))
	}
	/** Forgets one, or all of them: the person has it, or doesn't want it. */
	discard(name?: string) {
		const gone = this.#list.filter((c) => name === undefined || c.name === name)
		for (const c of gone) {
			try {
				if (this.#prefix !== null) localStorage.removeItem(c.name)
			} catch {
				// Blocked: nothing there.
			}
		}
		this.#list = this.#list.filter((c) => !gone.includes(c))
		for (const c of gone) this.#settle(c.name)
		// There may be room for another now.
		this.#again()
	}

	#same(copy: Copied): KeptCopy | undefined {
		const value = JSON.stringify(copy.value)
		return this.#list.find((c) => c.of === copy.of && JSON.stringify(c.value) === value)
	}
	#named = (copy: Copied): KeptCopy => ({ ...copy, at: Date.now(), name: (this.#prefix ?? '') + Math.random().toString(36).slice(2) })
	/** Puts one in storage, unless it's there. */
	#stored(one: KeptCopy): boolean {
		const { name, of, label, why, at, value } = one
		const held = this.#list.find((c) => c.name === name)
		if (held && !held.unkept) return true
		try {
			if (this.#prefix !== null) localStorage.setItem(name, JSON.stringify({ of, label, why, at, value }))
		} catch {
			return false
		}
		const kept: KeptCopy = { name, of, ...(label === undefined ? {} : { label }), why, at, value }
		this.#list = held ? this.#list.map((c) => (c === held ? kept : c)) : [...this.#list, kept]
		this.#settle(name)
		return true
	}
	#settle(name: string) {
		const heard = this.#waiting.get(name)
		if (!heard) return
		this.#waiting.delete(name)
		if (!this.#waiting.size) {
			this.#rest?.()
			this.#rest = null
		}
		for (const settled of heard) settled()
	}
	#again() {
		for (const c of this.#list) if (c.unkept) this.#stored(c)
	}
	/** While one is only here: tries again now and then and as the page leaves, and asks before the tab closes. */
	#watch() {
		if (this.#rest || typeof window === 'undefined') return
		const timer = setInterval(() => this.#again(), TRY_AGAIN)
		const stops = [onPageLeave(() => this.#again()), askBeforeLeaving(() => this.unkept)]
		this.#rest = () => {
			clearInterval(timer)
			for (const stop of stops) stop()
		}
	}
}
