/**
 * Reading saved pages (read.ts): nothing the schema can't read is lost, it's written back as it
 * was, older `{ name }` mentions and nested lists are migrated, and the same JSON reads the same way.
 */
import { describe, expect, it } from 'vitest';
import { buildSchema } from '../core/schema';
import type { Extension } from '../core/extension';
import { blockIds } from '../extensions/block-ids';
import { list } from '../extensions/list';
import { paragraph } from '../extensions/paragraph';
import { pageExtensions, schema } from '../presets/page';
import { dumpDoc, editorWith, withoutIds } from '../testing';
import { idBlocks, knownIds } from './ids';
import { isKnownNormal, normalizeDoc } from './normalize';
import type { Json } from './migrate';
import { docJSON, readDoc } from './read';

const text = (t: string, marks?: unknown[]): Json => ({ type: 'text', text: t, ...(marks ? { marks } : {}) });
const para = (...content: Json[]): Json => ({ type: 'paragraph', content });
const page = (...content: Json[]): Json => ({ type: 'doc', content });

// A page from an older app: a grid of cells (a type the schema lacks), a toggle, a callout,
// a footnote reference and an older `{ name }` mention among known blocks.
const table: Json = { type: 'grid', content: [{ type: 'grid_row', content: [{ type: 'grid_cell', attrs: { colspan: 1 }, content: [para(text('Starry Night'))] }, { type: 'grid_cell', content: [para(text('Paintings'))] }] }] };
const toggle: Json = { type: 'toggle', attrs: { open: true }, content: [{ type: 'toggle_summary', content: [text('More')] }, para(text('hidden'))] };
const oldPage = page(para(text('Intro '), { type: 'footnote_ref', attrs: { n: 1 } }, text(' and '), { type: 'mention', attrs: { name: 'app_name' } }), table, toggle, { type: 'callout', attrs: { icon: '💡' }, content: [para(text('Tip'))] });

describe('readDoc', () => {
	it('keeps what the schema lacks, and writes it back exactly as it was', () => {
		const read = readDoc(schema, oldPage);
		expect(read.readOnly).toBe(false);
		expect(read.kept).toBe(3);
		expect(dumpDoc(read.doc)).toBe(['p "Intro {unsupported_inline} and {unsupported_inline}"', `unsupported_block ${JSON.stringify({ json: table })}`, 'toggle', '  summary "More"', '  p "hidden"', 'callout plain icon', '  p "Tip"'].join('\n'));
		// The old toggle kept whether it was open in the page; here that's the editor's (extensions/toggle), but `open` is written back.
		// The old page's callout had an icon and no kind: it keeps its icon (an emoji) and stays plain.
		const calloutBack: Json = { type: 'callout', attrs: { icon: '💡', kind: null }, content: [para(text('Tip'))] };
		expect(withoutIds(docJSON(read.doc))).toEqual(withoutIds(page(oldPage.content![0], table, toggle, calloutBack)));
	});

	it('shows a kept node’s text, and an older mention as {{name}}', () => {
		const { doc } = readDoc(schema, oldPage);
		expect(doc.textBetween(0, doc.content.size, '\n', (n) => n.type.spec.leafText?.(n) ?? '')).toBe('Intro  and {{app_name}}\nStarry Night Paintings\nMore\nhidden\nTip');
	});

	it('reads an older table, its cells’ text put in paragraphs', () => {
		const cell = (type: string, ...content: Json[]): Json => ({ type, attrs: { colspan: 1, rowspan: 1, colwidth: null, align: 'center' }, content });
		const json = page({ type: 'table', content: [{ type: 'table_row', content: [cell('table_header', text('Name'))] }, { type: 'table_row', content: [cell('table_cell', text('Starry'), { type: 'hard_break' }, text('Night'))] }] });
		const read = readDoc(schema, json);
		expect(read.kept).toBe(0);
		const [head, body] = [read.doc.child(0).child(0).child(0), read.doc.child(0).child(1).child(0)];
		expect(head.type.name).toBe('table_header');
		expect(head.attrs.align).toBe('center');
		expect(head.child(0).type.name).toBe('paragraph');
		expect(body.child(0).childCount).toBe(3);
	});

	it('keeps text with a mark the schema lacks', () => {
		const json = page(para(text('plain '), text('lit', [{ type: 'glow', attrs: { level: 2 } }])));
		const read = readDoc(schema, json);
		expect(read.kept).toBe(1);
		expect(withoutIds(docJSON(read.doc))).toEqual(withoutIds(json));
	});

	it('keeps a known block whose content doesn’t fit', () => {
		const json = page({ type: 'code_block', content: [{ type: 'image', attrs: { src: 'a.png' } }] });
		const read = readDoc(schema, json);
		expect(read.doc.child(0).type.name).toBe('unsupported_block');
		expect(docJSON(read.doc)).toEqual(json);
	});

	it('reads a kept node as itself once the schema has it', () => {
		const saved = docJSON(readDoc(schema, page({ type: 'unsupported_block', attrs: { json: para(text('back')) } } as Json)).doc);
		expect(dumpDoc(readDoc(schema, saved).doc)).toBe('p "back"');
	});

	it('turns an older mention into a variable when the schema has one', () => {
		const variable: Extension = { name: 'variable', nodes: { variable: { inline: true, group: 'inline', atom: true, attrs: { name: { default: '' } } } } };
		const withVariables = buildSchema([...pageExtensions, variable]);
		const { doc } = readDoc(withVariables, page(para(text('Hi '), { type: 'mention', attrs: { name: 'user' }, marks: [{ type: 'strong' }] })));
		const v = doc.child(0).child(1);
		expect(v.type.name).toBe('variable');
		expect(v.attrs.name).toBe('user');
		expect(v.marks.map((m) => m.type.name)).toEqual(['strong']);
	});

	it('leaves Parasol UI’s own mentions alone', () => {
		const json = page(para({ type: 'mention', attrs: { id: 'tile:spikes', label: 'Spikes' } }));
		expect(readDoc(schema, json).doc.child(0).child(0).type.name).toBe('mention');
	});

	it('flattens nested lists into rows, an item’s extra paragraph a row of its own', () => {
		const item = (...content: Json[]): Json => ({ type: 'list_item', content });
		const json = page({ type: 'bullet_list', content: [item(para(text('a')), para(text('a2')), { type: 'ordered_list', content: [item(para(text('b')))] }), item(para(text('c')))] }, { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: true }, content: [para(text('done'))] }] });
		expect(dumpDoc(readDoc(schema, json).doc)).toBe(['bullet:0 "a"', 'bullet:0 "a2"', 'numbered:1 "b"', 'bullet:0 "c"', 'todo:0 [x] "done"'].join('\n'));
	});

	it('normalizes: a first row at depth 0, never an empty page', () => {
		const json = page({ type: 'flat_list_item', attrs: { depth: 3, kind: 'bullet' }, content: [text('a')] });
		expect(dumpDoc(readDoc(schema, json).doc)).toBe('bullet:0 "a"');
		expect(dumpDoc(readDoc(schema, page()).doc)).toBe('p ""');
		expect(dumpDoc(readDoc(schema, null).doc)).toBe('p ""');
	});

	it('gives blocks ids, the same ones each time it reads the same JSON, and keeps saved ones', () => {
		const json = page(para(text('a')), { type: 'paragraph', attrs: { id: 'savedid001' }, content: [text('b')] });
		const one = readDoc(schema, json).doc, two = readDoc(schema, json).doc;
		expect(one.eq(two)).toBe(true);
		expect(one.child(0).attrs.id).toMatch(/^[0-9a-z]{10}$/);
		expect(one.child(1).attrs.id).toBe('savedid001');
	});

	it('says read-only when something can’t be kept (a schema without unsupported nodes)', () => {
		const small = buildSchema([paragraph, list, blockIds]);
		const read = readDoc(small, page(para(text('a')), table));
		expect(read.readOnly).toBe(true);
		expect(dumpDoc(read.doc)).toBe('p "a"');
		expect(readDoc(schema, { type: 'paragraph' }).readOnly).toBe(true);
	});
});

