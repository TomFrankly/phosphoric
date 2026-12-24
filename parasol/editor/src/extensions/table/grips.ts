/**
 * A table's row and column grips: over a cell, one grip sits on the table's left edge beside its
 * row and one on the top edge over its column. Clicking one selects the row or column and opens
 * its menu (menu.ts: the host's). The grips show only while a menu is connected.
 *
 * The grips are found from the cell under the pointer, placed on the table's edges, and kept
 * while the pointer is on them or their menu is open. The menu connects through menu.ts; the grip
 * is dressed by the menu (a tooltip) and marked open while its menu is.
 */
import type { Node, Slice } from 'prosemirror-model';
import { Plugin, PluginKey, type EditorState, type PluginView, type Transaction } from 'prosemirror-state';
import { TableMap } from 'prosemirror-tables';
import type { EditorView } from 'prosemirror-view';
import { axisSelection } from './commands';
import { menuHostOf, registerGrips, type TableAxis, type TableMenuHost } from './menu';
import { isCell } from './schema';

const ROW_SVG = '<svg viewBox="0 0 8 14" aria-hidden="true"><circle cx="2" cy="2" r="1"/><circle cx="6" cy="2" r="1"/><circle cx="2" cy="7" r="1"/><circle cx="6" cy="7" r="1"/><circle cx="2" cy="12" r="1"/><circle cx="6" cy="12" r="1"/></svg>';
const COL_SVG = '<svg viewBox="0 0 14 8" aria-hidden="true"><circle cx="2" cy="2" r="1"/><circle cx="7" cy="2" r="1"/><circle cx="12" cy="2" r="1"/><circle cx="2" cy="6" r="1"/><circle cx="7" cy="6" r="1"/><circle cx="12" cy="6" r="1"/></svg>';

type Hit = { tablePos: number; row: number; col: number; rows: number; cols: number; cell: HTMLElement; table: HTMLElement; box: HTMLElement };

class TableGrips implements PluginView {
	private host: HTMLElement;
	private rowGrip: HTMLButtonElement;
	private colGrip: HTMLButtonElement;
	private undress: Array<() => void> = [];
	private hit: Hit | null = null;
	/** A menu is open: the grips stay where they are. */
	private held: TableAxis | null = null;
	private pointer: { x: number; y: number } | null = null;
	/** A placing asked for by a change, done in the next frame. */
	private frame = 0;

	constructor(private view: EditorView) {
		this.host = view.dom.parentElement!;
		this.host.classList.add('pm-table-host');
		this.rowGrip = this.grip('row', 'Row options', ROW_SVG);
		this.colGrip = this.grip('column', 'Column options', COL_SVG);
		this.host.addEventListener('mousemove', this.move, { passive: true });
		this.host.addEventListener('mouseleave', this.leave);
		// A table scrolled sideways moves its cells out from under the grips.
		view.dom.addEventListener('scroll', this.rescroll, { capture: true, passive: true });
		registerGrips(view, { connected: (h) => this.connected(h), release: () => this.release() });
		this.connected(menuHostOf(view));
	}

	private grip(axis: TableAxis, label: string, svg: string): HTMLButtonElement {
		const b = document.createElement('button');
		b.type = 'button';
		b.className = `pm-table-grip pm-table-grip-${axis}`;
		b.tabIndex = -1;
		b.hidden = true;
		b.setAttribute('aria-label', label);
		b.setAttribute('aria-haspopup', 'menu');
		b.dataset.testid = `table-${axis}-grip`;
		b.innerHTML = svg;
		// The caret and the page's focus stay where they are.
		b.addEventListener('mousedown', (e) => e.preventDefault());
		b.addEventListener('click', () => this.open(axis));
		this.host.append(b);
		return b;
	}

	private connected(host: TableMenuHost | null) {
		for (const u of this.undress.splice(0)) u();
		if (host?.dress) for (const g of [this.rowGrip, this.colGrip]) {
			const u = host.dress(g);
			if (u) this.undress.push(u);
		}
		if (!host) this.hide();
	}

	update() {
		if (this.held) return;
		if (!this.pointer || !mayHaveTables(this.view.state)) return this.hide();
		// Under a resting pointer, once a frame and outside the keystroke: finding the cell
		// under it is a hit test, a layout read of the whole page.
		if (this.frame) return;
		this.frame = requestAnimationFrame(() => {
			this.frame = 0;
			if (this.view.isDestroyed || this.held) return;
			if (this.pointer && mayHaveTables(this.view.state)) this.placeAt(this.pointer.x, this.pointer.y);
			else this.hide();
		});
	}

	destroy() {
		cancelAnimationFrame(this.frame);
		for (const u of this.undress.splice(0)) u();
		this.rowGrip.remove();
		this.colGrip.remove();
		this.host.removeEventListener('mousemove', this.move);
		this.host.removeEventListener('mouseleave', this.leave);
		this.view.dom.removeEventListener('scroll', this.rescroll, { capture: true });
		registerGrips(this.view, null);
	}

	release() {
		this.held = null;
		this.rowGrip.classList.remove('is-open');
		this.colGrip.classList.remove('is-open');
		this.update();
	}

	private move = (e: MouseEvent) => {
		this.pointer = { x: e.clientX, y: e.clientY };
		// A grip being dragged (table-tools) stays where it is too.
		if (this.held || this.host.classList.contains('pm-table-dragging')) return;
		if (e.target instanceof Element && e.target.closest('.pm-table-grip')) return;
		// A page with no table has no cell to find.
		if (!mayHaveTables(this.view.state)) return this.hide();
		this.placeAt(e.clientX, e.clientY);
	};
	private leave = () => {
		this.pointer = null;
		if (!this.held) this.hide();
	};
	private rescroll = () => {
		if (!this.held) this.update();
	};

