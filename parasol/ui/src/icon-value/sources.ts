/**
 * Where icons come from: the IconPicker's rail. A source is a plain object (`IconSource`), so an
 * app adds its own (its brand's icons, Notion's, a team's emoji) the way it adds picture sources.
 * The app sets them once at its root; without that the picker offers Recent, Lucide, Tabler,
 * Iconify and Emoji:
 *
 *   import { setIconSources, recentIcons, iconifySet, iconifySearch, emoji } from '@parasolui/ui/icon-value'
 *   setIconSources([
 *     recentIcons,
 *     iconifySet({ prefix: 'lucide', name: 'Lucide', icon: 'lucide:feather', load: () => import('@iconify-json/lucide/icons.json') }),
 *     iconifySet({ prefix: 'tabler', name: 'Tabler', icon: 'tabler:brand-tabler' }),
 *     iconifySearch(),
 *     emoji(),
 *   ])
 *
 * Nothing large is in the kit's bundle. A set's names load when the picker first shows that source:
 * from the app's own copy (`load`, a dynamic import, so the bundler splits it into its own chunk),
 * else from Iconify's API (api.iconify.design, or the app's own `api`). The emoji list is the kit's
 * own, in a chunk that loads the same way.
 * Icons from the API are drawn by ParasolIcon, which fetches the ones on screen in batches.
 */
import { addCollection } from '@iconify/svelte'
import { readPersisted } from '../persisted.svelte'
import { iconKey, iconOf, nameLabel, type IconValue } from './value'
import { searchNames, wordsOf } from '../source-browser/find'
import { localPages, once, sourceList, type BrowseGroup, type BrowseSource } from '../source-browser/model'
import type { ItemCredit } from '../source-browser/actions'

/** One icon in the grid: its value and its name (tooltip, read out, searched). */
export type IconItem = { value: IconValue; label: string }

/** A heading's worth of icons ("Smileys & Emotion"); one group without a label for a flat list. */
export type IconGroup = BrowseGroup<IconItem>

/**
 * A source of icons: a SourceBrowser source (@parasolui/ui/source-browser) whose results are icons. Its
 * `search` answers a page at a time; a list on the device pages with `localPages`.
 */
export type IconSource = BrowseSource<IconItem> & {
	/** Its icons take a colour (one-colour sets: Lucide, Tabler). The picker then offers Colour. */
	color?: boolean
	/** Its pictures are pixel art (game sprites): drawn scaled without smoothing (`isPixelArt`). */
	pixelArt?: boolean
}

/** Iconify's public API. An app with its own Iconify server passes its address to the sources. */
export const ICONIFY_API = 'https://api.iconify.design'

async function getJSON<T>(url: string, signal?: AbortSignal): Promise<T> {
	let res: Response
	try {
		res = await fetch(url, { signal })
	} catch (e) {
		if (signal?.aborted) throw e
		throw new Error('Couldn’t reach the icon library. Check your connection.')
	}
	if (!res.ok) throw new Error(`The icon library answered ${res.status}.`)
	return (await res.json()) as T
}

// ── Recent ───────────────────────────────────────────────────────────────────────────────────

const RECENT_KEY = 'parasol:recent-icons'
const RECENT_MAX = 24
let recent: IconValue[] | null = null
const recentWatchers = new Set<() => void>()

/** The icons picked lately, newest first, kept on this device. */
export function recentIconList(): IconValue[] {
	recent ??= readPersisted<unknown[]>(RECENT_KEY, [], Array.isArray).flatMap((v): IconValue[] => {
		const icon = iconOf(v)
		return icon ? [icon] : []
	})
	return recent
}

/**
 * Puts `icon` first in Recent (once: the same icon in another colour replaces it). A picture
 * whose address lasts only as long as the page (an upload's blob:) isn't kept.
 */
export function noteRecentIcon(icon: IconValue): void {
	if (icon.type === 'picture' && icon.src.startsWith('blob:')) return
	const key = iconKey(icon)
	recent = [icon, ...recentIconList().filter((v) => iconKey(v) !== key)].slice(0, RECENT_MAX)
	try {
		localStorage.setItem(RECENT_KEY, JSON.stringify(recent))
	} catch {
		// Remembering is a convenience.
	}
	for (const fn of recentWatchers) fn()
}

