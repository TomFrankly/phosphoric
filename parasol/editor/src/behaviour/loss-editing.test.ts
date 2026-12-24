// The ways one action takes out more than it says: blocks hidden in a closed toggle, text a new
// block type can't hold, a file still on its way when the page changes, a title over a page that
// can't be edited, and Hemingway mode's refused keys.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { loadDoc } from '../core/create';
import type { Extension } from '../core/extension';
import { atomic, undo } from '../extensions/history';
import { deleteBlocks, moveBlocks, TURN_INTO, turnBlocksInto } from '../extensions/block-commands';
import { dropBlocks } from '../extensions/block-handles';
import { selectBlocks } from '../extensions/box-select';
import { setHemingway } from '../extensions/hemingway';
import { insertFiles } from '../extensions/media';
import { TitleFlow } from '../ui/title-flow';
import { enterFromTitle } from '../extensions/page-title';
import { isOpen } from '../extensions/toggle';
import { reloadDoc } from '../presets/page-editor';
import { pageExtensions, readPage, schema } from '../presets/page';
import { bullet, callout, code, column, columns, doc, img, mention, p, quote, summary, table, td, th, toggle, tr, br, type Child, type TaggedDoc } from '../testing/builders';
import { composing, endComposition } from '../testing/compose';
import { cleanup, editorWith, paste, press, type, withoutIds } from '../testing/editor';

afterEach(cleanup);

/** The page's words, mentions' labels and pictures' addresses, in order. */
function said(view: EditorView): string {
	const out: string[] = [];
	view.state.doc.descendants((n) => {
		if (n.isText) out.push(n.text!);
		else for (const k of ['src', 'href', 'label', 'summary']) if (n.attrs[k]) out.push(String(n.attrs[k]));
	});
	return out.join(' ');
}
const firstOf = (view: EditorView, name: string) => {
	let at = -1;
	view.state.doc.descendants((n, pos) => void (at < 0 && n.type.name === name && (at = pos)));
	return at;
};

describe('blocks hidden in a closed toggle', () => {
	const closed = (from: [string, string]) => editorWith(doc(toggle(summary(`Title${from[0]}`), p('hidden one'), p('hidden two')), p(`${from[1]}next`)));
	it('starts closed', () => expect(isOpen(closed(['<a>', '']).state, 0)).toBe(false));
	it.each(['Backspace', 'Delete', 'Enter'])('stay when only the break after its title is selected and %s is pressed', (key) => {
		const view = closed(['<a>', '<b>']);
		press(view, key);
		expect(said(view)).toContain('hidden one');
	});
	it('stay when only the break after its title is selected and typed over', () => {
		const view = closed(['<a>', '<b>']);
		type(view, 'x');
		expect(said(view)).toContain('hidden one');
	});
	it.each(['Backspace', 'Delete'])('stay on %s at the title’s end, and at the next line’s start', (key) => {
		for (const at of [['<a>', ''], ['', '<a>']] as [string, string][]) {
			const view = closed(at);
			press(view, key);
			expect(said(view)).toContain('hidden one hidden two');
		}
	});
	it('stay when the title’s end and the start of the line after next are selected, and the line between goes', () => {
		const view = editorWith(doc(toggle(summary('Ti<a>tle'), p('hidden')), p('between'), toggle(summary('Whole'), p('gone too')), p('ne<b>xt')));
		press(view, 'Backspace');
		expect(said(view)).toBe('Tixt hidden');
		expect(isOpen(view.state, 0)).toBe(false);
	});
	it('go with a selection that covers the whole toggle', () => {
		const view = editorWith(doc(p('be<a>fore'), toggle(summary('Title'), p('hidden')), p('af<b>ter')));
		press(view, 'Backspace');
		expect(said(view)).toBe('beter');
	});
	it('stay when a word is composed over the break after its title', () => {
		const view = closed(['<a>', '<b>']);
		view.dom.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
		expect(said(view)).toBe('Titlenext hidden one hidden two');
	});
	it('stay when the break after its title is cut, or pasted over', () => {
		for (const how of ['cut', 'paste'] as const) {
			const view = closed(['<a>', '<b>']);
			if (how === 'cut') {
				const cut = Object.assign(new Event('cut', { bubbles: true, cancelable: true }), { clipboardData: { setData() {}, clearData() {} } });
				view.dom.dispatchEvent(cut);
			} else paste(view, { text: 'x' });
			expect(said(view)).toContain('hidden one hidden two');
		}
	});
	it('come back with undo', () => {
		const view = closed(['<a>', '<b>']);
		const before = withoutIds(view.state.doc.toJSON());
		press(view, 'Backspace');
		undo(view.state, view.dispatch, view);
		expect(withoutIds(view.state.doc.toJSON())).toEqual(before);
	});
});

