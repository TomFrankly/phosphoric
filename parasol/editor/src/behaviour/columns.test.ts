/**
 * Column lists: made from the `/` menu or by a drop beside a block, a column added by
 * a drop beside a column, a column emptied by a drag removed and a list of one unwrapped, no
 * columns in a column, widths, and Markdown. A column's own blocks behave as the page's do:
 * behaviour/containers.test.ts runs every block operation "in a column". The pointer side (which
 * edge, the vertical line, the resize handle) is apps/catalog/tests and a real browser.
 */
import type { Node as PMNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { buildSchema } from '../core/schema';
import { dropBlocks, type DropTarget } from '../extensions/block-handles';
import { columnsWith, insertColumns, resizeAt, setWidths } from '../extensions/columns';
import { undo } from '../extensions/history';
import { fromMarkdown, writeMarkdown } from '../markdown';
import { blockPos } from '../model/blocks';
import { idBlocks } from '../model/ids';
import { normalizeDoc } from '../model/normalize';
import { docFrom, pageExtensions, schema } from '../presets/page';
import { builders, column, columns, doc, dumpDoc, editorWith, expectDoc, h1, p, quote, type TaggedDoc } from '../testing';

/** Where child `i` of the document starts. */
const top = (v: EditorView, i: number) => blockPos(v.state.doc, i);
/** Where column `c` of the list at child `list` starts (the column node itself). */
const col = (v: EditorView, list: number, c: number) => top(v, list) + 1 + blockPos(v.state.doc.child(list), c);
/** Where block `i` of that column starts. */
const inCol = (v: EditorView, list: number, c: number, i: number) => col(v, list, c) + 1 + blockPos(v.state.doc.child(list).child(c), i);
const drop = (v: EditorView, from: number[], target: DropTarget, copy = false) => {
	const tr = dropBlocks(v.state, from, target, { copy });
	if (tr) v.dispatch(tr);
	return !!tr;
};
const widths = (v: EditorView, list: number) => {
	const out: number[] = [];
	v.state.doc.child(list).forEach((c) => out.push(c.attrs.width));
	return out;
};
/** An editor over a page read from JSON, so its blocks have ids from the start. */
const opened = (built: TaggedDoc) => editorWith({ node: docFrom((built.node as PMNode).toJSON()), tags: {} });

describe('the normalizer', () => {
	const fixed = (t: TaggedDoc) => dumpDoc(normalizeDoc(t.node));

	it('leaves a list of two columns as it is', () => {
		const d = doc(columns(column(p('a')), column(p('b')))).node;
		expect(normalizeDoc(d)).toBe(d);
	});

	it('unwraps a list left with one column into its blocks', () => {
		expect(fixed(doc(p('x'), columns(column(p('a'), p('b'))), p('y')))).toBe(dumpDoc(doc(p('x'), p('a'), p('b'), p('y')).node));
	});

	it('unwraps a list inside a column (no columns in columns)', () => {
		const nested = doc(columns(column(p('a'), columns(column(p('b')), column(p('c')))), column(p('d'))));
		expect(fixed(nested)).toBe(dumpDoc(doc(columns(column(p('a'), p('b'), p('c')), column(p('d')))).node));
	});

	it('keeps a list inside a column when the columns nest', () => {
		const nesting = buildSchema([...pageExtensions.filter((e) => e.name !== 'columns'), columnsWith({ nested: true })]);
		const b = builders(nesting);
		const d = b.doc(b.columns(b.column(b.p('a'), b.columns(b.column(b.p('b')), b.column(b.p('c')))), b.column(b.p('d')))).node;
		expect(normalizeDoc(d)).toBe(d);
	});

	it('removes a column with nothing in it, then unwraps the one left', () => {
		const hollow = schema.nodes.column.create(null, schema.nodes.blockquote.create(null, []));
		const d = schema.node('doc', null, [schema.nodes.column_list.create(null, [hollow, column(p('a')).nodes[0]])]);
		expect(dumpDoc(normalizeDoc(d))).toBe(dumpDoc(doc(p('a')).node));
	});
});

describe('2 columns and 3 columns (the / menu)', () => {
	it('take an empty line’s place, with the caret in the first column', () => {
		const v = editorWith(doc(p('a'), p('<>')));
		insertColumns(2)(v.state, v.dispatch);
		expectDoc(v, doc(p('a'), columns(column(p('<>')), column(p('')))));
	});

	it('go after a line with text, at its depth', () => {
		const v = editorWith(doc(p('a'), p(1, 'b<>')));
		insertColumns(3)(v.state, v.dispatch);
		expectDoc(v, doc(p('a'), p(1, 'b'), columns(1, column(p('<>')), column(p('')), column(p('')))));
	});

	it('never go inside a column', () => {
		const v = editorWith(doc(columns(column(p('a<>')), column(p('b')))));
		expect(insertColumns(2)(v.state, v.dispatch)).toBe(false);
	});

	it('are on the / menu', async () => {
		const { slashItemsOf } = await import('../core/runtime');
		const v = editorWith(doc(p('<>')));
		expect(slashItemsOf(v.state).filter((i) => i.id.startsWith('columns')).map((i) => i.label)).toEqual(['2 columns', '3 columns']);
	});
});

describe('a drop beside a block makes columns', () => {
	it('on its right edge: the block left, the dropped blocks right', () => {
		const v = editorWith(doc(p('a'), p('b'), p('c')));
		drop(v, [top(v, 0)], { at: top(v, 2), depth: null, beside: 'right' });
		expectDoc(v, doc(p('b'), columns(column(p('c')), column(p('a')))));
	});

	it('on its left edge: the dropped blocks left, at depth 0, nested ones kept under the first', () => {
		const v = editorWith(doc(p('a'), p(1, 'a1'), h1('b')));
		drop(v, [top(v, 0), top(v, 1)], { at: top(v, 2), depth: null, beside: 'left' });
		expectDoc(v, doc(columns(column(p('a'), p(1, 'a1')), column(h1('b')))));
	});

	it('the list takes the block’s depth, the block its column’s top', () => {
		const v = editorWith(doc(p('x'), p(1, 'b'), p('a')));
		drop(v, [top(v, 2)], { at: top(v, 1), depth: null, beside: 'right' });
		expectDoc(v, doc(p('x'), columns(1, column(p('b')), column(p('a')))));
	});

	it('inside a quote', () => {
		const v = editorWith(doc(quote(p('a'), p('b'))));
		const q = top(v, 0) + 1;
		drop(v, [q], { at: q + v.state.doc.child(0).child(0).nodeSize, depth: null, beside: 'right' });
		expectDoc(v, doc(quote(columns(column(p('b')), column(p('a'))))));
	});

	it('keeps the blocks’ ids, is one undo step', () => {
		const v = opened(doc(p('a'), p('b')));
		const before = idBlocks(v.state.doc).map((b) => b.id);
		drop(v, [top(v, 0)], { at: top(v, 1), depth: null, beside: 'left' });
		const after = idBlocks(v.state.doc).filter((b) => b.node.isTextblock).map((b) => b.id);
		expect(after).toEqual(before);
		undo(v.state, v.dispatch);
		expectDoc(v, doc(p('a'), p('b')));
	});

	it('with Alt, a copy goes beside and the blocks stay', () => {
		const v = editorWith(doc(p('a'), p('b')));
		drop(v, [top(v, 0)], { at: top(v, 1), depth: null, beside: 'right' }, true);
		expectDoc(v, doc(p('a'), columns(column(p('b')), column(p('a')))));
	});

	it('never beside a dragged block, and never a column list into a column', () => {
		const v = editorWith(doc(p('a'), p(1, 'a1')));
		expect(drop(v, [top(v, 0)], { at: top(v, 1), depth: null, beside: 'right' })).toBe(false);
		const w = editorWith(doc(columns(column(p('a')), column(p('b'))), p('c')));
		expect(drop(w, [top(w, 0)], { at: col(w, 0, 1), depth: null, beside: 'right' })).toBe(false);
	});
});

describe('a drop beside a column adds a column', () => {
	it('on its right, with an average share (the others give up a little each)', () => {
		const v = editorWith(doc(columns(column(2, p('a')), column(p('b'))), p('c')));
		drop(v, [top(v, 1)], { at: col(v, 0, 0), depth: null, beside: 'right' });
		expectDoc(v, doc(columns(column(2, p('a')), column(1.5, p('c')), column(p('b')))));
	});

	it('on its left, from another column', () => {
		const v = editorWith(doc(columns(column(p('a'), p('a2')), column(p('b')))));
		drop(v, [inCol(v, 0, 0, 1)], { at: col(v, 0, 0), depth: null, beside: 'left' });
		expectDoc(v, doc(columns(column(p('a2')), column(p('a')), column(p('b')))));
	});

	it('a column’s every block dragged to the other side of the list: the columns swap', () => {
		const v = editorWith(doc(columns(column(p('a')), column(p('b')))));
		drop(v, [inCol(v, 0, 0, 0)], { at: col(v, 0, 1), depth: null, beside: 'right' });
		expectDoc(v, doc(columns(column(p('b')), column(p('a')))));
	});

	it('nowhere when a column’s every block goes to its own edge, or the facing edge next to it', () => {
		const v = editorWith(doc(columns(column(p('a')), column(p('b')))));
		expect(drop(v, [inCol(v, 0, 0, 0)], { at: col(v, 0, 0), depth: null, beside: 'right' })).toBe(false);
		expect(drop(v, [inCol(v, 0, 0, 0)], { at: col(v, 0, 1), depth: null, beside: 'left' })).toBe(false);
	});
});

describe('a column emptied by a drag', () => {
	it('is removed; with one column left, the list unwraps', () => {
		const v = editorWith(doc(columns(column(p('a')), column(p('b'))), p('c')));
		drop(v, [inCol(v, 0, 0, 0)], { at: top(v, 1) + v.state.doc.child(1).nodeSize, depth: null });
		expectDoc(v, doc(p('b'), p('c'), p('a')));
	});

	it('into the column beside it: the blocks join it and the list unwraps', () => {
		const v = editorWith(doc(columns(column(p('a')), column(p('b')))));
		drop(v, [inCol(v, 0, 0, 0)], { at: inCol(v, 0, 1, 1), depth: null });
		expectDoc(v, doc(p('b'), p('a')));
	});

	it('of three: the other two stay a list', () => {
		const v = editorWith(doc(columns(column(p('a')), column(p('b')), column(p('c'))), p('d')));
		drop(v, [inCol(v, 0, 1, 0)], { at: top(v, 1), depth: null });
		expectDoc(v, doc(columns(column(p('a')), column(p('c'))), p('b'), p('d')));
	});

	it('undoes in one step', () => {
		const v = editorWith(doc(columns(column(p('a')), column(p('b')))));
		drop(v, [inCol(v, 0, 0, 0)], { at: inCol(v, 0, 1, 1), depth: null });
		undo(v.state, v.dispatch);
		expectDoc(v, doc(columns(column(p('a')), column(p('b')))));
	});

	it('a block dragged in from the page lands among a column’s blocks', () => {
		const v = editorWith(doc(p('x'), columns(column(p('a')), column(p('b')))));
		drop(v, [top(v, 0)], { at: inCol(v, 1, 1, 0), depth: null });
		expectDoc(v, doc(columns(column(p('a')), column(p('x'), p('b')))));
	});
});

describe('widths', () => {
	const o = { px: 600, minPx: 64, snapPx: 10 };

	it('the boundary follows the pointer, the two beside it share what they had', () => {
		expect(resizeAt([1, 1], 0, 0.4, o)).toEqual([0.8, 1.2]);
		expect(resizeAt([1, 1, 1], 1, 0.5, o)).toEqual([1, 0.5, 1.5]);
	});

	it('snaps to halves and thirds', () => {
		expect(resizeAt([1, 1], 0, 0.34, o)).toEqual([0.6667, 1.3333]);
		expect(resizeAt([0.5, 1.5], 0, 0.505, o)).toEqual([1, 1]);
	});

	it('keeps each column at least the least width', () => {
		expect(resizeAt([1, 1], 0, 0.01, o)).toEqual([0.2133, 1.7867]);
		expect(resizeAt([1, 1], 0, 0.99, o)).toEqual([1.7867, 0.2133]);
	});

	it('land as one undo step', () => {
		const v = editorWith(doc(columns(column(p('a')), column(p('b')))));
		v.dispatch(setWidths(v.state, top(v, 0), [2, 1])!);
		expect(widths(v, 0)).toEqual([2, 1]);
		undo(v.state, v.dispatch);
		expect(widths(v, 0)).toEqual([1, 1]);
		expect(setWidths(v.state, top(v, 0), [1, 1])).toBe(null);
	});
});

describe('Markdown', () => {
	const md = (t: TaggedDoc) => writeMarkdown(t.node);

	it('writes container directives, widths only when uneven', () => {
		expect(md(doc(columns(column(p('a'), p('a2')), column(p('b')))))).toBe('::::columns\n:::column\na\n\na2\n:::\n:::column\nb\n:::\n::::\n');
		expect(md(doc(columns(column(2, p('a')), column(p('b')))))).toBe('::::columns\n:::column{width=0.6667}\na\n:::\n:::column{width=0.3333}\nb\n:::\n::::\n');
	});

	it('reads back what it writes', () => {
		for (const t of [doc(p('x'), columns(column(h1('a'), p('a2')), column(2, quote(p('q'))), column(p('c'))), p('y')), doc(columns(1, column(p('a')), column(p('b'))))]) {
			const back = fromMarkdown(md(t), schema);
			expect(writeMarkdown(back)).toBe(md(t));
		}
	});

	it('reads a column’s blocks as a page’s, a code fence’s colons as code', () => {
		const text = '::::columns\n:::column\n# Title\n\n- row\n:::\n:::column\n```\n:::\n```\n:::\n::::';
		expect(dumpDoc(fromMarkdown(text, schema))).toBe(dumpDoc(normalizeDoc(doc(columns(column(h1('Title'), builders(schema).bullet('row')), column(builders(schema).code(':::')))).node)));
	});

	it('keeps text between the columns as a column of its own', () => {
		const back = fromMarkdown('::::columns\nloose\n:::column\nb\n:::\n::::', schema);
		expect(writeMarkdown(back)).toBe('::::columns\n:::column\nloose\n:::\n:::column\nb\n:::\n::::\n');
	});

	it('escapes a paragraph line that would read as columns', () => {
		expect(md(doc(p('::::columns')))).not.toBe('::::columns\n');
	});
});
