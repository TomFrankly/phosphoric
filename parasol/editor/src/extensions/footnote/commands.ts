/**
 * Making footnotes and moving between a reference and its note:
 *
 *   Insert footnote (⌘⇧8, the `/` menu, the format bar)   a reference after the selection and an
 *        empty note in its place among the notes at the page's end, the caret in the note
 *   `[^label]` typed                                      a reference (its note made if there is none)
 *   `[^label]: ` at the start of a line                   the line becomes that footnote's note
 *   a click on a reference, Enter on a selected one       to its note, the caret at the note's end
 *   a click on a note's number                            back to the (first) reference
 *   ⌘⌥8                                                   from a reference to its note, or from a
 *                                                          note back to its reference
 *
 * Every jump is the same centred scroll (scroll.ts's `centre`: 120–350ms by distance) with a flash
 * on arrival, started 80ms before the scroll ends so the eye catches it.
 *
 * Notes are placed in number order when made, and the jumps use the editor's own scroller and
 * reveal mark.
 */
import { InputRule } from 'prosemirror-inputrules';
import type { Node } from 'prosemirror-model';
import { NodeSelection, TextSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { ruleRefused } from '../../core/input-rules';
import { markPlace, scrollToPos } from '../scroll';
import { footnoteOrder } from './numbers';
import { FOOTNOTE, FOOTNOTE_REF, isFootnote, isFootnoteRef } from './schema';

/** How long before the scroll ends the flash starts. */
const FLASH_LEAD = 80;

/** Where footnote `label`'s note is, or null. */
export function findNote(doc: Node, label: string): { pos: number; node: Node } | null {
	let found: { pos: number; node: Node } | null = null;
	doc.descendants((n, pos) => {
		if (found) return false;
		if (isFootnote(n) && String(n.attrs.label) === label) found = { pos, node: n };
		return !n.isTextblock;
	});
	return found;
}

/** Where the first reference to footnote `label` is, or null. */
export function findReference(doc: Node, label: string): number | null {
	let found: number | null = null;
	doc.descendants((n, pos) => {
		if (found !== null) return false;
		if (isFootnoteRef(n) && String(n.attrs.label) === label) found = pos;
		return true;
	});
	return found;
}

/** A label no footnote has: the next number. */
export function newFootnoteLabel(doc: Node): string {
	const taken = new Set<string>();
	doc.descendants((n) => {
		if (isFootnoteRef(n) || isFootnote(n)) taken.add(String(n.attrs.label));
	});
	let n = 1;
	while (taken.has(String(n))) n++;
	return String(n);
}

/**
 * Where a new note for `label` goes, in `doc` (whose references already include it): before the
 * first note numbered after it, else after the last note, else at the page's end.
 */
export function notePlace(doc: Node, label: string): number {
	const order = footnoteOrder(doc);
	const rank = (l: string) => {
		const k = order.indexOf(l);
		return k < 0 ? order.length : k;
	};
	const mine = rank(label);
	let lastEnd = -1;
	let before = -1;
	// top-level-ok: footnote definitions are the page's own blocks
	doc.forEach((n, pos) => {
		if (!isFootnote(n)) return;
		lastEnd = pos + n.nodeSize;
		if (before < 0 && rank(String(n.attrs.label)) > mine) before = pos;
	});
	return before >= 0 ? before : lastEnd >= 0 ? lastEnd : doc.content.size;
}

/** Adds an empty note for `label` to `tr` in its place; returns where the note starts. */
function addNote(tr: Transaction, label: string): number {
	const at = notePlace(tr.doc, label);
	tr.insert(at, tr.doc.type.schema.nodes[FOOTNOTE].create({ label }));
	return at;
}

/** Scrolls to `pos` (centred), then flashes the block at `from`..`to` as the scroll lands. */
function arrive(view: EditorView, pos: number, place: { from: number; to: number }) {
	const ms = Math.max(0, scrollToPos(view, pos, { mode: 'centre', animate: true }));
	markPlace(view, { ...place, node: true }, Math.max(0, ms - FLASH_LEAD));
}

/** Puts the caret at the end of footnote `label`'s note (made if it has none), scrolled to and flashed. */
export function goToFootnote(view: EditorView, label: string): boolean {
	const tr = view.state.tr;
	let note = findNote(tr.doc, label);
	if (!note) {
		addNote(tr, label);
		note = findNote(tr.doc, label)!;
	}
	const end = note.pos + note.node.nodeSize - 1;
	view.dispatch(tr.setSelection(TextSelection.create(tr.doc, end)));
	view.focus();
	arrive(view, end, { from: note.pos, to: note.pos + note.node.nodeSize });
	return true;
}

/** Selects the first reference to footnote `label`, scrolled to, its block flashed. */
export function goToReference(view: EditorView, label: string): boolean {
	const pos = findReference(view.state.doc, label);
	if (pos === null) return false;
	const { doc } = view.state;
	view.dispatch(view.state.tr.setSelection(NodeSelection.create(doc, pos)));
	view.focus();
	const $pos = doc.resolve(pos);
	arrive(view, pos, { from: $pos.before(), to: $pos.after() });
	return true;
}

/** The note whose text holds the caret: its label. */
const noteAtCaret = (state: EditorState): string | null => {
	const { $from } = state.selection;
	return isFootnote($from.parent) ? String($from.parent.attrs.label) : null;
};

/** The reference that is selected, or right beside the caret: its label. */
export function refAtCaret(state: EditorState): string | null {
	const sel = state.selection;
	if (sel instanceof NodeSelection) return isFootnoteRef(sel.node) ? String(sel.node.attrs.label) : null;
	if (!sel.empty) return null;
	const { $from } = sel;
	const near = isFootnoteRef($from.nodeBefore) ? $from.nodeBefore : isFootnoteRef($from.nodeAfter) ? $from.nodeAfter : null;
	return near ? String(near.attrs.label) : null;
}

/** True where a reference can go at the end of the selection (text, not code, not a note). */
function refFits(state: EditorState): boolean {
	const { $to } = state.selection;
	const type = state.schema.nodes[FOOTNOTE_REF];
	if (!type || !$to.parent.inlineContent || $to.parent.type.spec.code || isFootnote($to.parent)) return false;
	if (state.schema.marks.code?.isInSet($to.marks())) return false;
	return $to.parent.canReplaceWith($to.index(), $to.index(), type);
}

/** A new footnote: its reference after the selection (the selected text stays), its note in place, the caret in the note. */
export const insertFootnote: Command = (state, dispatch, view) => {
	if (!refFits(state)) return false;
	if (dispatch) {
		const label = newFootnoteLabel(state.doc);
		const { $to } = state.selection;
		const tr = state.tr.insert($to.pos, state.schema.nodes[FOOTNOTE_REF].create({ label }, null, $to.marks()));
		const at = addNote(tr, label);
		tr.setSelection(TextSelection.create(tr.doc, at + 1));
		dispatch(tr);
		if (view) arrive(view, at + 1, { from: at, to: at + 2 });
	}
	return true;
};

/** From a reference to its note, or from a note back to its reference. */
export const jumpFootnote: Command = (state, _dispatch, view) => {
	const note = noteAtCaret(state);
	const ref = note ? null : refAtCaret(state);
	if (!note && !ref) return false;
	if (!view) return true;
	return note ? goToReference(view, note) : goToFootnote(view, ref!);
};

/** Enter on a selected reference opens its note. */
export const openSelectedRef: Command = (state, _dispatch, view) => {
	const sel = state.selection;
	if (!(sel instanceof NodeSelection) || !isFootnoteRef(sel.node)) return false;
	if (view) goToFootnote(view, String(sel.node.attrs.label));
	return true;
};

/** `[^label]` typed: a reference. Mid-line its note is made, empty, if there is none; at a line's start it may be a note being typed (below). */
export const refRule = () =>
	new InputRule(/\[\^([^\]\s^]+)\]$/, (state, match, start, end) => {
		if (ruleRefused(state, start, end, 'inline') || !refFits(state)) return null;
		const $start = state.doc.resolve(start);
		if (isFootnote($start.parent)) return null;
		const label = match[1];
		const tr = state.tr.replaceWith(start, end, state.schema.nodes[FOOTNOTE_REF].create({ label }, null, $start.marks()));
		if ($start.parentOffset > 0 && !findNote(tr.doc, label)) addNote(tr, label);
		return tr;
	});

/** `[^label]: ` at the start of a page line: the line becomes that footnote's note (an empty one made for it goes). */
export const noteRule = () =>
	new InputRule(/^￼:\s$/, (state, _match, start, end) => {
		const $start = state.doc.resolve(start);
		const block = $start.parent;
		const first = block.firstChild;
		const note = state.schema.nodes[FOOTNOTE];
		if ($start.depth !== 1 || block.type.name !== 'paragraph' || !first || !isFootnoteRef(first)) return null;
		const label = String(first.attrs.label);
		const here = $start.before();
		const tr = state.tr.delete(here + 1, end);
		tr.setNodeMarkup(here, note, { ...block.attrs, label });
		let empty = -1;
		// top-level-ok: footnote definitions are the page's own blocks
		tr.doc.forEach((n, pos) => {
			if (pos !== here && isFootnote(n) && String(n.attrs.label) === label && !n.content.size) empty = pos;
		});
		if (empty >= 0) tr.delete(empty, empty + 2);
		return tr;
	});