/** Takes one icon out of Recent. */
export function removeRecentIcon(icon: IconValue): void {
	const key = iconKey(icon)
	recent = recentIconList().filter((v) => iconKey(v) !== key)
	try {
		localStorage.setItem(RECENT_KEY, JSON.stringify(recent))
	} catch {
		// Remembering is a convenience.
	}
	for (const fn of recentWatchers) fn()
}

/** Clears Recent. */
export function clearRecentIcons(): void {
	recent = []
	try {
		localStorage.removeItem(RECENT_KEY)
	} catch {
		// Nothing to clear.
	}
	for (const fn of recentWatchers) fn()
}

/** Calls `fn` whenever Recent changes; returns the unsubscribe. */
export function onRecentIcons(fn: () => void): () => void {
	recentWatchers.add(fn)
	return () => recentWatchers.delete(fn)
}

const recentLabel = (v: IconValue) => (v.type === 'icon' ? nameLabel(v.name.slice(v.name.indexOf(':') + 1)) : v.type === 'emoji' ? (v.label ?? v.emoji) : v.title || 'Image')

/** Recent: the icons picked lately, from every source. The rail leaves it out while it's empty. */
export const recentIcons: IconSource = {
	id: 'recent',
	name: 'Recent',
	icon: 'lucide:clock',
	local: true,
	owns: () => true,
	idle: 'Icons you pick show here',
	// Its icons came from other sources: those say where each one lives and who made it.
	link: (it) => ownerOf(it)?.link?.(it),
	linkName: (it) => {
		const o = ownerOf(it)
		return o && (typeof o.linkName === 'function' ? o.linkName(it) : (o.linkName ?? o.name))
	},
	credit: (it, signal) => ownerOf(it)?.credit?.(it, signal),
	actions: [
		{
			id: 'recent.remove',
			label: 'Remove from Recent',
			icon: 'lucide:x',
			section: 'remove',
			run: (it, c) => {
				removeRecentIcon(it.value)
				c.refresh()
				c.say('Removed from Recent')
			},
		},
	],
	search: localPages((query) => {
		const items = recentIconList().map((value) => ({ value, label: recentLabel(value), name: recentLabel(value) }))
		const found = searchNames(items, query)
		return found.length ? [{ id: 'recent', items: found.map(({ value, label }) => ({ value, label })) }] : []
	}),
}

// ── Iconify sets (Lucide, Tabler, any other) ─────────────────────────────────────────────────

/** An Iconify icon set as @iconify-json ships it (icons.json). Only what the source reads. */
export type IconifySet = {
	prefix: string
	icons: Record<string, { body: string; hidden?: boolean }>
	aliases?: Record<string, { parent: string; hidden?: boolean }>
	categories?: Record<string, string[]>
	width?: number
	height?: number
}

/** Who made an Iconify set and its licence (an @iconify-json set's info.json, or Iconify's API). */
export type IconifyInfo = { name?: string; author?: { name?: string; url?: string }; license?: { title?: string; spdx?: string; url?: string } }

const setInfo = new Map<string, Promise<IconifyInfo | null> | IconifyInfo | null>()

/** A set's info, once: from what a search already sent, else Iconify's API (/collections). */
function iconifyInfo(prefix: string, api = ICONIFY_API, signal?: AbortSignal): Promise<IconifyInfo | null> | IconifyInfo | null {
	if (!setInfo.has(prefix))
		setInfo.set(
			prefix,
			getJSON<Record<string, IconifyInfo>>(`${api}/collections?prefixes=${encodeURIComponent(prefix)}`, signal).then(
				(r): IconifyInfo | null => r[prefix] ?? null,
				(): null => {
					setInfo.delete(prefix)
					return null
				},
			),
		)
	return setInfo.get(prefix)!
}

/** A set's info as a credit. */
const creditOfSet = (info: IconifyInfo | null | undefined): ItemCredit | undefined =>
	info ? { author: info.author?.name, authorUrl: info.author?.url, license: info.license?.title ?? info.license?.spdx, licenseUrl: info.license?.url, source: info.name } : undefined

