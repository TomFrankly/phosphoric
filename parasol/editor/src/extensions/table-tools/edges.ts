/**
 * The + buttons on a table's edges: over a table, a strip down its right edge adds a
 * column and one along its bottom adds a row, each a target wider than its icon, the caret going
 * into the new cells. They're out of the tab order (the keyboard's way is Tab in the last cell, and
 * the row and column menus); their tooltips come from the table menu (`dress`), as the grips' do.
 * With the tools on, a table keeps room under it for the bottom strip (`pm-table-tools` on the page).
 */
import { Plugin, PluginKey, type PluginView } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { inStep } from '../../core/steps';
import { menuHostOf, tableAround } from '../table';
import { addColumnAtEnd, addRowAtEnd } from './commands';

const PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
/** The strip's thickness and its gap from the table. */
const STRIP = 16;
const GAP = 4;

class TableEdges implements PluginView {
	private host: HTMLElement;
	private right: HTMLButtonElement;
	private bottom: HTMLButtonElement;
	private tablePos: number | null = null;
	private dressed = false;
	private undress: Array<() => void> = [];

	constructor(private view: EditorView) {
		this.host = view.dom.parentElement!;
		this.right = this.button('column', 'Add column', addColumnAtEnd);
		this.bottom = this.button('row', 'Add row', addRowAtEnd);
		this.host.addEventListener('mousemove', this.move, { passive: true });
		this.host.addEventListener('mouseleave', this.hide);
	}

	private button(axis: 'row' | 'column', label: string, run: typeof addRowAtEnd): HTMLButtonElement {
		const b = document.createElement('button');
		b.type = 'button';
		b.className = `pm-table-add pm-table-add-${axis}`;
		b.tabIndex = -1;
		b.hidden = true;
		b.setAttribute('aria-label', label);
		b.dataset.testid = `table-add-${axis}`;
		b.innerHTML = PLUS;
		b.addEventListener('mousedown', (e) => e.preventDefault());
		b.addEventListener('click', () => {
			if (this.tablePos === null) return;
			const at = this.tablePos;
			inStep(label, () => run(at)(this.view.state, this.view.dispatch));
			this.view.focus();
		});
		this.host.append(b);
		return b;
	}

	update() {
		if (this.tablePos !== null && !this.right.hidden) this.place(this.tablePos);
	}

	destroy() {
		for (const u of this.undress.splice(0)) u();
		this.right.remove();
		this.bottom.remove();
		this.host.removeEventListener('mousemove', this.move);
		this.host.removeEventListener('mouseleave', this.hide);
	}

	private hide = () => {
		this.tablePos = null;
		this.right.hidden = this.bottom.hidden = true;
	};

	private move = (e: MouseEvent) => {
		if (!this.view.editable || this.host.classList.contains('pm-table-dragging')) return this.hide();
		const target = e.target instanceof Element ? e.target : null;
		if (target?.closest('.pm-table-add')) return;
		const box = target?.closest<HTMLElement>('.pm-table');
		if (!box || !this.view.dom.contains(box)) return this.hide();
		let pos: number;
		try {
			pos = this.view.posAtDOM(box, 0);
		} catch {
			return this.hide();
		}
		const at = tableAround(this.view.state.doc.resolve(Math.min(pos, this.view.state.doc.content.size)));
		if (!at) return this.hide();
		this.place(at.pos);
	};

	private place(tablePos: number) {
		const dom = this.view.nodeDOM(tablePos);
		const box = dom instanceof HTMLElement ? dom : null;
		const table = box?.querySelector('table');
		if (!box || !table) return this.hide();
		this.dress();
		this.tablePos = tablePos;
		const host = this.host.getBoundingClientRect();
		const t = table.getBoundingClientRect();
		const b = box.getBoundingClientRect();
		const right = Math.min(t.right, b.right);
		this.right.hidden = this.bottom.hidden = false;
		Object.assign(this.right.style, { left: `${right - host.left + GAP}px`, top: `${t.top - host.top}px`, width: `${STRIP}px`, height: `${t.height}px` });
		Object.assign(this.bottom.style, { left: `${t.left - host.left}px`, top: `${t.bottom - host.top + GAP}px`, width: `${right - t.left}px`, height: `${STRIP}px` });
	}

	/** Tooltips from the table menu once it's there. */
	private dress() {
		const menu = menuHostOf(this.view);
		if (this.dressed || !menu?.dress) return;
		this.dressed = true;
		for (const b of [this.right, this.bottom]) {
			const u = menu.dress(b);
			if (u) this.undress.push(u);
		}
	}
}

export const tableEdgesKey = new PluginKey('table-edges');

/** The + buttons on tables' right and bottom edges (views only), and the room kept for them. */
export const tableEdgesPlugin = (): Plugin =>
	new Plugin({ key: tableEdgesKey, view: (view) => new TableEdges(view), props: { attributes: { class: 'pm-table-tools' } } });
