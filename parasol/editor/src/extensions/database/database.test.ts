// Database view blocks (fb-tabs): an atom that holds references only (a database, its tabs as
// child nodes, the default tab), one Markdown line, one line of plain text, and commands that are
// each one step.
import { describe, expect, it } from 'vitest';
import { EditorState, NodeSelection, TextSelection } from 'prosemirror-state';
import { moveBlocks } from '../block-commands';
import { slashItemsOf } from '../../core/runtime';
import { fromMarkdown, writeMarkdown } from '../../markdown';
import { readDoc, docJSON } from '../../model/read';
import { pageText } from '../../model/text';
import { pageEditorExtensions } from '../../presets/page-editor';
import { schema } from '../../presets/page';
import { doc, editorWith, p, press, withoutIds } from '../../testing';
import { DatabaseBlockView, databaseViews, type DatabaseBlockProps } from '../../ui/database-view.svelte';
import { addTab, DATABASE, databaseLine, makeDatabase, moveTab, refreshNames, removeTab, setDatabase, setDefaultTab, tabsOf } from '.';
import { readDatabase, writeDatabase } from './markdown';

const LINE = '::database[Tasks]{db="tasks" views="v1 v2" tabs="Table | By status" default="v2"}';
const block = () =>
	makeDatabase(schema, { database: 'tasks', title: 'Tasks', default: 'v2' }, [
		{ view: 'v1', name: 'Table' },
		{ view: 'v2', name: 'By status' },
	]);
const stateWith = (...blocks: ReturnType<typeof block>[]) => EditorState.create({ schema, doc: schema.node('doc', null, [schema.nodes.paragraph.create(null, schema.text('One.')), ...blocks, schema.nodes.paragraph.create(null, schema.text('Two.'))]) });
const posOf = (s: EditorState) => {
	let at = -1;
	s.doc.forEach((n, pos) => void (at < 0 && n.type.name === DATABASE && (at = pos)));
	return at;
};

describe('the database view block', () => {
	it('is in the page schema: an atom block with tabs as its children', () => {
		const node = block();
		expect(schema.nodes[DATABASE]).toBeDefined();
		expect([node.isAtom, node.isLeaf, node.isBlock, node.type.spec.selectable, node.type.spec.draggable]).toEqual([true, false, true, true, true]);
		expect(tabsOf(node)).toEqual([
			{ view: 'v1', name: 'Table' },
			{ view: 'v2', name: 'By status' },
		]);
		expect(NodeSelection.isSelectable(node)).toBe(true);
	});

	it('holds references only: its JSON has ids and names, never rows', () => {
		const json = block().toJSON();
		expect(withoutIds(json)).toEqual({
			type: 'database',
			attrs: expect.objectContaining({ database: 'tasks', title: 'Tasks', default: 'v2', pending: '' }),
			content: [
				{ type: 'database_tab', attrs: { view: 'v1', name: 'Table' } },
				{ type: 'database_tab', attrs: { view: 'v2', name: 'By status' } },
			],
		});
	});

	it('reads back from saved JSON as it was', () => {
		const saved = docJSON(stateWith(block()).doc);
		const read = readDoc(schema, saved);
		expect(read.readOnly).toBe(false);
		const node = read.doc.child(1);
		expect(node.type.name).toBe(DATABASE);
		expect({ ...node.attrs, id: undefined }).toMatchObject({ database: 'tasks', title: 'Tasks', default: 'v2', pending: '' });
		expect(tabsOf(node)).toEqual(tabsOf(block()));
	});

	it('is one Markdown line naming the database and its tabs, read back the same', () => {
		const md = writeMarkdown(stateWith(block()).doc);
		expect(md).toBe(`One.\n\n${LINE}\n\nTwo.\n`);
		const back = fromMarkdown(md, schema);
		expect(back.child(1).type.name).toBe(DATABASE);
		expect(writeMarkdown(back)).toBe(md);
		expect(tabsOf(back.child(1))).toEqual(tabsOf(block()));
		expect(readDatabase('::database{pending="board"}')).toEqual({ attrs: { database: '', title: '', default: '', pending: 'board' }, tabs: [] });
		expect(writeDatabase(makeDatabase(schema, { pending: 'board' }))).toBe('::database{pending="board"}');
		expect(readDatabase('::youtube[x]')).toBeNull();
	});

	it('is one line of plain text: the database and its tabs', () => {
		expect(databaseLine(block())).toBe('Tasks: Table, By status');
		expect(pageText(stateWith(block()).doc)).toBe('One.\nTasks: Table, By status\nTwo.');
		expect(databaseLine(makeDatabase(schema, { pending: 'table' }))).toBe('Database view');
	});

	it('gives the same plain text as textBetween for a page without one', () => {
		const md = '# Title\n\nSome **bold** text.\n\n- a\n- b\n\n---\n\n> quote\n';
		const d = fromMarkdown(md, schema);
		expect(pageText(d)).toBe(d.textBetween(0, d.content.size, '\n', (leaf) => leaf.type.spec.leafText?.(leaf) ?? ''));
	});
});

