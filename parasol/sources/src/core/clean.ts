/**
 * The cleaner: what every source result goes through before anything shows it. Sources' data
 * comes from other people, so the core does this, not each plugin, and no plugin can skip it.
 *
 * - One shape: an item is checked against SourceItem. Unknown fields are dropped, text and
 *   counts are capped, and anything that isn't the right type is left out (an item with no key or
 *   title is dropped).
 * - Plain text: HTML tags are stripped, entities read, control characters, zero-width and
 *   text-direction characters removed (they can make text show something other than what it is).
 *   Nothing from a source is ever rendered as HTML.
 * - One link check: pictures load over https only; links open over http or https only (an http
 *   link is asked over https). javascript:, data:, file:, relative paths and links with a user name
 *   or password give none.
 * - Raw data is plain JSON: no `__proto__`, `constructor` or `prototype` keys, nested no deeper
 *   than 8, and dropped when it's bigger than RAW_MAX characters.
 *
 * clean.test.ts runs a hostile set through all of it.
 */
import type { Credit, FileInfo, SearchPage, SourceItem, StylePicture } from './model'

/** The most characters a piece of text keeps. */
export const TEXT_MAX = { key: 500, title: 300, subtitle: 300, credit: 300, license: 120 }
/** The longest address kept. */
export const URL_MAX = 4000
/** The most raw data an item keeps, as JSON characters; bigger data is dropped. */
export const RAW_MAX = 20_000
/** The most results one page keeps. */
export const ITEMS_MAX = 200
const DEPTH_MAX = 8
const STYLES_MAX = 20
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/**
 * Control characters (but tab and newline), zero-width characters, the byte order mark, and
 * every text-direction mark, embedding, override and isolate.
 */

const INVISIBLE = new RegExp('[\\u0000-\\u0008\\u000B-\\u001F\\u007F-\\u009F\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u2064\\u2066-\\u2069\\uFEFF]', 'g')
const HAS_INVISIBLE = new RegExp(INVISIBLE.source)

/** Text with a space for each tag, and for each script or style with what's inside it. One pass: a source may send megabytes of `<`. */
function withoutTags(s: string): string {
	let out = ''
	let from = 0
	const unclosed = new Set<string>()
	for (let at = s.indexOf('<'); at >= 0; at = s.indexOf('<', from)) {
		out += s.slice(from, at)
		const block = /^<(script|style)\b/i.exec(s.slice(at, at + 8))?.[1].toLowerCase()
		let end = -1
		if (block && !unclosed.has(block)) {
			const close = block === 'script' ? /<\/script\s*>/gi : /<\/style\s*>/gi
			close.lastIndex = at
			if (close.test(s)) end = close.lastIndex
			else unclosed.add(block)
		}
		if (end < 0) end = s.indexOf('>', at) + 1
		// No `>` after this one, so none after any later `<`.
		if (!end) return out + s.slice(at)
		out += ' '
		from = end
	}
	return out + s.slice(from)
}

/** Text from a source as plain, visible text on one line: tags dropped, entities read, invisible characters gone, spaces tidied, capped. */
export function plainText(input: unknown, max = TEXT_MAX.title): string {
	if (typeof input !== 'string' && typeof input !== 'number') return ''
	const text = withoutTags(String(input))
		.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
			if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m
			const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
			return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
		})
		.normalize('NFC')
		.replace(INVISIBLE, '')
		.replace(/[<>]/g, (c) => (c === '<' ? '‹' : '›'))
		.replace(/\s+/g, ' ')
		.trim()
	return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

function url(input: unknown): URL | null {
	if (typeof input !== 'string') return null
	const raw = input.trim()
	if (!raw || raw.length > URL_MAX || HAS_INVISIBLE.test(raw)) return null
	try {
		const u = new URL(raw)
		if (u.username || u.password) return null
		return u
	} catch {
		return null
	}
}

/** A link from a source's data, safe to open: http or https (asked over https). Anything else gives none. */
export function linkHref(input: unknown): string | undefined {
	const u = url(input)
	if (!u || (u.protocol !== 'https:' && u.protocol !== 'http:')) return undefined
	u.protocol = 'https:'
	return u.href
}

/** What the app made itself (its samples, its uploads) may also use data: pictures; outside data may not. */
export type CleanOptions = { own?: boolean }

/** A picture address from a source, safe to load: https only (an http one is asked over https); data:image/… too for the app's own. */
export function pictureHref(input: unknown, { own = false }: CleanOptions = {}): string | undefined {
	if (own && typeof input === 'string' && /^data:image\/(png|jpeg|webp|gif|avif|svg\+xml)[;,]/i.test(input.trim())) return input.trim()
	// The app's own files come from the app's own address as they are: a dev server or a local copy
	// is plain http, and asking it over https fails (the paintings that come with the app).
	if (own) {
		const u = url(input)
		const here = typeof location === 'undefined' ? null : location.origin
		if (u && here && u.origin === here) return u.href
	}
	return linkHref(input)
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : undefined)

