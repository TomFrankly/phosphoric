/**
 * Tables in Markdown: cells hold paragraphs. The tests read and write over the docs test schema (the page preset with
 * tables, toggles, callouts, footnotes and a docs host's directives, testing/markdown-nodes.ts).
 */
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { fromMarkdown as read, markdownToNodes as readNodes, writeMarkdown as toMarkdown } from '.';
import { createTable } from './nodes/table';
import { docsSchema as schema } from '../testing/markdown-nodes';

const fromMarkdown = (md: string) => read(md, schema);
const markdownToNodes = (md: string) => readNodes(md, schema);

const { nodes, marks } = schema;

/** Markdown that comes back exactly as it went in, and reads as the same document after. */
function roundTrip(md: string) {
	const d = fromMarkdown(md);
	expect(toMarkdown(d)).toBe(md);
	expect(fromMarkdown(toMarkdown(d)).eq(d)).toBe(true);
	return d;
}
const cells = (table: PMNode) => Array.from({ length: table.childCount }, (_, r) => Array.from({ length: table.child(r).childCount }, (_, c) => table.child(r).child(c)));
const texts = (table: PMNode) => cells(table).map((r) => r.map((c) => c.textContent));

describe('tables in markdown', () => {
	it('round-trips a table with a header row', () => {
		const d = roundTrip('Before.\n\n| Name   | Size |\n| ------ | ---- |\n| Canvas | 1080 |\n| Cell   | 4    |\n\nAfter.\n');
		const table = d.child(1);
		expect(table.type).toBe(nodes.table);
		expect(texts(table)).toEqual([
			['Name', 'Size'],
			['Canvas', '1080'],
			['Cell', '4'],
		]);
		expect(cells(table)[0].every((c) => c.type === nodes.table_header)).toBe(true);
		expect(cells(table)[1].every((c) => c.type === nodes.table_cell)).toBe(true);
	});

	it('round-trips column alignment', () => {
		const d = roundTrip('| Left | Middle | Right |\n| :--- | :----: | ----: |\n| a    | b      |     c |\n');
		expect(cells(d.firstChild!).map((r) => r.map((c) => c.attrs.align))).toEqual([
			['left', 'center', 'right'],
			['left', 'center', 'right'],
		]);
	});

	it('round-trips formatting, line breaks and pipes in cells', () => {
		const d = roundTrip('| What                | Where               |\n| ------------------- | ------------------- |\n| **Bold** and `a\\|b` | [Docs](https://x.y) |\n| one<br>two          | a \\| b              |\n');
		// A cell holds paragraphs; the cell's line is its first.
		const [, [what, where], [lines, pipe]] = cells(d.firstChild!).map((r) => r.map((c) => c.firstChild!));
		expect(what.child(0).marks[0].type).toBe(marks.strong);
		expect(what.lastChild!.text).toBe('a|b');
		expect(what.lastChild!.marks[0].type).toBe(marks.code);
		expect(where.firstChild!.marks[0].attrs.href).toBe('https://x.y');
		expect(lines.child(1).type).toBe(nodes.hard_break);
		expect(pipe.textContent).toBe('a | b');
	});

	it('writes a table without a header row with an empty one, and reads that back as none', () => {
		const table = createTable(schema, { header: false, cells: [[[schema.text('a')], [schema.text('b')]]] });
		const md = toMarkdown(nodes.doc.create(null, [table]));
		expect(md).toBe('|     |     |\n| --- | --- |\n| a   | b   |\n');
		const back = fromMarkdown(md).firstChild!;
		expect(back.childCount).toBe(1);
		expect(back.eq(table)).toBe(true);
	});

	it('fills short rows, and widens the table for cells past the header', () => {
		const t = fromMarkdown('a | b | c\n--|--|--\n1\n1 | 2 | 3 | 4\n').firstChild!;
		expect(texts(t)).toEqual([
			['a', 'b', 'c', ''],
			['1', '', '', ''],
			['1', '2', '3', '4'],
		]);
	});

	it('ends a table at a blank line or another block, and leaves look-alikes as text', () => {
		const d = fromMarkdown('| a |\n| --- |\n| 1 |\n# Next\n\nNot | a table\n\n| a | b |\n| --- |\n');
		expect(d.child(0).type).toBe(nodes.table);
		expect(d.child(0).childCount).toBe(2);
		expect(d.child(1).type).toBe(nodes.heading);
		expect(d.child(2).textContent).toBe('Not | a table');
		// A delimiter row narrower than the header: not a table.
		expect(d.child(3).type).toBe(nodes.paragraph);
	});

	it('starts a table straight after a paragraph line', () => {
		const d = fromMarkdown('Sizes:\n| a | b |\n| - | - |\n| 1 | 2 |\n');
		expect(d.child(0).textContent).toBe('Sizes:');
		expect(d.child(1).type).toBe(nodes.table);
	});

	it('reads a pasted markdown table', () => {
		const out = markdownToNodes('Intro\n\n| Key | Value |\n|-----|-------|\n| **a** | 1 |\n')!;
		expect(out.map((n) => n.type.name)).toEqual(['paragraph', 'table']);
		expect(texts(out[1])).toEqual([
			['Key', 'Value'],
			['a', '1'],
		]);
		expect(out[1].child(1).child(0).firstChild!.firstChild!.marks[0].type).toBe(marks.strong);
	});
});
