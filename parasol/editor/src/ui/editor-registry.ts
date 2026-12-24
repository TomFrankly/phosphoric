/**
 * The PageEditors on screen, found from the page around them: an app's parts beside the page (an
 * outline pane, a command) read the page's document and act on it without being handed the editor.
 * PageEditor registers its view on its host element (`.pm-host`) while it lives.
 */
import type { EditorView } from 'prosemirror-view'

const views = new WeakMap<Element, EditorView>()

/** PageEditor: its view, on its host. */
export function registerEditor(host: Element, view: EditorView): () => void {
	views.set(host, view)
	return () => {
		if (views.get(host) === view) views.delete(host)
	}
}

/** The first PageEditor in `root` (or `root` itself when it is one's host), if one is there and alive. */
export function editorIn(root: ParentNode | null | undefined): EditorView | null {
	if (!root) return null
	const host = root instanceof Element && root.matches('.pm-host') ? root : root.querySelector('.pm-host')
	const view = host ? views.get(host) : undefined
	return view && !view.isDestroyed ? view : null
}
