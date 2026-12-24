/**
 * Keeps a page's page blocks and the app's tree in step. The tree (`services.pages`) is the
 * source of truth for which pages are inside which; the editor only reports what happened to its
 * blocks and follows what the tree says.
 *
 * What the editor reports (after each change, `view.update`):
 *  - a block deleted (Backspace, cut): its page goes to the trash;
 *  - a block back (undo, a paste of a cut page): its page is restored;
 *  - then, when the blocks changed, `place(page, ids)`: the tree orders this page's children to
 *    match, and adopts a page whose block came from another page (cut there, pasted here).
 *
 * What a copy becomes (`appendTransaction`, before anything is reported): a pasted copy of a page
 * that still has its block (in this page or another) becomes a link to it (a page mention), never
 * a second owner, as Notion does. A copy made here without a paste (Duplicate) duplicates the
 * page, and the block holds the copy.
 *
 * What the editor follows (`watchChildren`, and when a document is loaded): a page made inside
 * this one elsewhere (the sidebar) gets its block at the end (unless `blockEveryChild` is false); a block whose page was trashed,
 * moved out or deleted for good elsewhere goes; a renamed page's block keeps its title copy
 * fresh. These changes aren't undo steps.
 */
import type { Node } from 'prosemirror-model';
import { Mapping } from 'prosemirror-transform';
import { Plugin, PluginKey, type EditorState, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { isHistoryTransaction } from 'prosemirror-history';
import { RELOAD, servicesOf } from '../../core/runtime';
import type { PagesService } from '../../core/services';
import { pageBlocks, pageIds, pageOf } from './blocks';
import { PAGE_MENTION } from './schema';

/** Set on the plugin's own transactions (following the tree), so they aren't reported back to it. */
export const pageSyncKey = new PluginKey<object>('page-sync');

/**
 * True while a paste or a drop is being handled. The paste handlers dispatch in the event, and not
 * every one marks its transaction (`uiEvent`), so the event itself is noted (`pasteWatch`).
 */
let pasting = false;
const noteEvent = () => {
	pasting = true;
	queueMicrotask(() => (pasting = false));
	return false;
};
const pasted = (trs: readonly Transaction[]) => pasting || trs.some((t) => t.getMeta('uiEvent') === 'paste' || t.getMeta('uiEvent') === 'drop');

/** Notes a paste or a drop before any handler sees it (DOM event handlers run before paste handlers). */
export const pasteWatch = () => new Plugin({ props: { handleDOMEvents: { paste: noteEvent, drop: noteEvent } } });

/** A link to the page in place of its block: a paragraph holding a page mention (or nothing, in a schema with no mentions). */
function linkFor(state: EditorState, node: Node): Node | null {
	const { mention, paragraph } = state.schema.nodes;
	if (!mention || !paragraph) return null;
	const label = servicesOf(state).pages?.get(String(node.attrs.page))?.title || String(node.attrs.title) || 'Untitled';
	return paragraph.create(null, mention.create({ id: PAGE_MENTION + String(node.attrs.page), label }));
}

/** Copies of a page block made by this change: pasted ones become links, Duplicate's hold a duplicate of the page. */
function settleCopies(trs: readonly Transaction[], before: EditorState, state: EditorState, pages: PagesService, self: string): Transaction | null {
	const mapping = new Mapping(trs.flatMap((t) => t.mapping.maps));
	// A block that was here before (mapped forward, so a paste right above it doesn't take its place).
	const old = new Map(pageBlocks(before.doc).map((b) => [mapping.map(b.pos, 1), b.page]));
	const undo = trs.some(isHistoryTransaction);
	const paste = pasted(trs);
	const blocks = pageBlocks(state.doc);
	const kept = new Set(blocks.filter((b) => old.get(b.pos) === b.page).map((b) => b.page));
	const tr = state.tr;
	const seen = new Set(kept);
	const changes: { pos: number; node: Node; to: 'link' | string }[] = [];
	for (const b of blocks) {
		if (!b.page || old.get(b.pos) === b.page) continue;
		if (seen.has(b.page)) {
			// A second block for one page: a pasted copy links to it; Duplicate duplicates it.
			const copy = paste ? null : pages.duplicate(b.page);
			changes.push({ pos: b.pos, node: b.node, to: copy ?? 'link' });
			continue;
		}
		seen.add(b.page);
		const info = pages.get(b.page);
		// A pasted copy of a page that lives on, elsewhere: a link. (A cut one is in the trash, so it moves here.)
		if (info && !info.trashed && info.parent !== self && paste && !undo) changes.push({ pos: b.pos, node: b.node, to: 'link' });
	}
	for (const c of changes.reverse()) {
		if (c.to !== 'link') {
			tr.setNodeMarkup(c.pos, undefined, { ...c.node.attrs, page: c.to, title: pages.get(c.to)?.title ?? c.node.attrs.title });
			continue;
		}
		const link = linkFor(state, c.node);
		if (link) tr.replaceWith(c.pos, c.pos + c.node.nodeSize, link);
		else tr.delete(c.pos, c.pos + c.node.nodeSize);
	}
	return tr.docChanged ? tr : null;
}

/** Tells the tree what changed among the page blocks between two documents. */
function report(pages: PagesService, self: string, from: Node, to: Node) {
	const was = pageIds(from);
	const now = pageIds(to);
	if (was.join('\n') === now.join('\n')) return;
	const has = new Set(now);
	for (const id of was) {
		if (has.has(id)) continue;
		const info = pages.get(id);
		if (info && !info.trashed && info.parent === self) pages.trash(id);
	}
	const had = new Set(was);
	for (const id of now) if (!had.has(id) && pages.get(id)?.trashed) pages.restore(id);
	pages.place(self, now);
}

/** Brings the blocks in line with the tree: missing children added at the end, stale blocks gone, titles fresh. */
export function followTree(state: EditorState): Transaction | null {
	const pages = servicesOf(state).pages;
	const self = pageOf(state);
	if (!pages || !self) return null;
	const tr = state.tr;
	const blocks = pageBlocks(state.doc);
	for (const b of [...blocks].reverse()) {
		const info = pages.get(b.page);
		// A page we know nothing of is left alone (its block says so); one trashed or moved out elsewhere goes.
		if (info && (info.trashed || info.parent !== self)) tr.delete(tr.mapping.map(b.pos), tr.mapping.map(b.pos + b.node.nodeSize));
		else if (info && info.title !== b.node.attrs.title) tr.setNodeMarkup(tr.mapping.map(b.pos), undefined, { ...b.node.attrs, title: info.title });
	}
	const placed = new Set(blocks.map((b) => b.page));
	const missing = pages.blockEveryChild === false ? [] : pages.children(self).filter((k) => !placed.has(k.id));
	if (missing.length) tr.insert(tr.doc.content.size, missing.map((k) => state.schema.nodes.page.create({ page: k.id, title: k.title })));
	return tr.docChanged ? tr.setMeta(pageSyncKey, true).setMeta('addToHistory', false) : null;
}

class SyncView {
	private stop: (() => void) | null = null;
	private queued = false;
	private gone = false;
	constructor(private view: EditorView) {
		this.watch();
		this.later();
	}
	private watch() {
		const pages = servicesOf(this.view.state).pages;
		const self = pageOf(this.view.state);
		this.stop?.();
		this.stop = pages && self ? pages.watchChildren(self, () => this.later()) : null;
	}
	/** Follows the tree once the current change is done (never inside another dispatch). */
	private later() {
		if (this.queued) return;
		this.queued = true;
		queueMicrotask(() => {
			this.queued = false;
			if (this.gone) return;
			const tr = followTree(this.view.state);
			if (tr) this.view.dispatch(tr);
		});
	}
	update(view: EditorView, prev: EditorState) {
		// A page that came in (loadDoc, reloadDoc): nothing was deleted, so only follow.
		if (pageSyncKey.getState(view.state) !== pageSyncKey.getState(prev)) return this.later();
		if (view.state.doc === prev.doc) return;
		// No pages service (or no page): nothing to tell, so the documents aren't compared.
		const pages = servicesOf(view.state).pages;
		const self = pages && pageOf(view.state);
		if (!pages || !self || view.state.doc.eq(prev.doc)) return;
		report(pages, self, prev.doc, view.state.doc);
	}
	destroy() {
		this.gone = true;
		this.stop?.();
	}
}

export const pageSync = () =>
	new Plugin<object>({
		key: pageSyncKey,
		// A fresh token for each page that came in (`loadDoc`'s new state, `reloadDoc`), kept through every other change.
		state: { init: () => ({}), apply: (tr, token) => (tr.getMeta(RELOAD) ? {} : token) },
		appendTransaction(trs, before, state) {
			if (!trs.some((t) => t.docChanged) || trs.some((t) => t.getMeta(pageSyncKey) || t.getMeta(RELOAD))) return null;
			const pages = servicesOf(state).pages;
			const self = pageOf(state);
			return pages && self ? settleCopies(trs, before, state, pages, self) : null;
		},
		view: (view) => new SyncView(view),
	});