function credit(input: unknown): Credit | undefined {
	if (!input || typeof input !== 'object') return undefined
	const c = input as Record<string, unknown>
	const text = plainText(c.text, TEXT_MAX.credit)
	if (!text) return undefined
	const out: Credit = { text }
	const u = linkHref(c.url)
	if (u) out.url = u
	const license = plainText(c.license, TEXT_MAX.license)
	if (license) out.license = license
	const lu = linkHref(c.licenseUrl)
	if (lu) out.licenseUrl = lu
	return out
}

function file(input: unknown): FileInfo | undefined {
	if (!input || typeof input !== 'object') return undefined
	const f = input as Record<string, unknown>
	const out: FileInfo = {}
	for (const k of ['width', 'height', 'size'] as const) {
		const n = count(f[k])
		if (n !== undefined) out[k] = n
	}
	if (typeof f.type === 'string' && /^[a-z]+\/[a-z0-9.+-]+$/i.test(f.type) && f.type.length < 100) out.type = f.type.toLowerCase()
	return Object.keys(out).length ? out : undefined
}

function pictures(input: unknown, o: CleanOptions): Record<string, StylePicture> | undefined {
	if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined
	const out: Record<string, StylePicture> = Object.create(null)
	let n = 0
	for (const [id, v] of Object.entries(input as Record<string, unknown>)) {
		if (BAD_KEYS.has(id) || n >= STYLES_MAX || !v || typeof v !== 'object') continue
		const p = v as Record<string, unknown>
		const image = pictureHref(p.image, o)
		const thumb = pictureHref(p.thumb, o) ?? image
		if (!image || !thumb) continue
		out[plainText(id, 60)] = { thumb, image }
		n++
	}
	return n ? { ...out } : undefined
}

/** Raw data as plain JSON with no prototype keys, no deeper than DEPTH_MAX, or nothing when it's too big. */
export function cleanRaw(input: unknown): unknown {
	if (input === undefined) return undefined
	const walk = (v: unknown, depth: number): unknown => {
		if (v === null || typeof v === 'boolean' || typeof v === 'string') return typeof v === 'string' ? v.replace(INVISIBLE, '') : v
		if (typeof v === 'number') return Number.isFinite(v) ? v : null
		if (depth >= DEPTH_MAX || typeof v !== 'object') return undefined
		if (Array.isArray(v)) return v.map((x) => walk(x, depth + 1)).filter((x) => x !== undefined)
		const out: Record<string, unknown> = {}
		for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
			if (BAD_KEYS.has(k)) continue
			const w = walk(x, depth + 1)
			if (w !== undefined) Object.defineProperty(out, k, { value: w, enumerable: true, writable: true, configurable: true })
		}
		return out
	}
	let cleaned: unknown
	try {
		cleaned = walk(input, 0)
		if (JSON.stringify(cleaned).length > RAW_MAX) return undefined
	} catch {
		return undefined
	}
	return cleaned
}

/** One result as SourceItem, cleaned; null when it has no key or title worth keeping. */
export function cleanItem(input: unknown, o: CleanOptions = {}): SourceItem | null {
	if (!input || typeof input !== 'object' || Array.isArray(input)) return null
	const x = input as Record<string, unknown>
	const key = typeof x.key === 'string' || typeof x.key === 'number' ? String(x.key).replace(INVISIBLE, '').trim().slice(0, TEXT_MAX.key) : ''
	const title = plainText(x.title, TEXT_MAX.title)
	if (!key || !title) return null
	const item: SourceItem = { key, title }
	const subtitle = plainText(x.subtitle, TEXT_MAX.subtitle)
	if (subtitle) item.subtitle = subtitle
	const image = pictureHref(x.image, o)
	const thumb = pictureHref(x.thumb, o) ?? image
	if (image) item.image = image
	if (thumb) item.thumb = thumb
	const backup = pictureHref(x.backup, o)
	if (backup) item.backup = backup
	const pics = pictures(x.pictures, o)
	if (pics) item.pictures = pics
	for (const k of ['style', 'collection'] as const) {
		const v = plainText(x[k], 120)
		if (v) item[k] = v
	}
	const page = linkHref(x.page)
	if (page) item.page = page
	const c = credit(x.credit)
	if (c) item.credit = c
	const f = file(x.file)
	if (f) item.file = f
	const raw = cleanRaw(x.raw)
	if (raw !== undefined) item.raw = raw
	return item
}

/** A page of results, every item cleaned (the ones that don't pass dropped), capped at ITEMS_MAX. */
export function cleanPage(input: unknown, o: CleanOptions = {}): SearchPage {
	const p = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
	const items = (Array.isArray(p.items) ? p.items : []).slice(0, ITEMS_MAX).flatMap((x): SourceItem[] => { const c = cleanItem(x, o); return c ? [c] : [] })
	const total = count(p.total)
	return { items, more: p.more === true, ...(total !== undefined ? { total } : {}) }
}

/** An address with any key-like query parameters blanked, for error messages and logs. */
export function scrubbed(address: string, names: string[] = []): string {
	try {
		const u = new URL(address)
		for (const k of [...u.searchParams.keys()]) if (names.includes(k) || /key|token|secret|auth|sig|password/i.test(k)) u.searchParams.set(k, '…')
		return u.href
	} catch {
		return '(an address)'
	}
}
