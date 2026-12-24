/** What PageEditor draws only for a finger, loaded apart from the page: with a mouse none of it is wanted. */
import type { EditorView } from 'prosemirror-view';
import type { BlockActions } from './block-actions';
import type { KeyboardToolbarHost } from './keyboard-host.svelte';
import { blockCard, heldName, runBlockCard } from './keyboard-toolbar';

export { default as KeyboardToolbar } from './KeyboardToolbar.svelte';
export { default as KeyboardToolbarHosted } from './KeyboardToolbarHosted.svelte';
export { keepCaretShown } from './caret-shown.svelte';

/** The menu of the held block at `pos`, drawn by the shell around the page: the block's `own` rows, then every block's. */
export function showHeldCard(card: NonNullable<KeyboardToolbarHost['card']>, view: EditorView, pos: number, own?: BlockActions) {
	const node = view.state.doc.nodeAt(pos);
	if (!node) return;
	const ownRows = own?.rows() ?? [];
	card(heldName(node.type.name), [...ownRows, ...blockCard(view.state, pos)], (id) => {
		// The page may have changed under the card: the row is this block's or nobody's.
		if (view.isDestroyed || view.state.doc.nodeAt(pos)?.type !== node.type) return;
		if (own && (id === 'card:delete' || ownRows.some((r) => r.id === id))) return own.run(id);
		runBlockCard(view, id, pos);
		if (id === 'card:above' || id === 'card:below') view.focus();
	});
}
