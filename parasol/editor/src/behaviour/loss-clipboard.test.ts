// Cut, copy and paste: what is cut is on the clipboard whole, what is pasted arrives whole, and a
// paste never takes out more than what was selected.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AllSelection, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { Slice } from 'prosemirror-model';
import { CellSelection } from 'prosemirror-tables';
import { BLOCKS_TYPE, blocksToClipboard, copySelection, htmlWithBlocks, writeClipboard } from '../extensions/clipboard';
import { copyPictures } from '../extensions/clipboard/pictures';
import { undo } from '../extensions/history';
import { schema } from '../presets/page';
import { randomPage, search, said, type Json, pageOf } from '../testing/arbitrary';
import { at, bullet, callout, code, column, columns, doc, h1, img, mention, numbered, p, quote, summary, table, td, th, todo, toggle, tr, video, hr, type TaggedDoc } from '../testing/builders';
import { cleanup, editorWith, expectDoc, paste, type PasteData, withoutIds } from '../testing/editor';

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

// jsdom plays nothing.
HTMLMediaElement.prototype.pause = () => {};
HTMLMediaElement.prototype.load = () => {};

const RUNS = Number(process.env.LOSS_RUNS ?? 200);
const FROM = Number(process.env.LOSS_FROM ?? 1);
const STOP = Number(process.env.LOSS_STOP ?? 1);

/** Every word in the page, and what its pictures and other blocks without text hold. */
function words(view: EditorView | { doc: import('prosemirror-model').Node }): string[] {
	const d = 'state' in view ? view.state.doc : view.doc;
	const out: string[] = [];
	d.descendants((n) => {
		if (n.isText) out.push(...n.text!.split(/\s+/).filter(Boolean));
		else for (const k of ['src', 'href', 'caption', 'label']) if (n.attrs[k]) out.push(String(n.attrs[k]));
	});
	return out;
}

/** Fires a copy or cut event and gives back what it put on the clipboard. */
function take(view: EditorView, kind: 'copy' | 'cut'): PasteData {
	const items: Record<string, string> = {};
	const data = { getData: (t: string): string => items[t] ?? '', setData: (t: string, v: string): void => void (items[t] = v), clearData: (): void => void Object.keys(items).forEach((k) => delete items[k]), types: [] as string[], files: [] as File[], items: [] as unknown[] };
	const event = new Event(kind, { bubbles: true, cancelable: true });
	Object.defineProperty(event, 'clipboardData', { value: data });
	view.dom.dispatchEvent(event);
	return { ...items, html: items['text/html'], text: items['text/plain'] };
}
const own = (d: PasteData): PasteData => ({ [BLOCKS_TYPE]: d[BLOCKS_TYPE], html: d.html, text: d.text });
/** A paste where only the HTML came through: another browser, a menu's Cut, a clipboard manager. */
const htmlOnly = (d: PasteData): PasteData => ({ html: d.html, text: d.text });

const PLACES: [string, TaggedDoc][] = [
	['an empty line', doc(p('Before'), p('<a>'), p('After'))],
	['the middle of a line', doc(p('Be<a>fore'), p('After'))],
	['a heading', doc(h1('Be<a>fore'), p('After'))],
	['a list row', doc(bullet('Be<a>fore'), bullet('After'))],
	['an empty list row', doc(bullet('Before'), bullet('<a>'), bullet('After'))],
	['a quote', doc(quote(p('Be<a>fore')), p('After'))],
	['a callout', doc(callout(p('Be<a>fore')), p('After'))],
	['a toggle title', doc(toggle(summary('Be<a>fore'), p('In')), p('After'))],
	['a column', doc(columns(column(p('Be<a>fore')), column(p('Two'))), p('After'))],
	['a table cell', doc(table(tr(th('H'), th('K')), tr(td('Be<a>fore'), td('Two'))), p('After'))],
	['an empty table cell', doc(table(tr(th('H'), th('K')), tr(td('<a>'), td('Two'))), p('After'))],
	['code', doc(code('Be<a>fore'), p('After'))],
];
const COPIES: [string, TaggedDoc][] = [
	['two paragraphs', doc(p('one'), p('two'))],
	['a list with nested rows', doc(bullet('one'), at(1, numbered('two')), at(2, todo('three')), bullet('four'))],
	['a quote of three lines', doc(quote(p('one'), p('two'), bullet('three')))],
	['a callout', doc(callout(p('one'), p('two')))],
	['a toggle', doc(toggle(summary('one'), p('two'), bullet('three')))],
	['columns', doc(columns(column(p('one')), column(p('two'), p('three'))))],
	['a table', doc(table(tr(th('one'), th('two')), tr(td('three'), td('four'))))],
	['code of two lines', doc(code('one\n  two'))],
	['a picture and a line', doc(img('a.png'), p('one'))],
	['a clip, a rule, a heading', doc(video('a.mp4'), hr(), h1('one'))],
	['a line with a mention', doc(p('one ', mention('note:1', 'Two'), ' three'))],
];