	private hide() {
		this.hit = null;
		if (!this.rowGrip.hidden) this.rowGrip.hidden = true;
		if (!this.colGrip.hidden) this.colGrip.hidden = true;
	}

	/** The cell under a point, with its table, row and column. */
	private cellAt(x: number, y: number): Hit | null {
		if (!this.view.editable || !menuHostOf(this.view)) return null;
		const el = document.elementFromPoint(x, y);
		const cell = el instanceof Element ? el.closest<HTMLElement>('td, th') : null;
		if (!cell || !this.view.dom.contains(cell)) return null;
		let pos: number;
		try {
			pos = this.view.posAtDOM(cell, 0);
		} catch {
			return null;
		}
		const $pos = this.view.state.doc.resolve(pos);
		for (let d = $pos.depth; d > 2; d--) {
			if (!isCell($pos.node(d))) continue;
			const table = $pos.node(d - 2);
			const tablePos = $pos.before(d - 2);
			const map = TableMap.get(table);
			const rect = map.findCell($pos.before(d) - tablePos - 1);
			const tableDom = cell.closest<HTMLElement>('table');
			const box = cell.closest<HTMLElement>('.pm-table');
			if (!tableDom || !box) return null;
			return { tablePos, row: rect.top, col: rect.left, rows: map.height, cols: map.width, cell, table: tableDom, box };
		}
		return null;
	}

	private placeAt(x: number, y: number) {
		const hit = this.cellAt(x, y);
		if (!hit) return this.hide();
		this.hit = hit;
		// What a drag of a grip moves (extensions/table-tools): the table, and the grip's row or column.
		this.rowGrip.dataset.tablePos = this.colGrip.dataset.tablePos = String(hit.tablePos);
		this.rowGrip.dataset.index = String(hit.row);
		this.colGrip.dataset.index = String(hit.col);
		const host = this.host.getBoundingClientRect();
		const cell = hit.cell.getBoundingClientRect();
		const row = (hit.cell.parentElement ?? hit.cell).getBoundingClientRect();
		const table = hit.table.getBoundingClientRect();
		const box = hit.box.getBoundingClientRect();
		// Every size read before anything is written, so placing them lays the page out once.
		const [rowW, rowH] = this.size(this.rowGrip, 12, 20);
		const [colW, colH] = this.size(this.colGrip, 20, 12);
		this.rowGrip.hidden = false;
		// Just inside the table's edge, so it never meets the block grip in the margin beside it.
		this.rowGrip.style.left = `${Math.round(Math.max(table.left, box.left) - host.left - rowW / 2 + 3)}px`;
		this.rowGrip.style.top = `${Math.round(row.top - host.top + row.height / 2 - rowH / 2)}px`;
		// The column grip only while its column is in sight in a table scrolled sideways.
		const middle = cell.left + cell.width / 2;
		this.colGrip.hidden = middle < box.left || middle > box.right;
		this.colGrip.style.left = `${Math.round(middle - host.left - colW / 2)}px`;
		this.colGrip.style.top = `${Math.round(table.top - host.top - colH / 2)}px`;
	}

	/** A grip's size, measured once it shows (editor-doc.css sets it); the fallback while it's hidden. */
	private sizes = new WeakMap<HTMLElement, [number, number]>();
	private size(grip: HTMLElement, w: number, h: number): [number, number] {
		const known = this.sizes.get(grip);
		if (known) return known;
		if (grip.hidden) return [w, h];
		const size: [number, number] = [grip.offsetWidth || w, grip.offsetHeight || h];
		if (grip.offsetWidth && grip.offsetHeight) this.sizes.set(grip, size);
		return size;
	}

	private open(axis: TableAxis) {
		const hit = this.hit;
		const host = menuHostOf(this.view);
		if (!hit || !host) return;
		const index = axis === 'row' ? hit.row : hit.col;
		const tr = axisSelection(this.view.state, hit.tablePos, axis, index);
		if (!tr) return;
		this.held = axis;
		const grip = axis === 'row' ? this.rowGrip : this.colGrip;
		grip.classList.add('is-open');
		this.view.dispatch(tr);
		host.open({ axis, index, count: axis === 'row' ? hit.rows : hit.cols, tablePos: hit.tablePos, anchor: grip });
	}
}

export const tableGripsKey = new PluginKey<boolean>('table-grips');

const holdsTable = (node: Node | { descendants: Node['descendants'] }): boolean => {
	let found = false;
	node.descendants((n) => {
		if (found || n.type.name === 'table') return !(found = true);
		return !n.isTextblock;
	});
	return found;
};

/** A change that may have brought a table in (its steps' inserted content holds one). */
const addsTable = (tr: Transaction) => tr.steps.some((step) => {
	const slice = (step as { slice?: Slice }).slice;
	return !!slice && holdsTable(slice.content);
});

/**
 * Whether the page may have a table: true from the first table in it until another page is
 * loaded (a table deleted leaves it true: the grips then look and find none, as they always did).
 */
const mayHaveTables = (state: EditorState) => tableGripsKey.getState(state) !== false;

/** The row and column grips. */
export const tableGripsPlugin = (): Plugin<boolean> =>
	new Plugin<boolean>({
		key: tableGripsKey,
		state: {
			init: (_, state) => holdsTable(state.doc),
			apply: (tr, had) => had || (tr.docChanged && addsTable(tr)),
		},
		view: (view) => new TableGrips(view),
	});