describe('its commands, each one step', () => {
	it('adds a tab at the end or after another, once', () => {
		const s = stateWith(block());
		const at = posOf(s);
		const tr = addTab(s, at, { view: 'v3', name: 'Board' })!;
		expect(tr.steps).toHaveLength(1);
		expect(tabsOf(tr.doc.nodeAt(at)!).map((t) => t.view)).toEqual(['v1', 'v2', 'v3']);
		const after = addTab(s, at, { view: 'v3', name: 'Board' }, 'v1')!;
		expect(tabsOf(after.doc.nodeAt(at)!).map((t) => t.view)).toEqual(['v1', 'v3', 'v2']);
		expect(addTab(s, at, { view: 'v1', name: 'Again' })).toBeNull();
		expect(addTab(s, 0, { view: 'v9', name: 'Not a block' })).toBeNull();
	});

	it('removes a tab, moving the default to the first left', () => {
		const s = stateWith(block());
		const at = posOf(s);
		const tr = removeTab(s, at, 'v2')!;
		const node = tr.doc.nodeAt(at)!;
		expect(tabsOf(node).map((t) => t.view)).toEqual(['v1']);
		expect(node.attrs.default).toBe('v1');
		expect(removeTab(s, at, 'nope')).toBeNull();
	});

	it('moves a tab, and sets the default only to one of its tabs', () => {
		const s = stateWith(block());
		const at = posOf(s);
		expect(tabsOf(moveTab(s, at, 'v2', 0)!.doc.nodeAt(at)!).map((t) => t.view)).toEqual(['v2', 'v1']);
		expect(moveTab(s, at, 'v2', 1)).toBeNull();
		const d = setDefaultTab(s, at, 'v1')!;
		expect(d.steps).toHaveLength(1);
		expect(d.doc.nodeAt(at)!.attrs.default).toBe('v1');
		expect(setDefaultTab(s, at, 'v2')).toBeNull();
		expect(setDefaultTab(s, at, 'v9')).toBeNull();
	});

	it('answers a pending block with its database, tabs and default at once', () => {
		const s = stateWith(makeDatabase(schema, { pending: 'board' }));
		const at = posOf(s);
		const tr = setDatabase(s, at, 'tasks', 'Tasks', [{ view: 'b1', name: 'Board' }])!;
		const node = tr.doc.nodeAt(at)!;
		expect(node.attrs).toMatchObject({ database: 'tasks', title: 'Tasks', default: 'b1', pending: '' });
		expect(tr.selection instanceof NodeSelection).toBe(true);
	});

	it('refreshes the names it keeps without an undo step, and does nothing when they match', () => {
		const s = stateWith(block());
		const at = posOf(s);
		const tr = refreshNames(s, at, 'Work', { v1: 'All tasks', v2: 'By status' })!;
		expect(tr.getMeta('addToHistory')).toBe(false);
		expect(databaseLine(tr.doc.nodeAt(at)!)).toBe('Work: All tasks, By status');
		expect(refreshNames(s, at, 'Tasks', { v1: 'Table' })).toBeNull();
	});
});