describe('a selection takes out only itself', () => {
	it('from the last cell of a table into the empty line under it: the cell, which the page shows selected', () => {
		const view = editorWith(doc(table(tr(th('A'), th('B')), tr(td('C'), td('keep<a>gone'))), p('<b>'), p('last')));
		const { from, to } = view.state.selection;
		expect(view.state.doc.textBetween(from, to)).toBe('keepgone');
		press(view, 'Backspace');
		expect(said(view)).toBe('A B C last');
	});
	it('a paragraph dragged out of a callout with a title of its own leaves the title', () => {
		const node = schema.nodes.doc.create(null, [schema.nodes.callout.create({ kind: 'note', summary: 'The title' }, schema.nodes.paragraph.create(null, schema.text('Inside'))), schema.nodes.paragraph.create(null, schema.text('Last'))]);
		const view = editorWith({ node, tags: {} });
		const tr = dropBlocks(view.state, [1], { at: view.state.doc.content.size, depth: 0 }, {});
		view.dispatch(atomic(tr!, 'Move block'));
		expect(said(view)).toContain('Inside');
		expect(said(view)).toContain('The title');
	});
	it('the last block deleted in a callout with a title of its own leaves the title', () => {
		const node = schema.nodes.doc.create(null, [schema.nodes.callout.create({ kind: 'note', summary: 'The title' }, schema.nodes.paragraph.create(null, schema.text('Inside'))), schema.nodes.paragraph.create(null, schema.text('Last'))]);
		const view = editorWith({ node, tags: {} });
		selectBlocks(view, [1]);
		press(view, 'Backspace');
		expect(said(view)).toContain('The title');
	});
});

