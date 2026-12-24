/**
 * Atoms inside a text selection (a mention chip, a page block) get the class `in-selection`, so they
 * take the selection's colour. They're `contenteditable=false` and `user-select: none`, so the
 * browser's ::selection never paints them, and a range across a mention looked as if it skipped it,
 * though copy and delete take it. An atom selected alone is a NodeSelection and keeps
 * `ProseMirror-selectednode` instead. The colour is the stylesheet's (`.in-selection`, editor-doc.css).
 */
import { AllSelection, Plugin, TextSelection, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import type { Extension } from '../../core/extension';

export const IN_SELECTION_CLASS = 'in-selection';

/** The atoms wholly inside the current text (or whole-document) selection, a hard break aside. */
export function atomsInSelection(state: EditorState): { from: number; to: number }[] {
	const sel = state.selection;
	if (sel.empty || !(sel instanceof TextSelection || sel instanceof AllSelection)) return [];
	const found: { from: number; to: number }[] = [];
	for (const { $from, $to } of sel.ranges) {
		state.doc.nodesBetween($from.pos, $to.pos, (node, pos) => {
			if (node.isText) return false;
			if (!node.isAtom) return true;
			const end = pos + node.nodeSize;
			if (pos >= $from.pos && end <= $to.pos && node.type.name !== 'hard_break') found.push({ from: pos, to: end });
			return false;
		});
	}
	return found;
}

export function atomSelectionPlugin(): Plugin {
	return new Plugin({
		props: {
			decorations(state) {
				const atoms = atomsInSelection(state);
				if (atoms.length === 0) return null;
				return DecorationSet.create(state.doc, atoms.map(({ from, to }) => Decoration.node(from, to, { class: IN_SELECTION_CLASS })));
			},
		},
	});
}

export const atomSelection: Extension = {
	name: 'atom-selection',
	// 30: decorations only, so its place changes nothing; beside the placeholder's.
	plugins: () => [{ plugin: atomSelectionPlugin(), priority: 30 }],
};
