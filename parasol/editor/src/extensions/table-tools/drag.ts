/**
 * Dragging a row or column by its grip (extensions/table/grips.ts): past a few
 * pixels the grip's row or column is selected, a line shows where it will go, and letting go moves
 * it there (one undo step); a press without a drag still opens the grip's menu. Escape cancels.
 * The grip carries its table and index (`data-table-pos`, `data-index`).
 */
import { Plugin, PluginKey, type PluginView } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { inStep } from '../../core/steps';
import { axisSelection, type TableAxis } from '../table';
import { moveTo } from './commands';

/** How far the pointer goes before a press on a grip is a drag. */
const THRESHOLD = 4;

type Drag = { axis: TableAxis; tablePos: number; from: number; x: number; y: number; started: boolean; to: number };

/** The row (or column) boxes of a table's DOM, in order. */
function boxesOf(table: HTMLTableElement, axis: TableAxis): DOMRect[] {
	if (axis === 'row') return [...table.rows].map((r) => r.getBoundingClientRect());
	return [...(table.rows[0]?.cells ?? [])].map((c) => c.getBoundingClientRect());
}

/** Where a row (or column) dragged from `from` lands for a pointer at `at`: its new index, and where the line goes. */
export function dropAt(boxes: readonly { start: number; end: number }[], from: number, at: number): { to: number; slot: number } {
	let slot = 0;
	while (slot < boxes.length && at > (boxes[slot].start + boxes[slot].end) / 2) slot++;
	return { to: slot > from ? slot - 1 : slot, slot };
}

class TableDrag implements PluginView {
	private host: HTMLElement;
	private line: HTMLElement;
	private drag: Drag | null = null;
	private swallowClick = false;

	constructor(private view: EditorView) {
		this.host = view.dom.parentElement!;
		this.line = document.createElement('div');
		this.line.className = 'pm-table-drop-line';
		this.line.hidden = true;
		this.host.append(this.line);
		this.host.addEventListener('pointerdown', this.down, true);
		// A drag that ended isn't a click on the grip: its menu stays shut.
		this.host.addEventListener('click', this.click, true);
	}

	destroy() {
		this.end();
		this.line.remove();
		this.host.removeEventListener('pointerdown', this.down, true);
		this.host.removeEventListener('click', this.click, true);
	}

	private tableDom(tablePos: number): HTMLTableElement | null {
		const dom = this.view.nodeDOM(tablePos);
		return dom instanceof HTMLElement ? (dom.tagName === 'TABLE' ? (dom as HTMLTableElement) : dom.querySelector('table')) : null;
	}

	private down = (e: PointerEvent) => {
		const grip = e.target instanceof Element ? e.target.closest<HTMLElement>('.pm-table-grip') : null;
		if (!grip || e.button !== 0 || !this.view.editable || grip.dataset.tablePos === undefined) return;
		const axis: TableAxis = grip.classList.contains('pm-table-grip-row') ? 'row' : 'column';
		const from = Number(grip.dataset.index);
		this.drag = { axis, tablePos: Number(grip.dataset.tablePos), from, x: e.clientX, y: e.clientY, started: false, to: from };
		window.addEventListener('pointermove', this.move);
		window.addEventListener('pointerup', this.up);
		window.addEventListener('keydown', this.key, true);
	};

	private move = (e: PointerEvent) => {
		const d = this.drag;
		if (!d) return;
		if (!d.started) {
			if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < THRESHOLD) return;
			const tr = axisSelection(this.view.state, d.tablePos, d.axis, d.from);
			if (!tr) return this.end();
			d.started = true;
			this.host.classList.add('pm-table-dragging');
			this.view.dispatch(tr);
		}
		const table = this.tableDom(d.tablePos);
		if (!table) return;
		const boxes = boxesOf(table, d.axis);
		if (!boxes.length) return;
		const spans = boxes.map((b) => (d.axis === 'row' ? { start: b.top, end: b.bottom } : { start: b.left, end: b.right }));
		const { to, slot } = dropAt(spans, d.from, d.axis === 'row' ? e.clientY : e.clientX);
		d.to = to;
		const host = this.host.getBoundingClientRect();
		const t = table.getBoundingClientRect();
		const edge = slot < spans.length ? spans[slot].start : spans[spans.length - 1].end;
		this.line.hidden = to === d.from;
		this.line.dataset.axis = d.axis;
		if (d.axis === 'row') Object.assign(this.line.style, { left: `${t.left - host.left}px`, top: `${edge - host.top - 1}px`, width: `${t.width}px`, height: '' });
		else Object.assign(this.line.style, { left: `${edge - host.left - 1}px`, top: `${t.top - host.top}px`, height: `${t.height}px`, width: '' });
	};

	private up = () => {
		const d = this.drag;
		this.end();
		if (!d?.started) return;
		this.swallowClick = true;
		setTimeout(() => (this.swallowClick = false));
		if (d.to !== d.from) inStep(d.axis === 'row' ? 'Move row' : 'Move column', () => moveTo(d.tablePos, d.axis, d.from, d.to)(this.view.state, this.view.dispatch));
		this.view.focus();
	};

	private key = (e: KeyboardEvent) => {
		if (e.key !== 'Escape' || !this.drag) return;
		e.preventDefault();
		e.stopPropagation();
		const started = this.drag.started;
		this.end();
		if (started) this.swallowClick = true;
	};

	private click = (e: MouseEvent) => {
		if (!this.swallowClick) return;
		this.swallowClick = false;
		e.preventDefault();
		e.stopPropagation();
	};

	private end() {
		this.drag = null;
		this.line.hidden = true;
		this.host.classList.remove('pm-table-dragging');
		window.removeEventListener('pointermove', this.move);
		window.removeEventListener('pointerup', this.up);
		window.removeEventListener('keydown', this.key, true);
	}
}

export const tableDragKey = new PluginKey('table-drag');

/** Drags rows and columns by their grips (views only). */
export const tableDragPlugin = (): Plugin => new Plugin({ key: tableDragKey, view: (view) => new TableDrag(view) });