describe.each([['with the editor’s own type', own], ['from its HTML alone', htmlOnly]] as const)('copied blocks pasted %s', (_, read) => {
	describe.each(COPIES)('%s', (_c, source) => {
		it.each(PLACES)('into %s arrives whole and takes nothing out', (place, target) => {
			const from = editorWith(source);
			from.dispatch(from.state.tr.setSelection(new AllSelection(from.state.doc)));
			const copied = take(from, 'copy');
			const all = words(from);
			const view = editorWith(target);
			const before = withoutIds(view.state.doc.toJSON());
			// The caret sits inside a word, so the word it splits is checked in halves.
			// A table pasted into a table fills its cells from the caret's on, as in a spreadsheet.
			const filled = source === COPIES[6][1] && place.endsWith('table cell');
			const had = words(view).filter((w) => w !== 'Before' && !(filled && w === 'Two'));
			paste(view, read(copied));
			const text = words(view).join(' ');
			const missing = [...all, ...had].filter((w) => !text.includes(w));
			// A picture in code is its address or nothing: code holds text only.
			expect({ missing: place === 'code' ? missing.filter((w) => !/\.(png|mp4)$/.test(w)) : missing }).toEqual({ missing: [] });
			undo(view.state, view.dispatch, view);
			expect(withoutIds(view.state.doc.toJSON())).toEqual(before);
		});
	});
});

describe('cut', () => {
	it('of cells across a table puts every cell on the clipboard before emptying them', () => {
		const view = editorWith(doc(table(tr(th('one'), th('two')), tr(td('three'), td('four')))));
		const cells: number[] = [];
		view.state.doc.descendants((n, pos) => void (/^table_(cell|header)$/.test(n.type.name) && cells.push(pos)));
		view.dispatch(view.state.tr.setSelection(CellSelection.create(view.state.doc, cells[0], cells[3])));
		const got = take(view, 'cut');
		const left = words(view).join(' ');
		for (const w of ['one', 'two', 'three', 'four']) expect(`${left} ${got.text}`).toContain(w);
	});
	it.each([['one row', 0, 1], ['two cells of a column', 0, 2]])('of %s from the menu does too', async (_, a, b) => {
		const view = editorWith(doc(table(tr(th('one'), th('two')), tr(td('three'), td('four')))));
		const cells: number[] = [];
		view.state.doc.descendants((n, pos) => void (/^table_(cell|header)$/.test(n.type.name) && cells.push(pos)));
		view.dispatch(view.state.tr.setSelection(CellSelection.create(view.state.doc, cells[a], cells[b])));
		let wrote = '';
		vi.stubGlobal('navigator', { clipboard: { writeText: async (t: string): Promise<void> => void (wrote = t) } });
		await copySelection(view, true);
		const left = words(view).join(' ');
		for (const w of ['one', 'two', 'three', 'four']) expect(`${left} ${wrote}`).toContain(w);
	});
	it('refused by the browser leaves the page alone', async () => {
		const view = editorWith(doc(p('<a>one two<b>')));
		vi.stubGlobal('navigator', { clipboard: { writeText: async () => Promise.reject(new Error('no')), write: async () => Promise.reject(new Error('no')) } });
		document.execCommand = (() => false) as never;
		expect(await copySelection(view, true)).toBe(false);
		expect(words(view)).toEqual(['one', 'two']);
	});
	it('from the menu takes out what it copied, not what is selected once the clipboard answers', async () => {
		const view = editorWith(doc(p('<a>one<b>'), p('two')));
		let wrote = '';
		let answer = () => {};
		vi.stubGlobal('navigator', { clipboard: { writeText: (t: string) => ((wrote = t), new Promise<void>((r) => (answer = r))) } });
		const done = copySelection(view, true);
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 6, 9)));
		answer();
		await done;
		expect(wrote).toBe('one');
		expect(words(view)).toContain('two');
	});
	it('of a closed toggle takes what it hides with it', () => {
		const view = editorWith(doc(toggle(summary('one'), p('hidden')), p('after')));
		view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)));
		const got = take(view, 'cut');
		expect(got.text).toContain('hidden');
		expect(got[BLOCKS_TYPE]).toContain('hidden');
	});
});

