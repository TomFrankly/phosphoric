/**
 * A page's caret kept across its editor being made again: the app shows the same page another
 * way (Open in Full page from a side peek, Focus mode) and the PageEditor under it is unmounted
 * and mounted anew. The one that goes notes where its caret was, if it had focus; the new one for
 * the same page, mounted within KEEP_FOR, puts it back and takes focus, so you carry on typing.
 */
import { Selection } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'

export const KEEP_FOR = 3000
/** An editor that lost focus this recently (ms) as it goes still counts as focused: the page's switch took it. */
export const JUST_LEFT = 300

let kept: { id: string; selection: unknown; at: number } | null = null

/** The editor for page `id` is going; `focused` is whether it had focus. */
export function keepCaret(id: string, view: EditorView, focused: boolean, now = Date.now()): void {
	if (!id) return
	kept = focused ? { id, selection: view.state.selection.toJSON(), at: now } : kept?.id === id ? null : kept
}

/** The editor for page `id` is made: back to its caret, focused, when the last one just went. */
export function restoreCaret(id: string, view: EditorView, now = Date.now()): boolean {
	const k = kept
	if (!id || !k || k.id !== id || now - k.at > KEEP_FOR) return false
	kept = null
	try {
		const selection = Selection.fromJSON(view.state.doc, k.selection)
		view.dispatch(view.state.tr.setSelection(selection).setMeta('addToHistory', false).scrollIntoView())
	} catch {
		// The page changed under it: focus alone.
	}
	view.focus()
	return true
}
