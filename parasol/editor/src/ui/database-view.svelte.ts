/**
 * How a database view block (extensions/database) is drawn: the app's own Svelte component, which
 * gets the block's references and the commands that change them, each one step. The editor knows
 * nothing of databases or views; `@parasolui/views` has a component that draws the tabs and the view
 * (`databaseBlocks`). Without a component, the block is the quiet box toDOM draws.
 *
 * The block is one unit to the editor (selected, moved, copied and deleted whole, from its handle
 * or with the caret beside it); a press, a key or a drag inside its drawn part (`[data-database-body]`)
 * is the component's own, never the editor's. A press on its edge selects it.
 *
 * `databaseViews(component, props)` is the extension: the node view, and the `/` menu's Table view,
 * Board view, List view, Gallery view and Linked view, each inserting a block that asks which
 * database. With `paste`, a pasted view of a database (an app's Copy link to view) becomes a block
 * too (extensions/database/view-paste.ts). New for Flybase's tabbed views (fb-tabs).
 */
import type { Node } from 'prosemirror-model';
import { NodeSelection, type Transaction } from 'prosemirror-state';
import type { EditorView, NodeView } from 'prosemirror-view';
import { mount, unmount, type Component } from 'svelte';
import type { Extension, SlashItem } from '../core/extension';
import { databaseViewPaste, type ReadPastedDatabase } from '../extensions/database';
import { addTab, DATABASE, insertDatabase, moveTab, refreshNames, removeTab, setDatabase, setDefaultTab, tabsOf, type DatabaseAttrs, type DatabasePending, type DatabaseTab } from '../extensions/database';

/** What an app's database block component gets. */
export type DatabaseBlockProps = DatabaseAttrs & {
	/** The block's tabs in order: each a saved view's id and its name when last seen. */
	tabs: DatabaseTab[];
	/** The block's id in the page (block-ids), for what's kept per block and per person (the tab you're on). */
	blockId: string;
	/** The block is selected in the page. */
	selected: boolean;
	/** The page can't change. */
	readOnly: boolean;
	/** Picks the database (a pending block's answer): its name, its tabs and the default, one step. */
	setDatabase: (database: string, title: string, tabs: DatabaseTab[], dflt?: string) => void;
	/** Adds a tab after the view `after`, or at the end; one step. */
	addTab: (tab: DatabaseTab, after?: string) => void;
	/** Removes the view's tab; one step. */
	removeTab: (view: string) => void;
	/** Moves the view's tab to `index`; one step. */
	moveTab: (view: string, index: number) => void;
	/** Makes the view's tab the one the block opens on, for everyone; one step. */
	setDefault: (view: string) => void;
	/** Brings the names kept for the Markdown mirror up to date (not an undo step). */
	refreshNames: (title: string, names: Record<string, string>) => void;
	/** Takes the block out of the page. */
	remove: () => void;
	/** Selects the block (its handle's job, for a component's own control). */
	select: () => void;
};

/** What a block press inside the component's own part is: the component's, never the editor's. */
const BODY = '[data-database-body]';