describe('in the editor', () => {
	const editorOn = (props: Record<string, unknown> = {}) => {
		let got: DatabaseBlockProps | undefined;
		const Comp = ((_anchor: unknown, p: DatabaseBlockProps): void => void (got = p)) as never;
		const view = editorWith(doc(p('x')), { extensions: [...pageEditorExtensions, databaseViews(Comp, props)] });
		view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, stateWith(block()).doc.content));
		return { view, props: () => got! };
	};

	it('draws the app’s component with the block’s references and the app’s props', () => {
		const { view, props } = editorOn({ host: 'mine' });
		const dom = view.dom.querySelector<HTMLElement>('.pm-database')!;
		expect(dom.getAttribute('contenteditable')).toBe('false');
		expect(dom.hasAttribute('data-drawn')).toBe(true);
		expect(props()).toMatchObject({ database: 'tasks', title: 'Tasks', default: 'v2', readOnly: false, selected: false });
		expect((props() as unknown as { host: string }).host).toBe('mine');
		props().addTab({ view: 'v3', name: 'Board' });
		expect(tabsOf(view.state.doc.nodeAt(posOf(view.state))!).map((t) => t.view)).toEqual(['v1', 'v2', 'v3']);
		expect(props().tabs.map((t) => t.view)).toEqual(['v1', 'v2', 'v3']);
		props().setDefault('v3');
		expect(props().default).toBe('v3');
	});

	it('is selected, moved and deleted whole, as other atom blocks', () => {
		const { view } = editorOn();
		const at = posOf(view.state);
		view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, at)));
		expect(moveBlocks('down', [at])(view.state, view.dispatch)).toBe(true);
		expect(view.state.doc.child(2).type.name).toBe(DATABASE);
		view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, posOf(view.state))));
		press(view, 'Backspace');
		expect(posOf(view.state)).toBe(-1);
		expect(writeMarkdown(view.state.doc)).toBe('One.\n\nTwo.\n');
	});

	it('is selected by the arrow keys from above and below, and Backspace or Delete then removes it (as the divider)', () => {
		const caretIn = (view: ReturnType<typeof editorOn>['view'], which: 'first' | 'last') => {
			const pos = which === 'first' ? 1 + 'One.'.length : view.state.doc.content.size - 1 - 'Two.'.length;
			view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos)));
		};
		for (const [from, key] of [['first', 'ArrowDown'], ['last', 'ArrowUp']] as const) {
			const { view } = editorOn();
			caretIn(view, from);
			press(view, key);
			expect(view.state.selection).toBeInstanceOf(NodeSelection);
			expect((view.state.selection as NodeSelection).node.type.name).toBe(DATABASE);
		}
		for (const key of ['Backspace', 'Delete']) {
			const { view } = editorOn();
			view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, posOf(view.state))));
			press(view, key);
			expect(writeMarkdown(view.state.doc)).toBe('One.\n\nTwo.\n');
		}
	});

	it('a press on its own part (the view) is the component’s; one on its edge is the editor’s (selects it)', () => {
		const { view } = editorOn();
		const at = posOf(view.state);
		const nv = new DatabaseBlockView(view.state.doc.nodeAt(at)!, view, () => at, undefined);
		const body = nv.dom.appendChild(Object.assign(document.createElement('div'), { innerHTML: '<button>x</button>' }));
		body.setAttribute('data-database-body', '');
		const edge = nv.dom.appendChild(document.createElement('div'));
		const stop = (target: Element) => {
			const e = new MouseEvent('mousedown', { bubbles: true });
			Object.defineProperty(e, 'target', { value: target });
			return nv.stopEvent(e);
		};
		expect(stop(body.querySelector('button')!)).toBe(true);
		expect(stop(edge)).toBe(false);
		nv.destroy();
	});

	it('offers the / menu’s database rows only with the app’s component', () => {
		const { view } = editorOn();
		const ids = slashItemsOf(view.state).map((i) => i.id).filter((id) => id.startsWith('database-'));
		expect(ids).toEqual(['database-table', 'database-board', 'database-list', 'database-gallery', 'database-link']);
		const plain = editorWith(doc(p('x')), { extensions: pageEditorExtensions });
		expect(slashItemsOf(plain.state).some((i) => i.id.startsWith('database-'))).toBe(false);
	});

	it('inserts a pending block from the / menu row, selected', () => {
		const { view } = editorOn();
		const row = slashItemsOf(view.state).find((i) => i.id === 'database-board')!;
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 1)));
		expect((row.run as (s: EditorState, d: typeof view.dispatch, v: typeof view) => boolean)(view.state, (tr) => view.dispatch(tr), view)).toBe(true);
		let pending = '';
		view.state.doc.forEach((n) => void (n.type.name === DATABASE && n.attrs.pending && (pending = n.attrs.pending)));
		expect(pending).toBe('board');
	});
});