describe('attributes the schema lacks', () => {
	it('are named, once each, and written back', () => {
		const tone = { type: 'paragraph', attrs: { tone: 'calm' }, content: [{ type: 'text', text: 'a', marks: [{ type: 'link', attrs: { href: '/x', campaign: 'may' } }] }] };
		const json = { type: 'doc', content: [tone, { ...tone, attrs: { tone: 'loud' } }] };
		const read = readDoc(schema, json);
		expect(read.unread.sort()).toEqual(['link.campaign', 'paragraph.tone']);
		expect(read).toMatchObject({ kept: 0, readOnly: false });
		expect(docJSON(read.doc)).toMatchObject(json);
		expect(readDoc(schema, { type: 'doc', content: [] }).unread).toEqual([]);
	});
});

describe('a page just read', () => {
	it('is known to be normal, with its ids, so the first change checks only what it touched', () => {
		const { doc } = readDoc(schema, page(para(text('one')), { type: 'flat_list_item', attrs: { kind: 'bullet', depth: 3 }, content: [text('too deep')] }, para(text('three'))));
		expect(isKnownNormal(doc)).toBe(true);
		const ids = knownIds(doc)!;
		expect([...ids].sort()).toEqual(idBlocks(doc).map((b) => b.id).sort());
		// A copy each time: the editor changes its own.
		ids.clear();
		expect(knownIds(doc)!.size).toBe(3);
		// A document made any other way is worked out whole on its first change, as before.
		expect(isKnownNormal(schema.node('doc', null, [schema.node('paragraph')]))).toBe(false);
		expect(knownIds(schema.node('doc', null, [schema.node('paragraph')]))).toBeUndefined();
	});

	it('types the same on its first change as working the page out whole would', () => {
		const json = page(para(text('one')), para(text('two')), { type: 'flat_list_item', attrs: { kind: 'todo', depth: 0 }, content: [text('three')] });
		const view = editorWith({ node: readDoc(schema, json).doc, tags: {} });
		const before = idBlocks(view.state.doc).map((b) => b.id);
		view.dispatch(view.state.tr.insertText('!', 4));
		const after = idBlocks(view.state.doc).map((b) => b.id);
		expect(after).toEqual(before);
		expect(normalizeDoc(view.state.doc)).toBe(view.state.doc);
		// Enter in the middle: a new block with a new id, the rest kept.
		view.dispatch(view.state.tr.split(4));
		const split = idBlocks(view.state.doc).map((b) => b.id);
		expect(split).toHaveLength(4);
		expect(new Set(split).size).toBe(4);
		expect(split.filter((id) => before.includes(id))).toHaveLength(3);
		view.destroy();
	});
});
