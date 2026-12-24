/** The handle PageEditor's `onready` gives an app: the view, its history, `reveal`, `flush`, and the link field. */
import type { PageEditorHandle as HistoryHandle } from './history.svelte'

/**
 * What PageEditor's `onready` hands the app: the view, its undo history, `reveal`, `flush`, and the
 * commands an app's command palette can offer.
 */
export type PageEditorHandle = HistoryHandle & {
	/**
	 * Opens the link field (as ⌘K): on the selected text, or on the link the caret is in. False, and
	 * nothing opens, when there is nothing to link (a bare caret outside a link, code, a read-only page).
	 */
	editLink: () => boolean
	/** Whether `editLink()` would open the field now: a palette's Insert link shows or greys out by it. */
	canEditLink: () => boolean
}

/** A block changed here and somewhere else at once (PageEditor's `onconflict`), as saved JSON: `mine` is in the page, `theirs` is only here. */
export type PageConflict = { mine: unknown; theirs: unknown }