/** An icon's page on Iconify's site. */
export const iconifyPage = (name: string) => {
	const at = name.indexOf(':')
	return `https://icon-sets.iconify.design/${encodeURIComponent(name.slice(0, at))}/${encodeURIComponent(name.slice(at + 1))}/`
}

const shownSources = new Set<IconSource[]>()

/**
 * The sources an open IconPicker shows (its own `sources`, which may not be the app's), so Recent
 * can say where its icons came from. Returns the call that forgets them, for when it closes.
 */
export function noteShownIconSources(sources: IconSource[]): () => void {
	shownSources.add(sources)
	return () => shownSources.delete(sources)
}

/** The source a Recent icon came from: the app's first that has it. */
function ownerOf(it: IconItem): IconSource | undefined {
	const key = iconKey(it.value)
	const own = [...[...shownSources].flat(), ...iconSources()].find((s) => s.id !== 'recent' && s.owns?.(key))
	if (own) return own
	// A set the app doesn't list (found through Iconify's search): Iconify itself.
	return it.value.type === 'icon' ? iconifySearch() : undefined
}

/**
 * Which of `sources` an icon comes from, by id: the first that owns it (Recent aside), else Iconify
 * for a set's icon none of them lists. Null when none has it (an uploaded or linked picture). The
 * IconPicker opens there, on the icon being changed, as Notion opens on its icon's tab.
 */
export function iconSourceFor(icon: IconValue | null | undefined, sources: readonly IconSource[]): string | null {
	if (!icon) return null
	const key = iconKey(icon)
	const own = sources.find((s) => s.id !== recentIcons.id && s.owns?.(key))
	if (own) return own.id
	return icon.type === 'icon' ? (sources.find((s) => s.id === 'iconify')?.id ?? null) : null
}

/**
 * Whether a picture icon is pixel art, so it's drawn without smoothing: its source (the app's, or an
 * open picker's) says `pixelArt`. Anything else, a photo or artwork, is smoothed as usual.
 */
export function isPixelArt(icon: IconValue | null | undefined): boolean {
	if (icon?.type !== 'picture') return false
	const key = iconKey(icon)
	return [...[...shownSources].flat(), ...iconSources()].some((s) => s.pixelArt && s.owns?.(key))
}

/** What Iconify's API sends for /collection. */
type ApiCollection = {
	prefix: string
	uncategorized?: string[]
	categories?: Record<string, string[]>
	hidden?: string[]
	aliases?: Record<string, string>
	chars?: Record<string, string>
}

type SetName = { name: string; words: string[]; tags: string[]; category?: string }

/**
 * One Iconify icon set searched on this device: Lucide, Tabler, Material Symbols… Its names come
 * from the app's copy (`load`: `() => import('@iconify-json/tabler/icons.json')`, which also
 * registers every icon so they draw offline) or, without one, from Iconify's API. An icon's
 * aliases are words it's found by ("home" finds Lucide's house).
 */
