/**
 * Database view blocks: a database shown inside a page, as Notion's inline databases and linked
 * views. The block holds only references, never rows: which database (`database`), its name when
 * the block last saw it (`title`, for the Markdown mirror and search), the tab a reader sees first
 * (`default`), and its tabs as child nodes (`database_tab`, one per saved view of that database, in
 * order, each with the view's id and its name when last seen).
 *
 * The tabs are child nodes, not one attribute holding a list, so two people who add a tab at the
 * same moment both keep theirs: a collaborative document merges two inserted children, where two
 * writes of one attribute keep only the last. Every change here is one step: adding a tab inserts
 * one child, removing one deletes one, the default is one attribute.
 *
 * A new block from the `/` menu starts `pending` (the layout asked for, or `link`): the app's view
 * of it asks which database, then fills it in with `setDatabase`.
 *
 * The block is drawn by the app (the editor knows nothing of databases): `databaseViews(component)`
 * in ui/database-view.svelte.ts mounts the app's component for it; without one it shows a quiet box
 * naming the database and its tabs. In the page preset, so every page's schema (a server's too)
 * reads and writes it. New for Flybase's tabbed views (fb-tabs).
 */
import type { Node, NodeSpec, Schema } from 'prosemirror-model';
import { NodeSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state';
import { insertBlock } from '../paragraph';
import type { Extension } from '../../core/extension';
import { databaseMarkdown } from './markdown';

export { databaseMarkdown, readDatabase, writeDatabase } from './markdown';
export { databaseViewPaste, type PastedDatabase, type ReadPastedDatabase } from './view-paste';

export const DATABASE = 'database';
export const DATABASE_TAB = 'database_tab';

/** What a new block asks for before it has a database: a layout for a new view, or `link` (pick views of an existing one). */
export type DatabasePending = '' | 'table' | 'board' | 'list' | 'gallery' | 'calendar' | 'link';

export type DatabaseAttrs = {
	/** The database's id; '' while the block still asks which. */
	database: string;
	/** The database's name when the block last saw it (for the Markdown mirror and search). */
	title: string;
	/** The tab a reader sees first: its view's id. */
	default: string;
	/** What a new block asks for before it has a database: a layout for a new view, or `link`; '' once it has one. */
	pending: DatabasePending;
};
export type DatabaseTab = { view: string; name: string };

const blockSpec: NodeSpec = {
	group: 'block',
	content: `${DATABASE_TAB}*`,
	// One unit to the caret, the selection and the clipboard: its tabs aren't typed into.
	atom: true,
	selectable: true,
	draggable: true,
	isolating: true,
	// Holds no text: the + line (insert-line) draws on its edges.
	holdsNoText: true,
	attrs: { database: { default: '' }, title: { default: '' }, default: { default: '' }, pending: { default: '' } },
	// Its plain text (pageText; search): the database's name and its tabs'.
	leafText: (node) => databaseLine(node),
	parseDOM: [
		{
			tag: 'div[data-database-block]',
			getAttrs: (dom) => {
				const el = dom as HTMLElement;
				return { database: el.getAttribute('data-database') ?? '', title: el.getAttribute('data-title') ?? '', default: el.getAttribute('data-default') ?? '', pending: el.getAttribute('data-pending') ?? '' };
			},
		},
	],
	toDOM: (node) => {
		const a = node.attrs as DatabaseAttrs;
		return ['div', { class: 'pm-database', 'data-database-block': '', 'data-database': a.database, 'data-title': a.title, 'data-default': a.default, ...(a.pending && { 'data-pending': a.pending }), contenteditable: 'false' }, 0];
	},
};

const tabSpec: NodeSpec = {
	atom: true,
	selectable: false,
	attrs: { view: { default: '' }, name: { default: '' } },
	leafText: (node) => String(node.attrs.name ?? ''),
	parseDOM: [{ tag: 'span[data-database-tab]', getAttrs: (dom) => ({ view: (dom as HTMLElement).getAttribute('data-view') ?? '', name: (dom as HTMLElement).textContent ?? '' }) }],
	toDOM: (node) => ['span', { class: 'pm-database-tab', 'data-database-tab': '', 'data-view': node.attrs.view }, String(node.attrs.name ?? '')],
};

/** The block's tabs, in order. */
export const tabsOf = (node: Node): DatabaseTab[] => {
	const out: DatabaseTab[] = [];
	node.forEach((t) => out.push({ view: String(t.attrs.view), name: String(t.attrs.name) }));
	return out;
};

/** "Tasks: Table, Board": the block as one readable line (search, a copy as plain text). */
export function databaseLine(node: Node): string {
	const a = node.attrs as DatabaseAttrs;
	const names = tabsOf(node)
		.map((t) => t.name)
		.filter(Boolean);
	const title = a.title || 'Database view';
	return names.length ? `${title}: ${names.join(', ')}` : title;
}

/** A new block: empty and waiting for a database (`pending`), or for one already chosen. */
export function makeDatabase(schema: Schema, attrs: Partial<DatabaseAttrs>, tabs: DatabaseTab[] = []): Node {
	return schema.nodes[DATABASE].create(attrs, tabs.map((t) => schema.nodes[DATABASE_TAB].create(t)));
}

const blockAt = (state: EditorState, pos: number): Node | null => {
	const node = state.doc.nodeAt(pos);
	return node?.type.name === DATABASE ? node : null;
};

/**
 * The block's database, chosen: its name, its tabs and the default tab, all in one step (the
 * block's pending ask is done). Used when a pending block's picker is answered.
 */
export function setDatabase(state: EditorState, pos: number, database: string, title: string, tabs: DatabaseTab[], dflt = tabs[0]?.view ?? ''): Transaction | null {
	const node = blockAt(state, pos);
	if (!node) return null;
	const made = makeDatabase(state.schema, { ...node.attrs, database, title, default: dflt, pending: '' }, tabs);
	const tr = state.tr.replaceWith(pos, pos + node.nodeSize, made);
	return tr.setSelection(NodeSelection.create(tr.doc, pos));
}

/** Adds a tab (after `after`'s tab, else last): one child inserted, so two people adding at once both keep theirs. */
export function addTab(state: EditorState, pos: number, tab: DatabaseTab, after?: string): Transaction | null {
	const node = blockAt(state, pos);
	if (!node) return null;
	if (tabsOf(node).some((t) => t.view === tab.view)) return null;
	let at = pos + 1 + node.content.size;
	if (after) {
		let offset = pos + 1;
		node.forEach((t, o) => {
			if (t.attrs.view === after) at = offset + o + t.nodeSize;
		});
	}
	return state.tr.insert(at, state.schema.nodes[DATABASE_TAB].create(tab));
}

/** Takes a tab out of the block (the view itself stays the database's). Its default moves to the first tab left. */
export function removeTab(state: EditorState, pos: number, view: string): Transaction | null {
	const node = blockAt(state, pos);
	if (!node) return null;
	let tr: Transaction | null = null;
	node.forEach((t, o) => {
		if (!tr && t.attrs.view === view) tr = state.tr.delete(pos + 1 + o, pos + 1 + o + t.nodeSize);
	});
	if (!tr) return null;
	const t = tr as Transaction;
	if (node.attrs.default === view) {
		const left = tabsOf(node).filter((x) => x.view !== view);
		t.setNodeAttribute(pos, 'default', left[0]?.view ?? '');
	}
	return t;
}

/** Moves a tab to `index` among the block's tabs. */
export function moveTab(state: EditorState, pos: number, view: string, index: number): Transaction | null {
	const node = blockAt(state, pos);
	if (!node) return null;
	const tabs = tabsOf(node);
	const from = tabs.findIndex((t) => t.view === view);
	if (from < 0) return null;
	const to = Math.max(0, Math.min(tabs.length - 1, index));
	if (to === from) return null;
	const [moved] = tabs.splice(from, 1);
	tabs.splice(to, 0, moved);
	const tr = state.tr.replaceWith(
		pos + 1,
		pos + 1 + node.content.size,
		tabs.map((t) => state.schema.nodes[DATABASE_TAB].create(t)),
	);
	return tr;
}

/** The tab readers see first ("Set as default"): one attribute. */
export function setDefaultTab(state: EditorState, pos: number, view: string): Transaction | null {
	const node = blockAt(state, pos);
	if (!node || node.attrs.default === view || !tabsOf(node).some((t) => t.view === view)) return null;
	return state.tr.setNodeAttribute(pos, 'default', view);
}

/**
 * The names the block keeps for the Markdown mirror and search, brought up to date with what the
 * app shows (a renamed database or view). Not an undo step of anyone's (`addToHistory` false).
 * Null when they already match.
 */
export function refreshNames(state: EditorState, pos: number, title: string, names: Record<string, string>): Transaction | null {
	const node = blockAt(state, pos);
	if (!node) return null;
	let tr: Transaction | null = null;
	const get = () => (tr ??= state.tr);
	if (title && node.attrs.title !== title) get().setNodeAttribute(pos, 'title', title);
	node.forEach((t, o) => {
		const now = names[String(t.attrs.view)];
		if (now && now !== t.attrs.name) get().setNodeAttribute(pos + 1 + o, 'name', now);
	});
	return tr ? (tr as Transaction).setMeta('addToHistory', false) : null;
}

/** Inserts a block waiting for a database: the `/` menu's Table view, Board view, … and Linked view. */
export const insertDatabase = (pending: DatabasePending): Command => insertBlock((schema) => makeDatabase(schema, { pending }));

export const database: Extension = {
	name: 'database',
	requires: ['paragraph'],
	markdown: databaseMarkdown,
	nodes: { [DATABASE]: blockSpec, [DATABASE_TAB]: tabSpec },
};
