/**
 * The resize handle between two columns: a thin bar that shows in the gap under the
 * pointer; drag it and the two columns beside it change width live (their style only, see
 * view.ts), snapping to halves and thirds of the list, never narrower than MIN_PX. Releasing
 * lands the widths as one undo step ("Resize columns"); Escape puts them back. No handle while the
 * columns are stacked (a narrow screen) or the page is read-only.
 */
import { Plugin, PluginKey, type PluginView } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { setWidths } from './commands';
import { widthsOf } from './model';
import { resizeAt } from './widths';

export const columnsResizeKey = new PluginKey('columns-resize');

/** The least a column may be dragged to, and how near (px) a half or a third pulls the boundary. */
const MIN_PX = 64;
const SNAP_PX = 10;
/** How far either side of the gap's middle the handle catches the pointer. */
const HIT = 8;
const RESIZING = 'pm-resizing-columns';

type Gap = { list: HTMLElement; cols: HTMLElement[]; i: number };
type Drag = Gap & { pos: number; start: number[]; widths: number[] };

/** The column lists' columns as drawn: direct children with the column class. */
const columnsOf = (list: HTMLElement) => [...list.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.classList.contains('pm-column'));

/** True when the columns sit side by side (not stacked on a narrow screen). */
const sideBySide = (cols: HTMLElement[]) => cols.length > 1 && cols[1].getBoundingClientRect().left > cols[0].getBoundingClientRect().left;

class ColumnsResize implements PluginView {
	private handle: HTMLDivElement;
	private host: HTMLElement;
	private gap: Gap | null = null;
	private drag: Drag | null = null;

	constructor(private view: EditorView) {
		this.host = view.dom.parentElement!;
		this.host.classList.add('pm-columns-host');
		this.handle = document.createElement('div');
		this.handle.className = 'pm-column-resize';
		this.handle.hidden = true;
		this.handle.dataset.testid = 'column-resize';
		this.handle.setAttribute('role', 'separator');
		this.handle.setAttribute('aria-orientation', 'vertical');
		this.handle.setAttribute('aria-label', 'Resize columns');
		this.host.append(this.handle);
		this.handle.addEventListener('mousedown', this.down);
		document.addEventListener('mousemove', this.move, { passive: true });
	}

	update() {
		if (!this.drag) this.place();
	}

	destroy() {
		this.stop(false);
		this.handle.remove();
		this.host.classList.remove('pm-columns-host');
		document.removeEventListener('mousemove', this.move);
	}

	/** The gap under the pointer: a list's, between columns `i` and `i + 1`. */
	private gapAt(x: number, y: number): Gap | null {
		if (!this.view.editable) return null;
		for (const list of this.view.dom.querySelectorAll<HTMLElement>('.pm-columns')) {
			const r = list.getBoundingClientRect();
			if (y < r.top || y > r.bottom || x < r.left || x > r.right) continue;
			const cols = columnsOf(list);
			if (!sideBySide(cols)) continue;
			for (let i = 0; i + 1 < cols.length; i++) {
				const mid = (cols[i].getBoundingClientRect().right + cols[i + 1].getBoundingClientRect().left) / 2;
				if (Math.abs(x - mid) <= HIT) return { list, cols, i };
			}
		}
		return null;
	}

	private move = (e: MouseEvent) => {
		if (this.drag) return this.resize(e.clientX);
		if (e.buttons) return;
		const gap = this.gapAt(e.clientX, e.clientY);
		if (gap?.list === this.gap?.list && gap?.i === this.gap?.i) return;
		this.gap = gap;
		this.place();
	};

	/** The handle in the middle of its gap, as tall as the list. */
	private place() {
		const gap = this.gap;
		if (!gap || !gap.list.isConnected || !this.view.editable) {
			this.handle.hidden = true;
			this.gap = null;
			return;
		}
		const box = this.host.getBoundingClientRect();
		const r = gap.list.getBoundingClientRect();
		const mid = (gap.cols[gap.i].getBoundingClientRect().right + gap.cols[gap.i + 1].getBoundingClientRect().left) / 2;
		this.handle.hidden = false;
		this.handle.style.left = `${Math.round(mid - box.left - HIT)}px`;
		this.handle.style.top = `${Math.round(r.top - box.top)}px`;
		this.handle.style.width = `${HIT * 2}px`;
		this.handle.style.height = `${Math.round(r.height)}px`;
	}

	private down = (e: MouseEvent) => {
		const gap = this.gap;
		if (e.button !== 0 || !gap) return;
		e.preventDefault();
		const pos = this.view.posAtDOM(gap.list, 0) - 1;
		const node = this.view.state.doc.nodeAt(pos);
		if (!node) return;
		const start = widthsOf(node);
		this.drag = { ...gap, pos, start, widths: start };
		this.handle.classList.add('is-dragging');
		document.body.classList.add(RESIZING);
		document.addEventListener('mouseup', this.up);
		window.addEventListener('keydown', this.key, true);
	};

	/** The boundary follows the pointer; the two columns' widths change live. */
	private resize(x: number) {
		const d = this.drag!;
		const r = d.list.getBoundingClientRect();
		const gap = parseFloat(getComputedStyle(d.list).columnGap) || 0;
		const px = r.width - gap * (d.cols.length - 1);
		const at = (x - r.left - gap * d.i - gap / 2) / px;
		d.widths = resizeAt(d.start, d.i, at, { px, minPx: MIN_PX, snapPx: SNAP_PX });
		d.cols.forEach((c, k) => (c.style.flexGrow = String(d.widths[k])));
		this.place();
	}

	private up = () => this.stop(true);

	private key = (e: KeyboardEvent) => {
		if (e.key !== 'Escape') return;
		e.preventDefault();
		e.stopPropagation();
		this.stop(false);
	};

	/** Ends a drag: lands the widths (one undo step), or puts the old ones back. */
	private stop(land: boolean) {
		const d = this.drag;
		if (!d) return;
		this.drag = null;
		this.handle.classList.remove('is-dragging');
		document.body.classList.remove(RESIZING);
		document.removeEventListener('mouseup', this.up);
		window.removeEventListener('keydown', this.key, true);
		const tr = land && !this.view.isDestroyed ? setWidths(this.view.state, d.pos, d.widths) : null;
		if (tr) this.view.dispatch(tr);
		else d.cols.forEach((c, k) => (c.style.flexGrow = String(d.start[k])));
		this.place();
	}
}

/** The resize handle's plugin (a view only). */
export const columnsResizePlugin = () => new Plugin({ key: columnsResizeKey, view: (view) => new ColumnsResize(view) });
