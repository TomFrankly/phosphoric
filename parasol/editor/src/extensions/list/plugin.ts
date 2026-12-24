/**
 * The list rows' numbers (a decoration on each numbered row, in the document and in quotes) and
 * a press on a to-do's box (its own undo step).
 */
import type { Node as PMNode } from 'prosemirror-model';
import { closeHistory } from 'prosemirror-history';
import { Plugin } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import { decorateAll, forView, redecorate } from '../../core/decorations';
import { spanFrom, type Span } from '../../model/changes';
import { numberWidth } from './number-width';
import { countsRestartAfter, isFlatListItem, listOrdinalsIn } from './rows';
import { TODO_STEP, toggleTodosAt } from './todo';

/** The numbered rows' labels in a span of the page. */
const ordinals = (doc: PMNode, span: { from: number; to: number }) =>
	listOrdinalsIn(doc, span.from, span.to).map((o) => Decoration.node(o.pos, o.pos + o.size, { 'data-ordinal': o.ordinal, 'data-digits': String(o.digits) }));

/**
 * A change renumbers from where the page's count last started over to where it next does:
 * back to the block after the last block at the top that isn't a numbered row, on to the next one.
 */
function widen(doc: PMNode, span: Span): Span {
	let first = span.first;
	while (first > 0 && !countsRestartAfter(doc.child(first - 1))) first--;
	let last = span.last;
	while (last + 1 < doc.childCount && !countsRestartAfter(doc.child(last + 1))) last++;
	return spanFrom(doc, first, last);
}

export function buildFlatListPlugin(options?: { markersOnly?: boolean }): Plugin {
	return new Plugin<DecorationSet>({
		state: {
			init: (_, state) => decorateAll(state.doc, ordinals),
			apply: (tr, previous) => redecorate(previous, tr, ordinals, widen),
		},
		view: numberWidth,
		// A to-do toggle is an undo step of its own: typing after it starts the next one.
		appendTransaction: (trs, _old, state) => (trs.some((tr) => tr.getMeta(TODO_STEP)) ? closeHistory(state.tr) : null),
		props: {
			decorations(state) {
				return forView(this.getState(state));
			},
			...(options?.markersOnly ? {} : { handleDOMEvents: { mousedown: (view: EditorView, event: MouseEvent) => toggleTodoFromClick(view, event) } }),
		},
	});
}

function toggleTodoFromClick(view: EditorView, event: MouseEvent): boolean {
	const target = event.target;
	if (!(target instanceof Element)) return false;
	const el = target.closest('.flat-list-item');
	if (!(el instanceof HTMLElement) || el.dataset.kind !== 'todo') return false;
	// The box sits in the row's start padding, before its text: a press there checks it, and a
	// press from where the text starts (its first letter) is the text's.
	const textStart = el.getBoundingClientRect().left + el.clientLeft + (parseFloat(getComputedStyle(el).paddingLeft) || 0);
	if (event.clientX >= textStart) return false;

	const inside = view.posAtDOM(el, 0);
	const $pos = view.state.doc.resolve(inside);
	const node = $pos.parent;
	if (!isFlatListItem(node)) return false;
	const tr = toggleTodosAt(view.state, [$pos.before()]);
	if (tr) view.dispatch(tr);
	event.preventDefault();
	return true;
}