describe('Turn into', () => {
	const from: [string, Child, string[]][] = [
		['a line with a mention', p('See ', mention('note:1', 'Budget'), ' today'), ['See', 'Budget', 'today']],
		['a line with a line break', p('one', br(), 'two'), ['one', 'two']],
		['a toggle with blocks inside', toggle(summary('one'), p('two'), bullet('three')), ['one', 'two', 'three']],
		['a callout with blocks', callout(p('one'), code('two\nthree')), ['one', 'two', 'three']],
		['a quote of three lines', quote(p('one'), p('two'), bullet('three')), ['one', 'two', 'three']],
		['columns', columns(column(p('one')), column(p('two'), p('three'))), ['one', 'two', 'three']],
		['a table', table(tr(th('one'), th('two')), tr(td('three'), td('four'))), ['one', 'two', 'three', 'four']],
		['code of two lines', code('one\n  two'), ['one', 'two']],
		['a picture', img('https://e.com/a.png'), ['https://e.com/a.png']],
	];
	describe.each(from)('%s', (_, block, words) => {
		it.each(TURN_INTO.map((t) => t.id))('into %s keeps every word, and undo gives it back', (kind) => {
			const view = editorWith(doc(p('zero'), block, p('last')));
			const before = withoutIds(view.state.doc.toJSON());
			const pos = view.state.doc.firstChild!.nodeSize;
			turnBlocksInto([pos], kind)(view.state, view.dispatch, view);
			for (const w of words) expect(said(view)).toContain(w);
			if (JSON.stringify(withoutIds(view.state.doc.toJSON())) !== JSON.stringify(before)) undo(view.state, view.dispatch, view);
			expect(withoutIds(view.state.doc.toJSON())).toEqual(before);
		});
	});
	it('three backticks at the start of a line with a mention keep the mention’s name', () => {
		const view = editorWith(doc(p('<a>', mention('note:1', 'Budget'), ' today')));
		type(view, '``` ');
		expect(said(view)).toContain('Budget');
	});
	it.each(['Mod-Alt-8', '```'])('%s on a line with a line break and a mention keeps the lines and the name', (how) => {
		const view = editorWith(doc(p('<a>one', br(), 'two ', mention('note:1', 'Budget'), ' today')));
		if (how === '```') type(view, '``` ');
		else press(view, how);
		expect(view.state.doc.firstChild!.type.name).toBe('code_block');
		expect(view.state.doc.textContent.trim()).toBe('one\ntwo @Budget today');
	});
	it.each(['Backspace', 'Mod-Alt-0'])('%s at the start of code keeps its lines', (key) => {
		const view = editorWith(doc(code('<a>one\n  two')));
		press(view, key);
		expect(withoutIds(view.state.doc.toJSON()).content).toEqual(withoutIds(doc(p('one', br(), '  two')).node.toJSON()).content);
	});
});

describe('a file on its way', () => {
	const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'shot.png', { type: 'image/png' });
	/** An editor whose uploads finish when told to. */
	function uploading(page: TaggedDoc) {
		let done!: (src: string) => void;
		let fail!: (e: Error) => void;
		const kept = new Promise<string>((r, j) => ((done = r), (fail = j)));
		kept.catch(() => {}); // it can fail before the editor asks
		const view = editorWith(page, { editor: { services: { uploads: { upload: () => kept } } } });
		const errors: string[] = [];
		insertFiles(view, [png()], null, (m) => errors.push(m));
		// The file is checked first, then stored: until its marker is gone, or it said why not.
		const settle = () => vi.waitFor(() => expect(errors.length > 0 || !view.dom.querySelector('.ref-uploading')).toBe(true));
		return { view, errors, finish: async () => (done('m/shot.png'), await settle()), break: async () => (fail(new Error('No space left')), await settle()) };
	}
	const page = () => doc(p('one'), p('two<a>'), p('three'));
	const landed = (u: ReturnType<typeof uploading>) => ({ shows: said(u.view).includes('m/shot.png') || u.errors.length > 0 });

	it('lands after typing around it, and after an undo of that typing', async () => {
		const u = uploading(page());
		type(u.view, ' more');
		undo(u.view.state, u.view.dispatch, u.view);
		await u.finish();
		expect(said(u.view)).toBe('one two m/shot.png three');
	});
	it('that fails says so and leaves the page alone', async () => {
		const u = uploading(page());
		await u.break();
		expect(u.errors).toEqual(['No space left']);
		expect(said(u.view)).toBe('one two three');
	});
	it('lands, or says it didn’t, when its block was moved meanwhile', async () => {
		const u = uploading(page());
		moveBlocks('up', [firstOf(u.view, 'paragraph') + 5])(u.view.state, u.view.dispatch, u.view);
		await u.finish();
		expect(landed(u)).toEqual({ shows: true });
	});
	it('lands, or says it didn’t, when the lines around it were deleted meanwhile', async () => {
		const u = uploading(page());
		deleteBlocks([5, 10])(u.view.state, u.view.dispatch, u.view);
		await u.finish();
		expect(landed(u)).toEqual({ shows: true });
	});
	it('lands, or says it didn’t, when its block was turned into another meanwhile', async () => {
		const u = uploading(page());
		turnBlocksInto([5], 'toggle' as never)(u.view.state, u.view.dispatch, u.view);
		await u.finish();
		expect(landed(u)).toEqual({ shows: true });
	});
	it('lands, or says it didn’t, when the page was saved in another tab meanwhile', async () => {
		const u = uploading(page());
		reloadDoc(u.view, readPage({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'changed there' }] }, ...(doc(p('two'), p('three')).node.toJSON().content as object[])] }).doc);
		await u.finish();
		expect(landed(u)).toEqual({ shows: true });
	});
	it('lands, or says it didn’t, when the page was closed meanwhile', async () => {
		const u = uploading(page());
		u.view.destroy();
		await u.finish();
		expect(u.errors.length).toBeGreaterThan(0);
	});
});

