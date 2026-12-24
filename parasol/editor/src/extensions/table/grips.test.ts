/**
 * The table grips' cost while typing: a page with no table never hit-tests the pointer,
 * and on a page with one the pointer's cell is looked for once a frame, not inside the keystroke.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { doc, editorWith, p, table, td, th, tr, type } from '../../testing';
import { connectTableMenu } from './menu';

let frames: FrameRequestCallback[] = [];
let hits: ReturnType<typeof vi.fn>;

beforeEach(() => {
	frames = [];
	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
	vi.stubGlobal('cancelAnimationFrame', () => {});
	hits = vi.fn(() => null);
	(document as unknown as { elementFromPoint: unknown }).elementFromPoint = hits;
});
afterEach(() => {
	vi.unstubAllGlobals();
	delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint;
});

const opened = (tagged: Parameters<typeof editorWith>[0]) => {
	const view = editorWith(tagged);
	connectTableMenu(view, { open() {} });
	view.dom.parentElement!.dispatchEvent(new MouseEvent('mousemove', { clientX: 10, clientY: 10, bubbles: true }));
	return view;
};
const flush = () => frames.splice(0).forEach((f) => f(0));

describe('table grips while typing', () => {
	it('never look for a cell on a page with no table', () => {
		const view = opened(doc(p('One<a>'), p('Two')));
		flush();
		hits.mockClear();
		type(view, 'abc');
		flush();
		expect(hits).not.toHaveBeenCalled();
	});

	it('look for the cell under the pointer once a frame, after the keystroke, when the page has a table', () => {
		const view = opened(doc(p('One<a>'), table(tr(th('A'), th('B')), tr(td('1'), td('2')))));
		expect(hits).toHaveBeenCalledTimes(1);
		hits.mockClear();
		type(view, 'abc');
		expect(hits).not.toHaveBeenCalled();
		flush();
		expect(hits).toHaveBeenCalledTimes(1);
	});

	it('start looking once a table is added', () => {
		const view = opened(doc(p('One<a>')));
		expect(hits).not.toHaveBeenCalled();
		const t = view.state.schema.nodes;
		const grid = t.table.create(null, [t.table_row.create(null, [t.table_cell.createAndFill()!])]);
		view.dispatch(view.state.tr.insert(view.state.doc.content.size, grid));
		flush();
		expect(hits).toHaveBeenCalledTimes(1);
	});
});