describe('a copy with a picture, written again once the picture has loaded', () => {
	const pic = () => [schema.nodes.image.create({ src: 'https://e.com/a.png', caption: 'Me' })];
	const textOf = (blob: Blob) => new Promise<string>((done) => Object.assign(new FileReader(), { onload: (e: ProgressEvent<FileReader>) => done(String(e.target!.result)) }).readAsText(blob));
	/** Starts the second write, lets `meanwhile` happen before the picture arrives, and gives back what was written. */
	async function second(meanwhile: () => unknown) {
		const wrote: Record<string, Blob>[] = [];
		let arrive = () => {};
		class Item {
			constructor(public data: Record<string, Blob>) {}
		}
		vi.stubGlobal('ClipboardItem', Item);
		vi.stubGlobal('navigator', { clipboard: { write: async ([item]: Item[]): Promise<void> => void wrote.push(item.data) } });
		vi.stubGlobal('fetch', () => new Promise((r) => (arrive = () => r({ ok: true, blob: async () => new Blob(['x'], { type: 'image/png' }) }))));
		const done = copyPictures(pic(), blocksToClipboard(pic()));
		await meanwhile();
		wrote.length = 0;
		arrive();
		await done;
		return wrote;
	}
	it('still pastes back with its caption', async () => {
		const [items] = await second(() => {});
		const view = editorWith(doc(p('<a>')));
		paste(view, { html: await textOf(items['text/html']) });
		expect(view.state.doc.firstChild!.attrs).toMatchObject({ src: 'https://e.com/a.png', caption: 'Me' });
	});
	it.each<[string, () => unknown]>([
		['text copied in the page', () => document.body.dispatchEvent(new Event('copy', { bubbles: true }))],
		['text cut in a line', () => take(editorWith(doc(p('a <a>word<b>'))), 'cut')],
		['a copy from a menu', () => writeClipboard({ text: 'later' })],
		['a copy in another app', () => window.dispatchEvent(new Event('blur'))],
	])('leaves %s meanwhile on the clipboard', async (_, meanwhile) => {
		expect(await second(meanwhile)).toEqual([]);
	});
});

describe('any page, copied whole and pasted into an empty one', () => {
	const trip = (json: Json, read: (d: PasteData) => PasteData, keep: (d: import('prosemirror-model').Node) => string[]) => {
		const node = pageOf(schema, json);
		const blocks: import('prosemirror-model').Node[] = [];
		node.forEach((b) => void blocks.push(b));
		const c = blocksToClipboard(blocks);
		const view = editorWith(doc(p('<a>')));
		try {
			paste(view, read({ [BLOCKS_TYPE]: c.blocks, html: c.html, text: c.text }));
			const now = [...keep(view.state.doc)];
			const lost = keep(node).filter((w) => {
				const i = now.indexOf(w);
				if (i >= 0) now.splice(i, 1);
				return i < 0;
			});
			return lost.length ? `lost ${JSON.stringify(lost)}\n  ${c.html}` : null;
		} finally {
			cleanup();
		}
	};
	const chars = (d: import('prosemirror-model').Node) => words({ doc: d }).flatMap((w) => [...w]);
	const make = { without: ['directive', 'html_comment', 'footnote', 'footnote_ref', 'database', 'database_tab', 'page', 'unsupported_block', 'unsupported_inline'] };
	it('comes back with every word, with the editor’s own type', () => {
		expect(said(search(RUNS, (r) => randomPage(r, make), (j) => trip(j, own, chars), { from: FROM, stopAfter: STOP }))).toBe('');
	}, 60_000);
	it('comes back with every word from its HTML alone', () => {
		expect(said(search(RUNS, (r) => randomPage(r, make), (j) => trip(j, htmlOnly, chars), { from: FROM, stopAfter: STOP }))).toBe('');
	}, 60_000);
});

