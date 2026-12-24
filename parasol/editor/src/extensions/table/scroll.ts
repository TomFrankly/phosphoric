/**
 * Keeps the caret in sight inside a table wider than the page, which scrolls sideways in its own
 * box (`.pm-table`): after the caret moves, the box scrolls just enough to show its cell (or the
 * caret, in a cell wider than the box). The page's own scrolling (up and down) is the scroll
 * extension's.
 */
import { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { isCell } from './schema';

const MARGIN = 12;

export function scrollCaretIntoTable(view: EditorView): void {
	const { $head } = view.state.selection;
	let cell: globalThis.Node | null = null;
	for (let d = $head.depth; d > 0; d--)
		if (isCell($head.node(d))) {
			cell = view.nodeDOM($head.before(d));
			break;
		}
	const box = cell instanceof HTMLElement ? cell.closest<HTMLElement>('.pm-table') : null;
	if (!box || box.scrollWidth <= box.clientWidth) return;
	const r = box.getBoundingClientRect();
	// The whole cell when it fits in the box, else the caret.
	let at: { left: number; right: number } = (cell as HTMLElement).getBoundingClientRect();
	if (at.right - at.left > r.width - 2 * MARGIN) {
		try {
			at = view.coordsAtPos($head.pos);
		} catch {
			return;
		}
	}
	if (at.left < r.left + MARGIN) box.scrollLeft -= r.left + MARGIN - at.left;
	else if (at.right > r.right - MARGIN) box.scrollLeft += at.right - (r.right - MARGIN);
}

export const tableScrollPlugin = (): Plugin =>
	new Plugin({
		view: () => ({
			update(view, prev) {
				if (!prev.selection.eq(view.state.selection) && view.hasFocus()) scrollCaretIntoTable(view);
			},
		}),
	});
