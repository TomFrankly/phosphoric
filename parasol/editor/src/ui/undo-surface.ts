/**
 * The editor as a surface of the app's undo router (`@parasolui/ui/undo`): with focus
 * outside it (the theme switcher, the sidebar, the body), ⌘Z and ⇧⌘Z still undo and redo the page
 * when it was the last thing changed. Inside the editor its own keymap undoes, as before.
 *
 * "Used" is a transaction that changed the document as an undo step: typing, a command, a block's
 * colour. Changes that aren't undo steps (`addToHistory: false`: the tree's page blocks kept in
 * step, a load) don't make it the last used.
 *
 * Focus, as Notion: an undo from outside puts the caret at the change, in the editor, so the next
 * ⌘Z or typing goes on from there and the change scrolls into view if it's off screen. From inside
 * a menu or a dialog (the theme menu still open) the page undoes and focus stays where it is.
 */
import { undoDepth } from 'prosemirror-history'
import type { Transaction } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import { registerUndo, type UndoOptions, type UndoRegistration } from '@parasolui/ui/undo'
import { redo, undo } from '../extensions/history'

export type EditorUndoSurface = UndoRegistration & {
	/** Every transaction the editor applies: a change that is an undo step marks it used. */
	track(tr: Transaction): void
}

export function editorUndoSurface(view: () => EditorView | undefined, label = 'Page'): EditorUndoSurface {
	const editable = (v: EditorView | undefined): v is EditorView => !!v && !v.isDestroyed && v.editable
	const run = (cmd: typeof undo, { focus }: UndoOptions) => {
		const v = view()
		if (!editable(v)) return
		cmd(v.state, v.dispatch, v)
		if (focus) v.focus()
	}
	const reg = registerUndo({
		label,
		root: () => view()?.dom,
		canUndo: () => {
			const v = view()
			return editable(v) && undoDepth(v.state) > 0
		},
		canRedo: () => {
			const v = view()
			return editable(v) && !!redo(v.state)
		},
		undo: (options) => run(undo, options),
		redo: (options) => run(redo, options),
	})
	return {
		...reg,
		track: (tr) => {
			if (tr.docChanged && tr.getMeta('addToHistory') !== false) reg.used()
		},
	}
}
