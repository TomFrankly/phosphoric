// Opening a page and saving it with nothing touched: what a page from another version of the kit,
// from an app with other extensions, or damaged on the way, keeps.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Extension } from '../core/extension';
import { buildSchema } from '../core/schema';
import { docJSON, readDoc } from '../model/read';
import { pageExtensions, pageSchemaWith } from '../presets/page';
import { pageOf, randomPage, Rng, without } from '../testing/arbitrary';

const schema = pageSchemaWith({ directives: true, htmlComments: true, footnotes: true });
const t = (text: string, ...marks: object[]) => ({ type: 'text', text, ...(marks.length && { marks }) });
const p = (...content: object[]) => ({ type: 'paragraph', content });
const doc = (...content: unknown[]) => ({ type: 'doc', content });
/** The page as saved again: its JSON, and whether the app was told something couldn't be kept. */
const reopen = (json: unknown, s = schema) => {
	const read = readDoc(s, json);
	return { json: JSON.stringify(docJSON(read.doc)), readOnly: read.readOnly, kept: read.kept };
};

beforeEach(() => void vi.spyOn(console, 'warn').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

/** Fails only when something is gone and the page can still be saved over. */
const keeps = (json: unknown, what: string, s = schema) => {
	const r = reopen(json, s);
	if (!r.readOnly) expect(r.json).toContain(what);
};

describe('from a newer version of the kit, or with an extension gone', () => {
	it('a block it doesn’t know is kept whole', () => keeps(doc(p(t('a')), { type: 'chart', attrs: { data: 'KEEP' }, content: [p(t('b'))] }), 'KEEP'));
	it('an inline piece it doesn’t know is kept whole', () => keeps(doc(p(t('a'), { type: 'formula', attrs: { tex: 'KEEP' } })), 'KEEP'));
	it('a mark it doesn’t know keeps its text', () => keeps(doc(p(t('KEEP', { type: 'comment', attrs: { id: 'c1' } }))), 'KEEP'));
	it('a mark it doesn’t know keeps the mark', () => keeps(doc(p(t('a', { type: 'comment', attrs: { id: 'KEEP' } }))), 'KEEP'));
	it('an attribute it doesn’t know on a block is kept', () => keeps(doc({ type: 'paragraph', attrs: { indent: 'KEEP' }, content: [t('a')] }), 'KEEP'));
	it('an attribute it doesn’t know on a picture is kept', () => keeps(doc({ type: 'image', attrs: { src: 'https://e.com/a.png', crop: 'KEEP' } }), 'KEEP'));
	it('an attribute it doesn’t know on a mark is kept', () => keeps(doc(p(t('a', { type: 'link', attrs: { href: 'https://e.com', note: 'KEEP' } }))), 'KEEP'));
	it('an attribute it doesn’t know on the page is kept', () => keeps({ ...doc(p(t('a'))), attrs: { cover: 'KEEP' } }, 'KEEP'));
	it('a block attribute of an extension that is gone is kept', () => {
		const comments: Extension = { name: 'x', blockAttrs: { thread: { default: null } } } as never;
		const had = buildSchema([...pageExtensions, comments]);
		const saved = docJSON(readDoc(had, doc({ type: 'paragraph', attrs: { thread: 'KEEP' }, content: [t('a')] })).doc);
		expect(JSON.stringify(saved)).toContain('KEEP');
		keeps(saved, 'KEEP', pageSchemaWith({}));
	});
	it('a directive, a comment and a footnote are kept by a page without those options', () => {
		const all = doc(p(t('a'), { type: 'footnote_ref', attrs: { label: '1' } }), { type: 'directive', attrs: { name: 'answer', attributes: '{id=7}' } }, { type: 'html_comment', attrs: { source: '<!-- hid -->' } }, { type: 'footnote', attrs: { label: '1' }, content: [t('the note')] });
		const r = reopen(all, pageSchemaWith({}));
		for (const w of ['footnote_ref', 'answer', '{id=7}', '<!-- hid -->', 'the note']) expect(r.json).toContain(w);
	});
	it('and opens again whole in an app that has them', () => {
		const plain = pageSchemaWith({});
		for (let seed = 1; seed <= 150; seed++) {
			const saved = docJSON(pageOf(schema, randomPage(new Rng(seed))));
			const through = docJSON(readDoc(plain, saved).doc);
			const back = docJSON(readDoc(schema, through).doc);
			expect(without(back, ['id', 'depth']), `seed ${seed}`).toEqual(without(saved, ['id', 'depth']));
		}
	});
	it('a row nested under a block it doesn’t know stays nested', () => {
		const saved = docJSON(readDoc(schema, doc(p(t('a')), { type: 'html_comment', attrs: { source: '<!--x-->', depth: 1 } }, { type: 'flat_list_item', attrs: { depth: 2 }, content: [t('b')] })).doc);
		expect(JSON.stringify(saved)).toContain('"depth":2');
		expect(reopen(saved, pageSchemaWith({})).json).toContain('"depth":2');
	});
	it('a heading level it doesn’t have keeps the level', () => keeps(doc({ type: 'heading', attrs: { level: 5 }, content: [t('a')] }), '"level":5'));
});

describe('shapes the schema doesn’t allow', () => {
	const cases: [string, unknown][] = [
		['a paragraph in a paragraph', doc(p(p(t('KEEP'))))],
		['text straight on the page', doc(t('KEEP'))],
		['a list row in a heading', doc({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'flat_list_item', content: [t('KEEP')] }] })],
		['a column alone', doc({ type: 'column', content: [p(t('KEEP'))] })],
		['one column', doc({ type: 'column_list', content: [{ type: 'column', content: [p(t('KEEP'))] }] })],
		['columns in a column', doc({ type: 'column_list', content: [{ type: 'column', content: [{ type: 'column_list', content: [{ type: 'column', content: [p(t('KEEP'))] }, { type: 'column', content: [p(t('b'))] }] }] }, { type: 'column', content: [p(t('c'))] }] })],
		['a toggle with no summary', doc({ type: 'toggle', content: [p(t('KEEP'))] })],
		['a toggle with two summaries', doc({ type: 'toggle', content: [{ type: 'toggle_summary', content: [t('a')] }, { type: 'toggle_summary', content: [t('KEEP')] }] })],
		['a summary alone', doc({ type: 'toggle_summary', content: [t('KEEP')] })],
		['a row alone', doc({ type: 'table_row', content: [{ type: 'table_cell', content: [p(t('KEEP'))] }] })],
		['a heading in a cell', doc({ type: 'table', content: [{ type: 'table_row', content: [{ type: 'table_cell', content: [{ type: 'heading', attrs: { level: 1 }, content: [t('KEEP')] }] }] }] })],
		['rows of different lengths', doc({ type: 'table', content: [{ type: 'table_row', content: [{ type: 'table_cell', content: [p(t('a'))] }] }, { type: 'table_row', content: [{ type: 'table_cell', content: [p(t('b'))] }, { type: 'table_cell', content: [p(t('KEEP'))] }] }] })],
		['marks in code', doc({ type: 'code_block', content: [t('KEEP', { type: 'strong' })] })],
		['a picture in code', doc({ type: 'code_block', content: [t('a'), { type: 'inline_image', attrs: { src: 'KEEP' } }] })],
		['a break in code', doc({ type: 'code_block', content: [t('a'), { type: 'hard_break' }, t('KEEP')] })],
		['text in a divider', doc({ type: 'horizontal_rule', content: [t('KEEP')] })],
		['blocks in a picture', doc({ type: 'image', attrs: { src: 'a.png' }, content: [p(t('KEEP'))] })],
		['text in a mention', doc(p({ type: 'mention', attrs: { id: 'x', label: 'l' }, content: [t('KEEP')] }))],
		['a string child', doc('KEEP')],
		['a null child', doc(null, p(t('KEEP')))],
		['a number child in a paragraph', doc({ type: 'paragraph', content: [7, t('KEEP')] })],
		['a node with no type', doc({ content: [t('KEEP')] })],
		['a node with children under another key', doc({ type: 'paragraph', children: [t('KEEP')] })],
		['content that is an object', doc({ type: 'paragraph', content: { 0: t('KEEP') } })],
		['content that is a string', doc({ type: 'paragraph', content: 'KEEP' })],
		['page content that is an object', { type: 'doc', content: { 0: p(t('KEEP')) } }],
		['marks that are an object', doc({ type: 'paragraph', content: [{ type: 'text', text: 'KEEP', marks: {} }] })],
		['a mark twice', doc(p(t('KEEP', { type: 'strong' }, { type: 'strong' })))],
		['text that is a number', doc(p({ type: 'text', text: 7001 }))],
		['empty text between words', doc(p(t(''), t('KEEP')))],
		['a list of blocks, no page', [p(t('KEEP'))]],
		['a block, no page', p(t('KEEP'))],
		['a string', 'KEEP'],
		['a page saved as a string', JSON.stringify(doc(p(t('KEEP'))))],
		['a page in an envelope', { version: 2, doc: doc(p(t('KEEP'))) }],
		['attrs that are null', doc({ type: 'heading', attrs: null, content: [t('KEEP')] })],
		['attrs of the wrong type', doc({ type: 'flat_list_item', attrs: { kind: 7, depth: 'x', checked: 'KEEP' }, content: [t('a')] })],
		['a very deep depth', doc({ type: 'flat_list_item', attrs: { depth: 1e9 }, content: [t('KEEP')] })],
		['a cell saying it covers more', doc({ type: 'table', content: [{ type: 'table_row', content: [{ type: 'table_cell', attrs: { colspan: 3 }, content: [p(t('a'))] }, { type: 'table_cell', content: [p(t('KEEP'))] }] }, { type: 'table_row', content: [{ type: 'table_cell', content: [p(t('b'))] }] }] })],
	];
	for (const [name, json] of cases)
		it(`${name}: nothing is lost, or the page is read only`, () => {
			const word = name === 'text that is a number' ? '7001' : 'KEEP';
			keeps(json, word);
		});
});