export class DatabaseBlockView implements NodeView {
	dom: HTMLElement;
	private props: DatabaseBlockProps;
	private drawn: ReturnType<typeof mount> | null = null;
	constructor(
		private node: Node,
		private view: EditorView,
		private getPos: () => number | undefined,
		component: Component<DatabaseBlockProps & Record<string, unknown>> | undefined,
		extra: Record<string, unknown> = {},
	) {
		this.dom = document.createElement('div');
		this.dom.className = 'pm-database';
		this.dom.setAttribute('contenteditable', 'false');
		this.dom.toggleAttribute('data-database-block', true);
		const run = (make: (pos: number) => Transaction | null) => {
			const pos = this.getPos();
			if (pos === undefined || !this.view.editable) return;
			const tr = make(pos);
			if (tr) this.view.dispatch(tr);
		};
		const state = () => this.view.state;
		this.props = $state({
			...this.attrsOf(node),
			selected: false,
			readOnly: !view.editable,
			setDatabase: (database, title, tabs, dflt) => run((p) => setDatabase(state(), p, database, title, tabs, dflt)),
			addTab: (tab, after) => run((p) => addTab(state(), p, tab, after)),
			removeTab: (v) => run((p) => removeTab(state(), p, v)),
			moveTab: (v, i) => run((p) => moveTab(state(), p, v, i)),
			setDefault: (v) => run((p) => setDefaultTab(state(), p, v)),
			refreshNames: (title, names) => run((p) => refreshNames(state(), p, title, names)),
			remove: () => run((p) => state().tr.delete(p, p + this.node.nodeSize)),
			select: () => run((p) => state().tr.setSelection(NodeSelection.create(state().doc, p))),
		});
		if (component) {
			this.dom.toggleAttribute('data-drawn', true);
			this.drawn = mount(component, { target: this.dom, props: new Proxy(this.props, { get: (t, k) => (k in t ? t[k as keyof typeof t] : extra[k as string]), has: (t, k) => k in t || k in extra }) as DatabaseBlockProps & Record<string, unknown> });
		} else this.placeholder();
	}
	private attrsOf(node: Node) {
		const a = node.attrs as DatabaseAttrs & { id?: string };
		return { database: a.database, title: a.title, default: a.default, pending: a.pending, tabs: tabsOf(node), blockId: String(a.id ?? '') };
	}
	private placeholder() {
		const a = this.node.attrs as DatabaseAttrs;
		const names = tabsOf(this.node).map((t) => t.name);
		const part = (cls: string, text: string) => Object.assign(document.createElement('span'), { className: cls, textContent: text });
		this.dom.replaceChildren(part('pm-database-name', a.title || 'Database view'), ...(names.length ? [part('pm-database-tabs', names.join(', '))] : []));
	}
	update(node: Node) {
		if (node.type !== this.node.type) return false;
		this.node = node;
		const next = this.attrsOf(node);
		const p = this.props as Record<string, unknown>;
		for (const [k, v] of Object.entries(next)) {
			if (k === 'tabs' ? JSON.stringify(v) !== JSON.stringify(p.tabs) : p[k] !== v) p[k] = v;
		}
		if (this.props.readOnly !== !this.view.editable) this.props.readOnly = !this.view.editable;
		if (!this.drawn) this.placeholder();
		return true;
	}
	selectNode() {
		this.dom.classList.add('ProseMirror-selectednode');
		this.props.selected = true;
	}
	deselectNode() {
		this.dom.classList.remove('ProseMirror-selectednode');
		this.props.selected = false;
	}
	stopEvent(event: Event) {
		const t = event.target instanceof Element ? event.target : null;
		if (!t || !this.dom.contains(t)) return false;
		// A block being dragged in the editor (from its handle) can still be dropped over this one.
		if ((event.type === 'dragover' || event.type === 'drop' || event.type === 'dragenter') && this.view.dragging) return false;
		return !!t.closest(BODY);
	}
	ignoreMutation() {
		return true;
	}
	destroy() {
		if (this.drawn) void unmount(this.drawn);
		this.drawn = null;
	}
}

/** The `/` menu's rows: a new view of a database (it asks which), or a linked view of one. */
export const databaseSlashItems = (): SlashItem[] => {
	const row = (id: string, label: string, icon: string, words: string, pending: DatabasePending, aliases?: string[]): SlashItem => ({ id: `database-${id}`, group: 'Database', icon, label, hint: '', words, run: insertDatabase(pending), ...(aliases && { aliases }) });
	return [
		row('table', 'Table view', 'lucide:table-2', 'table view database inline grid spreadsheet', 'table', ['database', 'inline database']),
		row('board', 'Board view', 'lucide:square-kanban', 'board view kanban database', 'board', ['board', 'kanban']),
		row('list', 'List view', 'lucide:layout-list', 'list view database', 'list'),
		row('gallery', 'Gallery view', 'lucide:layout-grid', 'gallery view cards database', 'gallery', ['gallery']),
		row('link', 'Linked view of database', 'lucide:arrow-up-right', 'linked view of database existing link', 'link', ['linked', 'linked view']),
	];
};

/**
 * Draws each database view block with `component`, which gets `props` (an app's host: its
 * databases, views and sources) beside the block's own. With the `/` menu's database rows.
 */
export function databaseViews<P extends Record<string, unknown>>(component: Component<DatabaseBlockProps & P>, props: P, { slash = true, paste }: { slash?: boolean; paste?: ReadPastedDatabase } = {}): Extension {
	return {
		name: 'database-views',
		requires: ['database'],
		nodeViews: () => ({
			[DATABASE]: (node, view, getPos) => new DatabaseBlockView(node, view, getPos, component as unknown as Component<DatabaseBlockProps & Record<string, unknown>>, props),
		}),
		...(slash && { slashItems: () => databaseSlashItems() }),
		...(paste && { paste: () => [databaseViewPaste(paste)] }),
	};
}