export function iconifySet(o: {
	prefix: string
	name: string
	/** The rail's icon. */
	icon: string
	/** The app's copy of the set, loaded when the picker first shows it. */
	load?: () => Promise<IconifySet | { default: IconifySet }>
	/** One-colour icons take a colour. Default true. */
	color?: boolean
	api?: string
	id?: string
	/** The set's info.json (its author and licence), from the app's copy: `() => import('@iconify-json/lucide/info.json')`. Else Iconify's API. */
	info?: () => Promise<IconifyInfo | { default: IconifyInfo }>
	/** An icon's page on the set's own site (lucide.dev). Else Iconify's. */
	link?: (name: string) => string
	/** That site's name, for "Open on …". Default the set's name with `link`, else Iconify. */
	linkName?: string
}): IconSource {
	let names: SetName[] = []
	const groupsOf = (list: SetName[], byCategory: boolean): IconGroup[] => {
		const item = (n: SetName): IconItem => ({ value: { type: 'icon', name: `${o.prefix}:${n.name}` }, label: nameLabel(n.name) })
		if (!byCategory || !list.some((n) => n.category)) return list.length ? [{ id: o.prefix, items: list.map(item) }] : []
		const groups = new Map<string, IconItem[]>()
		for (const n of list) {
			const label = n.category ?? 'Other'
			if (!groups.has(label)) groups.set(label, [])
			groups.get(label)!.push(item(n))
		}
		return [...groups].map(([label, items]) => ({ id: `${o.prefix}-${label}`, label, items }))
	}
	const take = (all: string[], hidden: Set<string>, aliases: [string, string][], categories: Record<string, string[]> = {}) => {
		const words = new Map<string, string[]>()
		for (const [alias, parent] of aliases) words.set(parent, [...(words.get(parent) ?? []), ...wordsOf(alias)])
		const categoryOf = new Map<string, string>()
		for (const [label, list] of Object.entries(categories)) for (const n of list) if (!categoryOf.has(n)) categoryOf.set(n, label)
		const seen = new Set<string>()
		names = []
		for (const n of all) {
			if (hidden.has(n) || seen.has(n) || !/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(n)) continue
			seen.add(n)
			const category = categoryOf.get(n)
			names.push({ name: n, words: words.get(n) ?? [], tags: category ? wordsOf(category) : [], category })
		}
		// Grouped lists read in their groups' order.
		if (categoryOf.size) {
			const order = Object.keys(categories)
			names.sort((a, b) => order.indexOf(a.category ?? '') - order.indexOf(b.category ?? ''))
		}
	}
	return {
		id: o.id ?? o.prefix,
		name: o.name,
		icon: o.icon,
		color: o.color ?? true,
		local: true,
		owns: (key) => key.startsWith(`icon:${o.prefix}:`),
		link: (it) => (it.value.type === 'icon' ? (o.link ? o.link(it.value.name.slice(o.prefix.length + 1)) : iconifyPage(it.value.name)) : undefined),
		linkName: o.linkName ?? (o.link ? o.name : 'Iconify'),
		credit: async (_it, signal) => {
			if (o.info && !setInfo.has(o.prefix))
				setInfo.set(
					o.prefix,
					o.info().then(
						(m): IconifyInfo | null => ('default' in m ? m.default : m) as IconifyInfo,
						(): null => null,
					),
				)
			return creditOfSet(await iconifyInfo(o.prefix, o.api, signal))
		},
		load: once(async (signal) => {
			if (o.load) {
				const mod = await o.load()
				const set = 'default' in mod ? mod.default : mod
				addCollection(set as Parameters<typeof addCollection>[0])
				const hidden = new Set(Object.entries(set.icons).flatMap(([n, d]) => (d.hidden ? [n] : [])))
				const aliases = Object.entries(set.aliases ?? {}).map(([a, d]): [string, string] => [a, d.parent])
				take(Object.keys(set.icons), hidden, aliases, set.categories)
				return
			}
			const c = await getJSON<ApiCollection>(`${o.api ?? ICONIFY_API}/collection?prefix=${encodeURIComponent(o.prefix)}`, signal)
			const all = [...Object.values(c.categories ?? {}).flat(), ...(c.uncategorized ?? [])]
			take(all, new Set(c.hidden ?? []), Object.entries(c.aliases ?? {}), c.categories)
		}),
		search: localPages((query) => groupsOf(searchNames(names, query), !query)),
	}
}

/** Lucide (lucide.dev), from the app's copy when it passes `load`, else Iconify's API. */
export const lucideIcons = (load?: () => Promise<IconifySet | { default: IconifySet }>, info?: () => Promise<IconifyInfo | { default: IconifyInfo }>) =>
	iconifySet({ prefix: 'lucide', name: 'Lucide', icon: 'lucide:feather', load, info, link: (n) => `https://lucide.dev/icons/${n}` })

/** Tabler (tabler.io/icons), from the app's copy when it passes `load`, else Iconify's API. */
export const tablerIcons = (load?: () => Promise<IconifySet | { default: IconifySet }>, info?: () => Promise<IconifyInfo | { default: IconifyInfo }>) =>
	iconifySet({ prefix: 'tabler', name: 'Tabler', icon: 'tabler:brand-tabler', load, info, link: (n) => `https://tabler.io/icons/icon/${n}` })

// ── Every Iconify set, searched at Iconify ───────────────────────────────────────────────────

