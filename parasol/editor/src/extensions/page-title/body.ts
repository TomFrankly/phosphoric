/**
 * Into the page from its title: Enter starts a new first paragraph (carrying the title's
 * text after the caret), Down lands on the first line at the same x, Tab at the page's start.
 * Called by the title's keys (ui/title-flow.ts) with this editor's view.
 *
 * With a section shown (extensions/section) the title is its heading and "the page" is the
 * section: each of these goes to the section's first line, and into an empty section starts it.
 */
import { Selection, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { bodyBounds, startEmptySection } from '../section';

/** The body's first place: the page's, or the shown section's. */
function firstPlace(view: EditorView): Selection {
	const { from } = bodyBounds(view.state);
	return from === 0 ? Selection.atStart(view.state.doc) : (Selection.findFrom(view.state.doc.resolve(from), 1, true) ?? Selection.atStart(view.state.doc));
}

/** The body is its one empty line (an empty page, or a section holding only an empty paragraph). */
function onlyEmptyLine(view: EditorView): boolean {
	const { from, to } = bodyBounds(view.state);
	const first = view.state.doc.nodeAt(from);
	return !!first && first.type.name === 'paragraph' && first.content.size === 0 && from + first.nodeSize === to;
}

/**
 * A new paragraph at the top of the page holding `text`, with the caret at its start. An empty page
 * already has its one empty line, so the caret just goes there; a page that can't be changed only
 * takes the caret.
 */
export function enterFromTitle(view: EditorView, text = ''): void {
	if (bodyBounds(view.state).empty) {
		if (!startEmptySection(view, text)) view.focus();
		return;
	}
	if (!view.editable || (!text && onlyEmptyLine(view))) return startOfPage(view);
	const { schema } = view.state;
	const { from } = bodyBounds(view.state);
	const line = schema.nodes.paragraph.create(null, text ? schema.text(text) : null);
	const tr = view.state.tr.insert(from, line);
	view.dispatch(tr.setSelection(TextSelection.create(tr.doc, from + 1)).scrollIntoView());
	view.focus();
}

/** The caret at the page's first place: the start of its first line, or its first block selected. */
export function startOfPage(view: EditorView): void {
	if (bodyBounds(view.state).empty && startEmptySection(view)) return;
	view.dispatch(view.state.tr.setSelection(firstPlace(view)).scrollIntoView());
	view.focus();
}

/** The caret on the page's first line nearest `x` (viewport pixels); a first block with no text is selected. */
export function firstLineAt(view: EditorView, x: number): void {
	if (bodyBounds(view.state).empty && startEmptySection(view)) return;
	const first = firstPlace(view);
	let sel: Selection = first;
	if (first instanceof TextSelection) {
		const start = first.$from.start();
		const end = first.$from.end();
		const line = view.coordsAtPos(start);
		const hit = view.posAtCoords({ left: x, top: (line.top + line.bottom) / 2 });
		if (hit && hit.pos >= start && hit.pos <= end) sel = TextSelection.create(view.state.doc, hit.pos);
	}
	view.dispatch(view.state.tr.setSelection(sel).scrollIntoView());
	view.focus();
}
