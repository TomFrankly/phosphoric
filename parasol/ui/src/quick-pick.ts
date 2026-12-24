// Number quick-picks: in a small fixed set of choices, keys 1–9 pick the matching option at once,
// and each row shows its number as a key chip.
//
// THE RULE: only for a fixed set of 2 to 9 choices (a menu or dialog whose options don't change
// while it is open: the screenshot menu, the Capturing dialog's actions, the draft chooser).
// Never for a searchable, long or dynamic list (the launcher, the ⌘K panel, the flow lists), and
// never where digits are meaningful input (a field, a number, a search that takes digits).
// `quickPickKeys` enforces the count: more than 9 pickable rows, or fewer than 2, get no numbers.
//
// Two layers:
//
// - Pure (no DOM; the spec other platforms port): `quickPickIndex` maps a key to the 0-based row it
//   picks (-1 for none), `quickPickKeys` hands out the numbers 1–9 to the pickable rows.
// - A thin adapter, `quickPick(options)`, an attachment that listens for the key and calls
//   `onPick`. Digits typed in a text field and digits with ⌘, Ctrl or Alt are ignored.
//
//   const keys = quickPickKeys(rows.map((row) => !row.disabled))           // ['1', '2', undefined, '3']
//   <ShortcutKeys keys={keys[i]} />                                         // the key chip, rule 16
//   <div {@attach quickPick({ items: () => rows, onPick: (row) => row.run(), isDisabled: (r) => r.disabled })}>
//
// The number picks the row. It does not move the active row: that is still the one pointer intent
// owns (pointer-intent.ts), so a digit never fights the highlight under a still pointer.
// The kit menus take it as a prop: `quickPick` on DropdownMenu.Content (and so ContextMenu's
// Content), which numbers its rows and draws each one's chip. Design rule 31.
// Unit tested in quick-pick.test.ts.
import type { Attachment } from 'svelte/attachments'

export const QUICK_PICK_MIN = 2
export const QUICK_PICK_MAX = 9

type KeyLike = Pick<KeyboardEvent, 'key'> & Partial<Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'isComposing' | 'repeat'>>

/**
 * The 0-based row a key picks among `count` rows: "1" is row 0. -1 when the key isn't a digit
 * 1–9, has a modifier, is held down, `typing` (focus is in a text field) or is past the last row.
 */
export function quickPickIndex(event: KeyLike, count: number, { typing = false }: { typing?: boolean } = {}): number {
	if (typing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || event.repeat) return -1
	if (!/^[1-9]$/.test(event.key)) return -1
	const index = Number(event.key) - 1
	return index < count && count >= 1 ? index : -1
}

/**
 * The number each row shows as its key hint: "1", "2" … for the pickable rows in order, and
 * undefined for the rest (headers, separators, disabled rows). If fewer than 2 or more than 9
 * rows are pickable, nobody gets a number: the set is not a quick-pick set.
 */
export function quickPickKeys(pickable: readonly boolean[]): (string | undefined)[] {
	const total = pickable.filter(Boolean).length
	if (total < QUICK_PICK_MIN || total > QUICK_PICK_MAX) return pickable.map((): undefined => undefined)
	let next = 0
	return pickable.map((ok) => (ok ? String(++next) : undefined))
}

/** Focus is in a text field, where a digit is typing. */
export function isTyping(target: EventTarget | null): boolean {
	return target instanceof Element && !!target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="searchbox"]')
}

export type QuickPickOptions<T> = {
	/** The choices, in display order (a function so it reads current state). */
	items: readonly T[] | (() => readonly T[])
	onPick: (item: T, index: number) => void
	/** Off while something else owns the digits (a nested dialog, a field mode). Default on. */
	enabled?: () => boolean
	/** Disabled rows can't be picked and don't take a number. */
	isDisabled?: (item: T) => boolean
	/** Listen on the whole document instead of the element (a dialog that may not hold focus). */
	scope?: 'element' | 'document'
}

/**
 * Attachment: pick row N with the digit N. Rows are numbered over the enabled items only, as
 * `quickPickKeys` shows them. Does nothing unless there are 2 to 9 of them.
 */
export function quickPick<T>(options: QuickPickOptions<T>): Attachment<HTMLElement> {
	return (node) => {
		const target: EventTarget = options.scope === 'document' ? node.ownerDocument : node
		const onKeydown = (event: Event) => {
			const key = event as KeyboardEvent
			if (key.defaultPrevented || options.enabled?.() === false) return
			const all = typeof options.items === 'function' ? options.items() : options.items
			const pickable = all.map((item) => !options.isDisabled?.(item))
			const numbers = quickPickKeys(pickable)
			const count = numbers.filter(Boolean).length
			const n = quickPickIndex(key, count, { typing: isTyping(key.target) })
			if (n < 0) return
			const index = numbers.indexOf(String(n + 1))
			if (index < 0) return
			key.preventDefault()
			key.stopPropagation()
			options.onPick(all[index], index)
		}
		target.addEventListener('keydown', onKeydown)
		return () => target.removeEventListener('keydown', onKeydown)
	}
}
