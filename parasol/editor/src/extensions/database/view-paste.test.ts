// A pasted view of a database (an app's Copy link to view) becomes a database view block; a paste the
// app can't make one of is what it otherwise is (the link).
import { describe, expect, it, vi } from 'vitest';
import { pageEditorExtensions } from '../../presets/page-editor';
import { doc, editorWith, p, paste, press } from '../../testing';
import { writeMarkdown } from '../../markdown';
import { databaseViews } from '../../ui/database-view.svelte';
import { DATABASE, tabsOf } from '.';
import type { PastedDatabase, ReadPastedDatabase } from './view-paste';

const TYPE = 'application/x-test-view';
const LINK = 'http://localhost:5748/#/tasks/v9';

function editorReading(read: ReadPastedDatabase, start = doc(p('One.'), p('<>'), p('Two.'))) {
	const Comp = ((): void => {}) as never;
	return editorWith(start, { extensions: [...pageEditorExtensions, databaseViews(Comp, {}, { paste: read })] });
}
const blocks = (view: ReturnType<typeof editorReading>) => {
	const out: ReturnType<typeof tabsOf>[] = [];
	view.state.doc.descendants((n) => void (n.type.name === DATABASE && out.push(tabsOf(n))));
	return out;
};

describe('pasting a view of a database', () => {
	const made: PastedDatabase = { database: 'tasks', title: 'Tasks', tabs: [{ view: 'v9', name: 'Open by status' }] };

	it('makes a database view block of it, its one tab the app’s copy of the view, then tells the app it landed', () => {
		const landed = vi.fn();
		const view = editorReading((data) => (data.getData(TYPE) ? { ...made, made: landed } : null));
		paste(view, { [TYPE]: '{}', text: LINK, html: `<a href="${LINK}">Tasks › Open by status</a>` });
		expect(blocks(view)).toEqual([[{ view: 'v9', name: 'Open by status' }]]);
		const node = view.state.doc.child(1);
		expect(node.attrs).toMatchObject({ database: 'tasks', title: 'Tasks', default: 'v9', pending: '' });
		expect(landed).toHaveBeenCalledOnce();
		expect(writeMarkdown(view.state.doc)).toBe('One.\n\n::database[Tasks]{db="tasks" views="v9" tabs="Open by status" default="v9"}\n\nTwo.\n');
	});

	it('is the link when the app can’t make it a block (another workspace, a database that’s gone)', () => {
		const view = editorReading(() => null);
		paste(view, { [TYPE]: '{}', text: LINK, html: `<a href="${LINK}">Tasks › Open by status</a>` });
		expect(blocks(view)).toEqual([]);
		expect(view.state.doc.textContent).toContain('Tasks › Open by status');
		let href = '';
		view.state.doc.descendants((n) => void n.marks.forEach((m) => m.type.name === 'link' && (href = String(m.attrs.href))));
		expect(href).toBe(LINK);
	});

	it('is never asked in a code block: the link goes in as text', () => {
		const read = vi.fn(() => made);
		const view = editorWith(doc(p('x')), { extensions: [...pageEditorExtensions, databaseViews((() => {}) as never, {}, { paste: read })] });
		view.dispatch(view.state.tr.setBlockType(1, 1, view.state.schema.nodes.code_block));
		paste(view, { [TYPE]: '{}', text: LINK });
		expect(read).not.toHaveBeenCalled();
		expect(blocks(view)).toEqual([]);
		expect(view.state.doc.textContent).toContain(LINK);
	});

	it('is one undo step', () => {
		const view = editorReading(() => made);
		paste(view, { [TYPE]: '{}', text: LINK });
		expect(blocks(view)).toHaveLength(1);
		press(view, 'Mod-z');
		expect(blocks(view)).toEqual([]);
		expect(writeMarkdown(view.state.doc)).toBe('One.\n\nTwo.\n');
	});
});
