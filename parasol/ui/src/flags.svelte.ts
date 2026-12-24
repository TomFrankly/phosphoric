/**
 * Feature flags: an app names each one once, then reads it anywhere.
 *
 *   export const HOLD_ROWS = defineFlag({ id: 'hold-rows', title: 'Keep edited rows in place', description: '…', default: false })
 *   if (flag('hold-rows')) …          // reactive: a component re-renders when it's switched
 *
 * Where a flag's value comes from, first that has one:
 * 1. **The address**: `?flags=a,-b` turns `a` on and `b` off for this page load (not remembered).
 * 2. **This browser**: `setFlag(id, on)` (the Flags dev tool), kept in localStorage and taken by
 *    every open window of the app.
 * 3. **Its default.**
 *
 * In a production build a flag is its default, whatever the address or the browser say, unless
 * it is marked `ship: true` (a flag meant to be switched by people using the build). The check is
 * `import.meta.env.DEV`, so the override code for unshipped flags is inert there.
 *
 * Unknown ids read as false. Defining an id twice keeps the first definition.
 */

export type FlagDef = {
	/** Lowercase words with dashes: `hold-rows`. Also the address's name for it. */
	id: string
	/** What it turns on, in a few words. */
	title: string
	/** What changes when it's on. */
	description: string
	default: boolean
	/** Who to ask about it. */
	owner?: string
	/** Overrides work in production builds too. */
	ship?: boolean
}

/** Where a flag's current value comes from. */
export type FlagSource = 'address' | 'browser' | 'default'

const ID = /^[a-z0-9][a-z0-9.-]{0,63}$/
const DEV = !!(import.meta as { env?: { DEV?: boolean } }).env?.DEV
let storageKey = 'parasol:flags'
let dev = DEV

const defs = $state<Record<string, FlagDef>>({})
let saved = $state<Record<string, boolean>>(readSaved())
let fromAddress = $state<Record<string, boolean>>(parseFlagParam(addressParam()))
let listening = false

function addressParam(): string | null {
	try {
		return typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('flags')
	} catch {
		return null
	}
}

function readSaved(): Record<string, boolean> {
	try {
		const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(storageKey)
		const v = raw ? JSON.parse(raw) : {}
		const out: Record<string, boolean> = {}
		if (v && typeof v === 'object') for (const [k, on] of Object.entries(v)) if (typeof on === 'boolean' && ID.test(k)) out[k] = on
		return out
	} catch {
		return {}
	}
}

function writeSaved() {
	try {
		if (!Object.keys(saved).length) localStorage.removeItem(storageKey)
		else localStorage.setItem(storageKey, JSON.stringify(saved))
	} catch {
		// Remembering is a convenience.
	}
}

function listen() {
	if (listening || typeof addEventListener !== 'function') return
	listening = true
	addEventListener('storage', (e) => {
		if (e.key === storageKey) saved = readSaved()
	})
}

/** `a,-b,+c` → `{ a: true, b: false, c: true }`. Anything that isn't a flag id is skipped. */
export function parseFlagParam(s: string | null | undefined): Record<string, boolean> {
	const out: Record<string, boolean> = {}
	for (const part of (s ?? '').split(',')) {
		const t = part.trim()
		const off = t.startsWith('-') || t.startsWith('!')
		const id = t.replace(/^[-+!]/, '')
		if (ID.test(id)) out[id] = !off
	}
	return out
}

/** `{ a: true, b: false }` → `a,-b`. */
export function flagParam(values: Record<string, boolean>): string {
	return Object.entries(values)
		.map(([id, on]) => (on ? id : `-${id}`))
		.join(',')
}

/**
 * Where the flags are remembered (localStorage, `parasol:flags` unless set) and, in tests, the address
 * to read and whether it's a dev build. Call it before the first `flag()` read if at all.
 */
export function configureFlags(o: { storageKey?: string; search?: string; dev?: boolean } = {}) {
	if (o.storageKey) storageKey = o.storageKey
	saved = readSaved()
	if (o.search !== undefined) fromAddress = parseFlagParam(new URLSearchParams(o.search).get('flags'))
	if (o.dev !== undefined) dev = o.dev
	listen()
}

/** Names a flag. Returns its definition. */
export function defineFlag(def: FlagDef): FlagDef {
	if (!ID.test(def.id)) throw new Error(`Flag id “${def.id}”: lowercase letters, digits, dots and dashes`)
	if (!defs[def.id]) defs[def.id] = { ...def }
	listen()
	return defs[def.id]
}

/** Whether flag `id` is on. Reactive. */
export function flag(id: string): boolean {
	const d = defs[id]
	if (!d) return false
	if (!dev && !d.ship) return d.default
	return fromAddress[id] ?? saved[id] ?? d.default
}

/** Where flag `id`'s value comes from now. */
export function flagSource(id: string): FlagSource {
	const d = defs[id]
	if (!d || (!dev && !d.ship)) return 'default'
	return id in fromAddress ? 'address' : id in saved ? 'browser' : 'default'
}

/** Every flag defined, in the order defined. */
export function flagList(): FlagDef[] {
	return Object.values(defs)
}

/** Sets a flag for this browser (remembered); `null` takes this browser's setting away. An address setting for it is dropped too, so the change shows. */
export function setFlag(id: string, on: boolean | null) {
	if (id in fromAddress) {
		const { [id]: _, ...rest } = fromAddress
		fromAddress = rest
	}
	if (on === null) {
		const { [id]: _, ...rest } = saved
		saved = rest
	} else saved = { ...saved, [id]: on }
	writeSaved()
}

/** Takes every override away (this browser's and the address's). */
export function resetFlags() {
	saved = {}
	fromAddress = {}
	writeSaved()
}

/** The flags that differ from their default now, as `?flags=` wants them. */
export function flagOverrides(): Record<string, boolean> {
	const out: Record<string, boolean> = {}
	for (const d of flagList()) {
		const v = flag(d.id)
		if (v !== d.default) out[d.id] = v
	}
	return out
}

/** `href` with `?flags=` set to the current overrides (removed when there are none). */
export function flagsLink(href: string): string {
	const url = new URL(href)
	const p = flagParam(flagOverrides())
	if (p) url.searchParams.set('flags', p)
	else url.searchParams.delete('flags')
	return url.href
}