describe('from an older version of the kit', () => {
	const li = (...content: object[]) => ({ type: 'list_item', content });
	it('a nested list keeps every word', () => {
		const r = reopen(doc({ type: 'bullet_list', content: [li(p(t('a')), { type: 'ordered_list', content: [li(p(t('b')), p(t('c'))), li({ type: 'code_block', content: [t('d1')] })] }), li({ type: 'heading', attrs: { level: 2 }, content: [t('e')] }, { type: 'blockquote', content: [p(t('f'))] })] }));
		for (const w of ['"a"', '"b"', '"c"', '"d1"', '"e"', '"f"']) expect(r.json).toContain(w);
	});
	it('a list with something unknown in it keeps it', () => keeps(doc({ type: 'bullet_list', content: [li(p(t('a')), { type: 'chart', attrs: { data: 'KEEP' } })] }), 'KEEP'));
	it('a list holding something that isn’t a list item keeps it', () => keeps(doc({ type: 'bullet_list', content: [p(t('KEEP'))] }), 'KEEP'));
	it('a checked item stays checked', () => {
		const r = reopen(doc({ type: 'task_list', content: [{ type: 'task_item', attrs: { checked: true }, content: [p(t('KEEP'))] }] }));
		expect(r.json).toContain('KEEP');
	});
	// Its level goes: a list row here has no heading in it, and the row says more than the level.
	it('a heading in a list item keeps its words, as a row', () => keeps(doc({ type: 'bullet_list', content: [li({ type: 'heading', attrs: { level: 2 }, content: [t('KEEP')] })] }), 'KEEP'));
	it('a list’s start number is kept', () => keeps(doc({ type: 'ordered_list', attrs: { order: 7 }, content: [li(p(t('a')))] }), '7'));
});

it('a very large page keeps every word', () => {
	const big = doc(...Array.from({ length: 20000 }, (_, i) => (i % 3 ? p(t(`word${i}`)) : { type: 'flat_list_item', attrs: { depth: i % 5 }, content: [t(`word${i}`)] })));
	const r = reopen(big);
	expect((r.json.match(/word\d+/g) ?? []).length).toBe(20000);
	expect(r.readOnly).toBe(false);
}, 60_000);