describe('what HTML alone keeps of a block', () => {
	/** What a menu's Cut then ⌘V gives in Chrome: the page's own type only comes with a key press. */
	const back = (node: Json) => {
		const c = blocksToClipboard([schema.nodeFromJSON(node)]);
		const view = editorWith(doc(p('<a>')));
		paste(view, { html: htmlWithBlocks(c.html, c.blocks), text: c.text });
		return view.state.doc.firstChild!.toJSON();
	};
	it.each<[string, Json]>([
		['the language of code', { type: 'code_block', attrs: { language: 'js' }, content: [{ type: 'text', text: 'a()' }] }],
		['a picture’s link', { type: 'image', attrs: { src: 'https://e.com/a.png', link: 'https://e.com/' } }],
		['a picture’s caption and width', { type: 'image', attrs: { src: 'https://e.com/a.png', caption: 'Me', width: 50 } }],
		['a clip’s title', { type: 'video', attrs: { src: 'https://e.com/a.mp4', title: 'My clip' } }],
		['a block’s color', { type: 'paragraph', attrs: { color: 'red' }, content: [{ type: 'text', text: 'a' }] }],
		['a checked to-do', { type: 'flat_list_item', attrs: { kind: 'todo', checked: true }, content: [{ type: 'text', text: 'a' }] }],
	])('%s', (_, node) => {
		expect(back(node).attrs).toMatchObject(node.attrs as object);
	});
});