/**
 * Every icon set Iconify has (over 200,000 icons), searched at its API: nothing loads until you
 * type. Results name their set ("Home, Material Symbols").
 */
export function iconifySearch(o: { api?: string; page?: number; name?: string } = {}): IconSource {
	const size = o.page ?? 96
	return {
		id: 'iconify',
		name: o.name ?? 'Iconify',
		icon: 'lucide:globe',
		hint: 'Search every icon set',
		color: true,
		idle: 'Type to search over 200,000 icons from Iconify',
		link: (it) => (it.value.type === 'icon' ? iconifyPage(it.value.name) : undefined),
		credit: async (it, signal) => (it.value.type === 'icon' ? creditOfSet(await iconifyInfo(it.value.name.slice(0, it.value.name.indexOf(':')), o.api, signal)) : undefined),
		// Iconify's search has no offset: page n asks for n + 1 pages and keeps the last. It gives at most 999.
		async search(query, page, signal) {
			const q = query.trim()
			if (!q) return { groups: [] }
			const limit = Math.min(999, (page + 1) * size)
			const r = await getJSON<{ icons?: string[]; total?: number; collections?: Record<string, IconifyInfo> }>(`${o.api ?? ICONIFY_API}/search?query=${encodeURIComponent(q)}&limit=${limit}`, signal)
			const all = r.icons ?? []
			// The answer names each set's author and licence: kept for Copy attribution.
			for (const [prefix, info] of Object.entries(r.collections ?? {})) if (!setInfo.has(prefix)) setInfo.set(prefix, info)
			const items = all.slice(page * size).flatMap((n): IconItem[] => {
				const value = iconOf(n)
				if (value?.type !== 'icon') return []
				const prefix = n.slice(0, n.indexOf(':'))
				const set = r.collections?.[prefix]?.name
				return [{ value, label: `${nameLabel(n.slice(prefix.length + 1))}${set ? `, ${set}` : ''}` }]
			})
			return { groups: items.length ? [{ id: 'iconify', items }] : [], more: all.length >= limit && limit < 999, total: r.total }
		},
	}
}

// ── Emoji ────────────────────────────────────────────────────────────────────────────────────

/** Unicode's order for the emoji groups, for a list that comes without it. */
const EMOJI_GROUPS = ['Smileys & Emotion', 'People & Body', 'Animals & Nature', 'Food & Drink', 'Travel & Places', 'Activities', 'Objects', 'Symbols', 'Flags']

/** "1f1fa-1f1f8" → "🇺🇸"; a lone character that also has a text look gets the emoji look (U+FE0F). */
export function emojiFromCodes(codes: string): string | null {
	const points = codes.split('-').map((h) => parseInt(h, 16))
	if (!points.length || points.some((p) => !Number.isFinite(p) || p < 0 || p > 0x10ffff)) return null
	const text = String.fromCodePoint(...points)
	return points.length === 1 && points[0] < 0x1f000 ? `${text}️` : text
}

/** One emoji of an app's own list (`emoji`'s `load`). */
export type EmojiEntry = {
	/** The character: "🚀". */
	emoji: string
	/** What it's called, in lower case as Unicode has it: "rocket". Shown with a capital. */
	name: string
	/** The heading it's under: "Travel & Places". Groups show in the order they first come. */
	group: string
	/** Other words that find it: ["launch", "space"]. */
	words?: string[]
}

/** The kit's own list (packages/ui/scripts/emoji.mjs), in a chunk of its own. */
const kitEmojiList = async (): Promise<EmojiEntry[]> => {
	const { default: list } = await import('../../assets/emoji/emoji.json')
	return list.groups.flatMap((g) =>
		g.emoji.map((line): EmojiEntry => {
			const [emoji, name, words] = line.split('|')
			return { emoji, name, group: g.label, words: words ? words.split(' ') : [] }
		}),
	)
}

