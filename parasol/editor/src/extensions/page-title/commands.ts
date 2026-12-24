/**
 * The two ways out of the page's top into its title: `upToTitle` (ArrowUp on the first line) and
 * `backspaceToTitle` (Backspace in an empty first paragraph). Both need the `title` option.
 */
import { NodeSelection, Selection, TextSelection, type Command, type EditorState } from 'prosemirror-state';
import { bodyBounds } from '../section';

/** What the editor knows of the title above it. */
export interface PageTitle {
	/** There is a title to go to now (the page shows its title, and this editor is its body). */
	has(): boolean;
	/** The caret into the title's last line, nearest this x (viewport pixels); its end when left out. */
	focus(x?: number): void;
}

/** The selection is at the page's first place (or the shown section's): the first line's textblock, or its first block selected (a picture). */
function atPageStart(state: EditorState): 'text' | 'node' | null {
	const { from } = bodyBounds(state);
	const first = from === 0 ? Selection.atStart(state.doc) : Selection.findFrom(state.doc.resolve(from), 1, true);
	if (!first) return null;
	const sel = state.selection;
	if (first instanceof TextSelection && sel.empty && sel.$from.parent === first.$from.parent && sel.$from.start() === first.$from.start()) return 'text';
	if (first instanceof NodeSelection && sel instanceof NodeSelection && sel.from === first.from) return 'node';
	return null;
}

/** ArrowUp on the first line of the page: the caret goes to the title at the same x. */
export function upToTitle(title: PageTitle | undefined): Command {
	return function upIntoTitle(state, dispatch, view) {
		if (!title?.has() || !view) return false;
		const at = atPageStart(state);
		if (!at || (at === 'text' && !view.endOfTextblock('up'))) return false;
		if (dispatch) {
			const from = state.selection.from;
			const x = at === 'text' ? view.coordsAtPos(from).left : (view.nodeDOM(from) as HTMLElement | null)?.getBoundingClientRect().left;
			title.focus(x);
		}
		return true;
	};
}

/**
 * Backspace in an empty paragraph at the top of the page: the caret goes to the title's end. The
 * paragraph goes too when blocks follow it (as in Notion); an empty page keeps its one line.
 */
export function backspaceToTitle(title: PageTitle | undefined): Command {
	return function backspaceIntoTitle(state, dispatch) {
		if (!title?.has()) return false;
		const { $from, empty } = state.selection;
		// The page's first block, or the shown section's.
		const { from, to } = bodyBounds(state);
		// top-level-ok: the title is above the page's first block
		if (!empty || $from.depth !== 1 || $from.before(1) !== from) return false;
		const block = $from.parent;
		if (block.type !== state.schema.nodes.paragraph || block.content.size > 0) return false;
		if (dispatch) {
			if (to - from > block.nodeSize) dispatch(state.tr.delete(from, from + block.nodeSize).scrollIntoView());
			title.focus();
		}
		return true;
	};
}
