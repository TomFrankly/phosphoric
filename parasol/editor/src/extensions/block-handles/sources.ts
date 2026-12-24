/**
 * The dragged blocks' highlight: node decorations with `pm-drag-source`, held in the grip plugin's
 * state while a drag is on, so they stay on through any redraw of those blocks (a class set
 * straight on their DOM didn't). handles.ts draws their boxes (core/block-boxes.ts). Set with `showSources(view, positions)`; an empty list
 * clears them.
 */
import type { Node as PMNode } from 'prosemirror-model';
import { PluginKey, type EditorState, type StateField, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';

export const blockHandlesKey = new PluginKey<DecorationSet>('block-handles');

function decorate(doc: PMNode, positions: number[]): DecorationSet {
	const decos: Decoration[] = [];
	for (const pos of positions) {
		const node = doc.nodeAt(pos);
		if (node) decos.push(Decoration.node(pos, pos + node.nodeSize, { class: 'pm-drag-source' }));
	}
	return DecorationSet.create(doc, decos);
}

/** The grip plugin's state: the highlighted sources. */
export const sourcesField: StateField<DecorationSet> = {
	init: () => DecorationSet.empty,
	apply: (tr: Transaction, set: DecorationSet) => {
		const positions = tr.getMeta(blockHandlesKey) as number[] | undefined;
		if (positions) return decorate(tr.doc, positions);
		return tr.docChanged ? set.map(tr.mapping, tr.doc) : set;
	},
};

export const sourcesOf = (state: EditorState) => blockHandlesKey.getState(state) ?? DecorationSet.empty;

/** Highlights the blocks at these positions (none: clears them). Not an undo step. */
export function showSources(view: EditorView, positions: number[]) {
	if (view.isDestroyed || (!positions.length && sourcesOf(view.state) === DecorationSet.empty)) return;
	view.dispatch(view.state.tr.setMeta(blockHandlesKey, positions).setMeta('addToHistory', false));
}
