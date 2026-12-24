/**
 * The emoji picker on `:` with its list: the emoji extension (extensions/emoji, no Svelte) and the
 * list it opens (EmojiMenu.svelte). What PageEditor's `emoji` adds; any editor can add them the same
 * way.
 *
 * The emoji are the kit's own (@parasolui/ui/icon-value): the app's Emoji source when it set its icon
 * sources, else the IconPicker's default, so the `:` list and the icon picker find the same emoji by
 * the same names. The list is the kit's own file, so it needs no network. It loads once per page, when the browser is idle after an editor with the
 * picker opens, or on the first `:` if that comes sooner. An app can hand its
 * own search instead (`emojiSearch`).
 */
import { emoji as emojiSource, iconSources, type IconSource } from '@parasolui/ui/icon-value'
import type { Extension } from '../core/extension'
import { emoji } from '../extensions/emoji'
import EmojiMenu from './EmojiMenu.svelte'

/** One row of the list: the emoji and its name. */
export type EmojiHit = { emoji: string; label: string }
/** Finds emoji for what's typed after the `:` (empty: the first ones). */
export type EmojiSearch = (query: string, signal: AbortSignal) => Promise<EmojiHit[]> | EmojiHit[]

declare module '../core/options' {
	interface EditorOptions {
		/** The `:` list's emoji (EmojiMenu.svelte); without it, the kit's (`kitEmoji`). */
		emojiSearch?: EmojiSearch
	}
}

/** The list shows at most this many. */
export const EMOJI_MAX = 40

let source: IconSource | null = null
const kitSource = (): IconSource => (source ??= iconSources().find((s) => s.id === 'emoji') ?? emojiSource())

/** The kit's emoji, by name and tags: the same search as the IconPicker's Emoji. */
export const kitEmoji: EmojiSearch = async (query, signal) => {
	const s = kitSource()
	await s.load?.(signal)
	const page = await s.search(query.trim(), 0, signal)
	const out: EmojiHit[] = []
	for (const g of page.groups)
		for (const it of g.items) {
			if (it.value.type === 'emoji' && out.length < EMOJI_MAX) out.push({ emoji: it.value.emoji, label: it.label })
		}
	return out
}

let preloaded = false
/** Loads the kit's emoji once the browser is idle, once per page. */
export function preloadKitEmoji(): void {
	if (preloaded || typeof window === 'undefined') return
	preloaded = true
	const load = (): void => {
		kitSource()
			.load?.()
			.catch(() => {
				preloaded = false
			})
	}
	const idle = (window as Window & { requestIdleCallback?: (fn: () => void, o?: { timeout: number }) => number }).requestIdleCallback
	if (idle) idle(load, { timeout: 1500 })
	else setTimeout(load, 400)
}

export const emojiMenu: Extension = { name: 'emoji-menu', requires: ['emoji'], ui: [EmojiMenu] }

/** The picker on `:` and its list, to add after an editor's other extensions. */
export const emojiExtensions: Extension[] = [emoji, emojiMenu]
