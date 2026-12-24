/**
 * Making and opening page blocks: `/page` makes a page inside this one (in the tree, after the
 * page block above the caret, so the tree's order already matches) and puts its block where the
 * caret is; a click on a block, or Enter on a selected one, opens its page.
 * ⌘⌥9 (`lineToPage`, Notion's key) makes a page from the caret's line.
 */
import { NodeSelection, TextSelection, type Command, type EditorState } from 'prosemirror-state';
import type { OpenRequest } from '../../core/open';
import { servicesOf } from '../../core/runtime';
import { insertBlock } from '../paragraph';
import { pageBlocks, pageOf } from './blocks';

/** Opens a page through the editor's pages service, once the event that asked is over (the editor may go with it). `how`: how a click asked (core/open.ts). */
export function openPage(state: EditorState, id: string, how?: OpenRequest): boolean {
	const pages = servicesOf(state).pages;
	if (!id || !pages?.open) return false;
	setTimeout(() => (how ? pages.open!(id, how) : pages.open!(id)));
	return true;
}

/** Makes a page inside this one and puts its block at the caret (in place of an empty line). Then opens it, unless `open` is false. */
export const insertPage =
	(opts: { title?: string; open?: boolean } = {}): Command =>
	(state, dispatch) => {
		const pages = servicesOf(state).pages;
		const self = pageOf(state);
		if (!pages || !self || !state.schema.nodes.page) return false;
		if (!dispatch) return true;
		const at = state.selection.from;
		const before = pageBlocks(state.doc).filter((b) => b.pos < at).at(-1)?.page ?? null;
		const id = pages.create(self, { title: opts.title ?? '', after: before });
		insertBlock((s) => s.nodes.page.create({ page: id, title: opts.title ?? '' }))(state, dispatch);
		if (opts.open !== false) openPage(state, id);
		return true;
	};

/** Enter on a selected page block opens its page. */
export const openSelectedPage: Command = (state) => {
	const sel = state.selection;
	return sel instanceof NodeSelection && sel.node.type.name === 'page' && openPage(state, String(sel.node.attrs.page));
};

/**
 * ⌘⌥9, as Notion's: the caret's line becomes a page titled with its text, its block where the
 * line was (selected, not opened). On an empty line it makes a new page and opens it, as `/page`.
 * Not in code, where the line is code; the title is the line's plain text.
 */
export const lineToPage: Command = (state, dispatch) => {
	const pages = servicesOf(state).pages;
	const self = pageOf(state);
	const type = state.schema.nodes.page;
	const sel = state.selection;
	if (!pages || !self || !type || !(sel instanceof TextSelection)) return false;
	const { $from } = sel;
	const line = $from.parent;
	if (!line.isTextblock || line.type.spec.code || $from.depth < 1) return false;
	const title = line.textContent.replace(/\s+/g, ' ').trim();
	if (!title) return insertPage()(state, dispatch);
	const d = $from.depth;
	const index = $from.index(d - 1);
	if (!$from.node(d - 1).canReplaceWith(index, index + 1, type)) return false;
	if (!dispatch) return true;
	const from = $from.before(d);
	const before = pageBlocks(state.doc).filter((b) => b.pos < from).at(-1)?.page ?? null;
	const id = pages.create(self, { title, after: before });
	const tr = state.tr.replaceWith(from, $from.after(d), type.create({ page: id, title }));
	dispatch(tr.setSelection(NodeSelection.create(tr.doc, from)).scrollIntoView());
	return true;
};