describe('the title above the page', () => {
	/** Enter in the middle of a title over this page. */
	function enter(view: EditorView | undefined) {
		const flow = new TitleFlow();
		const field = document.createElement('textarea');
		document.body.append(field);
		field.value = 'Meeting notes';
		field.setSelectionRange(8, 8);
		flow.field = field;
		flow.join({ enter: (text) => void (view && enterFromTitle(view, text)), down() {}, start() {}, hidden: () => !view, locked: () => !view?.editable });
		field.addEventListener('keydown', (e) => flow.keydown(e));
		field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
		const left = field.value;
		field.remove();
		return left;
	}
	it('Enter in it moves the rest into the page', () => {
		const view = editorWith(doc(p('Body')));
		expect(`${enter(view)}|${said(view)}`).toBe('Meeting |notes Body');
	});
	it('Enter in it keeps the rest of it over a page that can’t be edited', () => {
		const view = editorWith(doc(p('Body')));
		view.setProps({ editable: () => false });
		expect(`${enter(view)} ${said(view)}`).toContain('notes');
	});
	it('Enter in it keeps the rest of it before the page has loaded', () => {
		expect(enter(undefined)).toBe('Meeting notes');
	});
});

describe('Hemingway mode', () => {
	it('with deleting off, no key takes text out', () => {
		const view = editorWith(doc(p('<a>one two<b>')));
		setHemingway(view, { navigation: true, backspace: false, dim: false, anchor: false });
		for (const key of ['Backspace', 'Delete', 'Mod-Backspace', 'Alt-Backspace']) press(view, key);
		expect(said(view)).toBe('one two');
	});
});

describe('a word being composed in a block with no id', () => {
	it('is left alone until it ends: the block gets its id with the next change', () => {
		// An extension that owns the document (a shared one) opens the page as it has it, with no ids.
		const own: Extension = { name: 'own', doc: () => schema.node('doc', null, [schema.nodes.paragraph.create(null, schema.text('One'))]) };
		const view = editorWith(doc(p('One')), { extensions: [...pageExtensions, own] });
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4)));
		composing(view, ['に', 'にほ']);
		expect(view.state.doc.firstChild!.attrs.id).toBe(null);
		endComposition(view);
		view.dispatch(view.state.tr.insertText('!'));
		expect(view.state.doc.firstChild!.attrs.id).toMatch(/^[a-z0-9]{10}$/);
		expect(view.state.doc.textContent).toBe('Oneにほ!');
	});
	it('a document given without ids has them once it’s on show', () => {
		const made = schema.node('doc', null, [schema.nodes.paragraph.create(null, schema.text('One')), schema.nodes.paragraph.create()]);
		const view = editorWith(doc(p('')), { editor: { doc: made } });
		const ids = () => view.state.doc.content.content.map((b) => b.attrs.id);
		expect(new Set(ids()).size).toBe(2);
		expect(ids()).not.toContain(null);
		loadDoc(view, schema.node('doc', null, [schema.nodes.heading.create()]));
		expect(ids()[0]).toBeTruthy();
		reloadDoc(view, made);
		expect(ids()).not.toContain(null);
	});
});