/** A list from an Iconify server: names and groups, no other words, no skin tones. */
async function iconifyEmojiList(api: string, set: string, signal?: AbortSignal): Promise<EmojiEntry[]> {
	const c = await getJSON<ApiCollection>(`${api}/collection?prefix=${encodeURIComponent(set)}&chars=1`, signal)
	const byName = new Map<string, string>()
	for (const [codes, name] of Object.entries(c.chars ?? {})) if (!byName.has(name)) byName.set(name, codes)
	const groups = c.categories ?? {}
	const order = [...EMOJI_GROUPS.filter((g) => g in groups), ...Object.keys(groups).filter((g) => !EMOJI_GROUPS.includes(g))]
	const seen = new Set<string>()
	return order.flatMap((group) =>
		groups[group].flatMap((name): EmojiEntry[] => {
			const codes = byName.get(name)
			if (!codes || seen.has(name) || /skin-tone/.test(name)) return []
			const e = emojiFromCodes(codes)
			if (!e) return []
			seen.add(name)
			return [{ emoji: e, name: name.replace(/-/g, ' '), group }]
		}),
	)
}

/**
 * Emoji, drawn by the device's own emoji font and kept as text (a page's 🚀). The list, with
 * Unicode's names, groups and search words, is the kit's own, loaded when the picker (or an
 * editor's `:` list) first needs it, so it works with no network. Skin tones are left out.
 *
 * - `load`: the app's own list instead, `() => import('./our-emoji')`: fewer emoji, or names in
 *   another language.
 * - `api`, `set`: with either, the list comes from an Iconify server (`api`, or Iconify's own) as it
 *   names the emoji of one of its sets (`set`, Noto unless given). That needs the network.
 */
export function emoji(o: { load?: () => Promise<EmojiEntry[] | { default: EmojiEntry[] }>; api?: string; set?: string } = {}): IconSource {
	type Emoji = { name: string; label: string; words: string[]; tags: string[]; emoji: string; group: string }
	let list: Emoji[] = []
	const entries = async (signal?: AbortSignal): Promise<EmojiEntry[]> => {
		if (o.load) {
			const mod = await o.load()
			return 'default' in mod ? mod.default : mod
		}
		return o.api || o.set ? iconifyEmojiList(o.api ?? ICONIFY_API, o.set ?? 'noto', signal) : kitEmojiList()
	}
	return {
		id: 'emoji',
		name: 'Emoji',
		icon: 'lucide:smile',
		local: true,
		owns: (key) => key.startsWith('emoji:'),
		// Drawn by the device's own emoji font, so there's no one to credit; Emojipedia says what it means.
		link: (it) => (it.value.type === 'emoji' ? `https://emojipedia.org/${encodeURIComponent(it.value.emoji.replace(/\uFE0F/g, ''))}` : undefined),
		linkName: 'Emojipedia',
		load: once(async (signal) => {
			list = (await entries(signal)).map((e) => {
				// Found as it's typed: "womans hat", "pinata", "flag norway".
				const plain = e.name.toLowerCase().replace(/[’']/g, '').normalize('NFD').replace(/\p{M}/gu, '')
				return { name: wordsOf(plain).join('-'), label: e.name.slice(0, 1).toUpperCase() + e.name.slice(1), words: [...(plain === e.name ? [] : wordsOf(e.name)), ...(e.words ?? [])], tags: wordsOf(e.group), emoji: e.emoji, group: e.group }
			})
		}),
		search: localPages((query) => {
			const found = searchNames(list, query)
			const item = (e: Emoji): IconItem => ({ value: { type: 'emoji', emoji: e.emoji, label: e.label }, label: e.label })
			if (query) return found.length ? [{ id: 'emoji', items: found.map(item) }] : []
			const groups = new Map<string, IconItem[]>()
			for (const e of found) {
				if (!groups.has(e.group)) groups.set(e.group, [])
				groups.get(e.group)!.push(item(e))
			}
			return [...groups].map(([label, items]) => ({ id: `emoji-${label}`, label, items }))
		}),
	}
}

// ── The app's sources ────────────────────────────────────────────────────────────────────────

const appSources = sourceList<IconSource>(() => [recentIcons, lucideIcons(), tablerIcons(), iconifySearch(), emoji()])

/** The app's icon sources, in the rail's order; set once at its root. Its own go in like the built-in ones. */
export const setIconSources = (sources: IconSource[]): void => appSources.set(sources)

/** The app's icon sources; without `setIconSources`, Recent, Lucide, Tabler, Iconify and Emoji. */
export const iconSources = (): IconSource[] => appSources.list()
