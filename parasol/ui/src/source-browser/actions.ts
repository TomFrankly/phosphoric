/**
 * What you can do with one result in a picker, beyond picking it: its right-click menu (also its
 * ⋯ and ⇧F10). Actions come from three places, and the menu puts them together by section:
 *
 *   - the picker's own, for every result it shows (IconPicker: Copy icon name, Copy SVG;
 *     PicturePicker: Copy image, Download), plus any the app adds for that picker
 *   - the source's, for its own results (Recent: Remove from Recent; an artworks source: Copy
 *     accession number), in `BrowseSource.actions`
 *   - ones SourceBrowser makes from what a source says about a result: Look closer, Select,
 *     "Open on Lucide" (`link`) and Copy attribution (`credit`)
 *
 *   const copyName: ItemAction<IconItem> = {
 *     id: 'icon.copyName', label: 'Copy icon name', icon: 'lucide:copy', section: 'copy',
 *     when: (it) => it.value.type === 'icon',
 *     run: (it) => copyText(it.value.name),
 *   }
 *
 * Within a section the picker's come first, then the source's. An ActionRegistry action
 * (@parasolui/ui/actions) runs on its own; these run on a result, so they're their own kind.
 */
import type { BrowseSource } from './model'
import { webHref } from '../components/value/fit'

/** The menu's sections, in order; a separator between each. An unknown section goes before `remove`. */
export const ACTION_SECTIONS = ['look', 'pick', 'copy', 'save', 'open', 'more', 'remove'] as const
export type ActionSection = (typeof ACTION_SECTIONS)[number]

export type ItemAction<T> = {
	/** Dotted and stable: `icon.copySvg`. A later action with the same id replaces an earlier one. */
	id: string
	/** What it does to this result: "Copy emoji", "Open on Lucide". */
	label: string | ((item: T) => string)
	icon?: string | ((item: T) => string)
	/** Its shortcut, shown in the menu (the picker handles the key): ['Space']. */
	keys?: string[]
	/** Where it sits in the menu. Default `more`. */
	section?: ActionSection
	/** Whether it's offered for this result. Default always. */
	when?: (item: T) => boolean
	/** Quiet, red when highlighted (Remove from Recent). */
	danger?: boolean
	run: (item: T, ctx: ItemActionContext<T>) => unknown
}

export type ItemActionContext<T> = {
	/** The source the result came from. */
	source: BrowseSource<T>
	/** Picks it, as a click would. */
	pick(item: T): void
	/** Looks closer at it. */
	look(item: T): void
	/** Searches the source again (its list changed). */
	refresh(): void
	/** Reads a line out (and shows it where the picker can): "Copied". */
	say(text: string): void
}

/** Who made a result and on what terms, for Copy attribution and Look closer. Every field is optional. */
export type ItemCredit = {
	/** The work's name: "House". Default: the result's name. */
	title?: string
	author?: string
	authorUrl?: string
	license?: string
	licenseUrl?: string
	/** Where it's from: "Lucide". Default: the source's name. */
	source?: string
	/** The result's own page there. */
	url?: string
}

/** One row of the menu, ready to draw. */
export type ActionRow<T> = { action: ItemAction<T>; label: string; icon?: string } | { separator: true }

const sectionIndex = (s: string | undefined) => {
	const i = ACTION_SECTIONS.indexOf((s ?? 'more') as ActionSection)
	return i < 0 ? ACTION_SECTIONS.indexOf('remove') - 0.5 : i
}

/**
 * The menu for `item`: `lists` in order (the picker's, then the source's), the ones it isn't
 * offered for left out, a later action replacing an earlier one with the same id, grouped by
 * section with a separator between sections.
 */
export function actionRows<T>(item: T, ...lists: (readonly ItemAction<T>[] | undefined)[]): ActionRow<T>[] {
	const byId = new Map<string, ItemAction<T>>()
	for (const list of lists) for (const a of list ?? []) byId.set(a.id, a)
	const offered = [...byId.values()].filter((a) => !a.when || a.when(item))
	// A stable sort: the order within a section is the order given.
	const sorted = offered.map((a, i) => ({ a, i })).sort((x, y) => sectionIndex(x.a.section) - sectionIndex(y.a.section) || x.i - y.i)
	const rows: ActionRow<T>[] = []
	let last: number | null = null
	for (const { a } of sorted) {
		const s = sectionIndex(a.section)
		if (last !== null && s !== last) rows.push({ separator: true })
		last = s
		rows.push({ action: a, label: typeof a.label === 'function' ? a.label(item) : a.label, icon: typeof a.icon === 'function' ? a.icon(item) : a.icon })
	}
	return rows
}

/**
 * A credit as text and as HTML with its links, in the order Creative Commons asks for: title,
 * author, source, licence. “House” by Lucide Contributors, from Lucide, ISC.
 */
export function attribution(c: ItemCredit): { text: string; html: string } {
	const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
	const a = (label: string, url?: string) => {
		const href = webHref(url)
		return href ? `<a href="${esc(href)}">${esc(label)}</a>` : esc(label)
	}
	const text: string[] = []
	const html: string[] = []
	if (c.title) {
		text.push(`“${c.title}”`)
		html.push(`“${a(c.title, c.url)}”`)
	}
	if (c.author) {
		text.push(`${c.title ? 'by ' : ''}${c.author}`)
		html.push(`${c.title ? 'by ' : ''}${a(c.author, c.authorUrl)}`)
	}
	const head = [text.join(' ')]
	const headHtml = [html.join(' ')]
	if (c.source) {
		head.push(`from ${c.source}`)
		headHtml.push(`from ${c.title ? esc(c.source) : a(c.source, c.url)}`)
	}
	if (c.license) {
		head.push(c.license)
		headHtml.push(a(c.license, c.licenseUrl))
	}
	const links = [c.url, c.licenseUrl].filter((u): u is string => !!u)
	const plain = head.filter(Boolean).join(', ')
	return { text: links.length ? `${plain} (${links.join(', ')})` : plain, html: headHtml.filter(Boolean).join(', ') }
}

/** Copies text, and HTML beside it where the browser takes both (pasted into a document, the links stay). */
export async function copyText(text: string, html?: string): Promise<boolean> {
	try {
		if (html && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
			await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })])
		} else await navigator.clipboard.writeText(text)
		return true
	} catch {
		return false
	}
}

/** Opens a web address in a new tab (https only). */
export function openLink(url: string): boolean {
	const href = webHref(url)
	if (!href?.startsWith('https:')) return false
	window.open(href, '_blank', 'noopener,noreferrer')
	return true
}