describe('pasted from other apps', () => {
	const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'image.png', { type: 'image/png' });
	const pasteFiles = (view: EditorView, html: string, text: string) => {
		const items: Record<string, string> = { 'text/html': html, 'text/plain': text };
		const event = new Event('paste', { bubbles: true, cancelable: true });
		Object.defineProperty(event, 'clipboardData', { value: { getData: (t: string): string => items[t] ?? '', setData() {}, clearData() {}, types: ['text/html', 'text/plain', 'Files'], files: [png], items: [] } });
		view.dom.dispatchEvent(event);
	};
	it('text with a picture in it, sent with a picture of itself, keeps the text, and says the picture is left out', async () => {
		const errors: string[] = [];
		const view = editorWith(doc(p('<a>')), { editor: { services: { uploads: { upload: async () => 'm/a.png' } }, onerror: (m) => errors.push(m) } });
		pasteFiles(view, '<p>First words</p><p><img src="file:///tmp/a.png" width="400"></p><p>Last words</p>', 'First words\n\nLast words');
		await vi.waitFor(() => expect(words(view).join(' ')).toMatch(/First words.*Last words/));
		expect(errors).toEqual(['An image couldn’t be pasted. Copy it on its own to add it.']);
	});
	it('a picture pasted into a table cell goes under the table, and the editor says so', () => {
		const errors: string[] = [];
		const view = editorWith(PLACES[9][1], { editor: { onerror: (m) => errors.push(m) } });
		paste(view, { html: '<img src="https://e.com/a.png" width="300">' });
		expect(view.state.doc.child(1).attrs.src).toBe('https://e.com/a.png');
		expect(errors).toEqual(['A table cell holds only text, so the image went under the table.']);
	});
	it('a picture pasted into a table cell as a file does too', async () => {
		const errors: string[] = [];
		const view = editorWith(PLACES[9][1], { editor: { services: { uploads: { upload: async () => 'https://e.com/a.png' } }, onerror: (m) => errors.push(m) } });
		pasteFiles(view, '', '');
		await vi.waitFor(() => expect(errors).toEqual(['A table cell holds only text, so the image went under the table.']));
		expect(view.state.doc.child(1).attrs.src).toBe('https://e.com/a.png');
	});
	it.each([
		['Word paragraphs and a list', `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta name=Generator content="Microsoft Word 15"><style>p.MsoNormal{margin:0}</style></head><body><!--StartFragment--><p class=MsoNormal>First<o:p></o:p></p><p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><![if !supportLists]><span style='mso-list:Ignore'>1.<span>&nbsp;&nbsp;</span></span><![endif]>Second</p><p class=MsoNormal><span style='mso-spacerun:yes'>  </span>Third</p><!--EndFragment--></body></html>`, ['First', 'Second', 'Third']],
		['Google Docs with a table', `<b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr"><span>First</span></p><div dir="ltr"><table><tbody><tr><td><p>Second</p><p>Third</p></td><td><ul><li>Fourth</li></ul></td></tr></tbody></table></div><br><p dir="ltr"><span>Fifth</span></p></b>`, ['First', 'Second', 'Third', 'Fourth', 'Fifth']],
		['a table with a caption, a head and a foot', '<table><caption>First</caption><thead><tr><th>Second</th></tr></thead><tbody><tr><td>Third</td></tr></tbody><tfoot><tr><td>Fourth</td></tr></tfoot></table>', ['First', 'Second', 'Third', 'Fourth']],
		['a table in a cell of a table', '<table><tr><td>First<table><tr><td>Second</td></tr></table>Third</td><td>Fourth</td></tr></table>', ['First', 'Second', 'Third', 'Fourth']],
		['a definition list', '<dl><dt>First</dt><dd>Second</dd></dl>', ['First', 'Second']],
		['a figure with a caption', '<p>First</p><figure><img src="https://e.com/a.png"><figcaption>Second</figcaption></figure><p>Third</p>', ['First', 'Second', 'Third']],
		['a list in a quote with loose text', '<blockquote>First<ul><li><p>Second</p><p>Third</p></li></ul>Fourth</blockquote>', ['First', 'Second', 'Third', 'Fourth']],
		['a closed details', '<details><summary>First</summary><p>Second</p></details>', ['First', 'Second']],
		['form fields', '<form><label>First</label><textarea>Second</textarea><button>Third</button><select><option>Fourth</option></select></form>', ['First', 'Second', 'Third', 'Fourth']],
		['headings below the third', '<h4>First</h4><h5>Second</h5><h6>Third</h6>', ['First', 'Second', 'Third']],
		['faint text', '<p>First</p><p style="opacity:0.5">Second</p><p style="font-size:1pt">x</p>', ['First', 'Second']],
		['code with spans and breaks', '<pre><code><span>First</span><br><span>Second</span>\nThird</code></pre>', ['First', 'Second', 'Third']],
		['a picture between words', '<p>First <img src="https://e.com/a.png" width="300"> Second</p>', ['First', 'Second', 'https://e.com/a.png']],
	])('%s arrives with every word', (_, html, want) => {
		for (const [, place] of PLACES.filter(([n]) => n !== 'code')) {
			const view = editorWith(place);
			paste(view, { html, text: 'plain' });
			const text = words(view).join(' ');
			for (const w of want) expect(text).toContain(w);
		}
	});
	it('ten thousand lines arrive whole', () => {
		const lines = Array.from({ length: 10_000 }, (_, i) => `line${i}`);
		const view = editorWith(doc(p('<a>')));
		paste(view, { text: lines.join('\n') });
		expect(words(view).length).toBe(10_000);
	}, 60_000);
	it.each([['a line', doc(p('Be<a>fore'))], ['a row', doc(bullet('Be<a>fore'))], ['a cell', doc(table(tr(td('Be<a>fore'), td('Two'))))], ['a toggle title', doc(toggle(summary('Be<a>fore'), p('In')))]])('plain text of several lines into %s arrives whole', (_, place) => {
		const view = editorWith(place);
		paste(view, { text: 'one\ntwo\n\n    three\n\ttab four' });
		for (const w of ['one', 'two', 'three', 'four', 'Be', 'fore']) expect(words(view).join(' ')).toContain(w);
	});
});

it('a dropped Markdown file lands where it was dropped, whatever is typed while it is read', async () => {
	const view = editorWith(doc(p('one'), p('two'), p('three')));
	let read = (_: string) => {};
	const file = { name: 'a.md', type: 'text/markdown', size: 4, text: () => new Promise<string>((done) => (read = done)) };
	view.posAtCoords = () => ({ pos: 7, inside: -1 });
	const event = Object.assign(new Event('drop', { cancelable: true }), { dataTransfer: { files: [file], getData: () => '', types: ['Files'] }, clientX: 0, clientY: 0 });
	view.someProp('handleDrop', (handle) => handle(view, event as unknown as DragEvent, Slice.empty, false));
	view.dispatch(view.state.tr.insert(0, view.state.schema.nodes.paragraph.create(null, view.state.schema.text('typed first'))));
	read('dropped');
	await new Promise((done) => setTimeout(done));
	expectDoc(view, doc(p('typed first'), p('one'), p('two'), p('dropped'), p('three')));
});
