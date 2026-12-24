/**
 * Tables in Markdown, for the table extension to use as its `markdown` when it lands. Pipe
 * tables, as GitHub writes them:
 *
 *   | Name   | Size |
 *   | :----- | ---: |
 *   | Canvas | 1080 |
 *
 * The delimiter row sets each column's alignment (`:--`, `:-:`, `--:`). A line break in a cell is
 * written `<br>`, and a `|` in a cell `\|`. Markdown's first row is always a header, so a table
 * without a header row is written with an empty one, and an empty header row reads back as none.
 *
 * Nodes: `table` > `table_row` > `table_header` | `table_cell`, each cell with an `align` (left,
 * center, right or null). A cell holds paragraphs (extensions/table) or, in a schema whose
 * cells hold inline text, the text itself; a cell's paragraphs are
 * written as lines joined by `<br>`, and read back as one paragraph with line breaks.
 */
import type { Node, NodeType, Schema } from 'prosemirror-model';
import type { MarkdownRules } from '../../core/markdown';

export type CellAlign = 'left' | 'center' | 'right' | null;

// ── Reading ─────────────────────────────────────────────────────────────────────────────────

/** A line's cells: split on pipes that aren't escaped, without the pipes at either end. Null if it has no pipe. */
function splitRow(line: string): string[] | null {
	const s = line.trim();
	const cells: string[] = [];
	let cell = '';
	let pipes = 0;
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if (c === '\\' && i + 1 < s.length) {
			cell += c + s[i + 1];
			i++;
			continue;
		}
		if (c === '|') {
			pipes++;
			cells.push(cell);
			cell = '';
			continue;
		}
		cell += c;
	}
	cells.push(cell);
	if (!pipes) return null;
	if (s.startsWith('|')) cells.shift();
	if (s.endsWith('|') && !s.endsWith('\\|')) cells.pop();
	return cells.map((c) => c.trim());
}

const DELIM = /^:?-+:?$/;

/** The delimiter row's alignments, or null if the line isn't one. */
function delimiterRow(line: string): CellAlign[] | null {
	if (!line.includes('|') && !line.includes('-')) return null;
	const cells = splitRow(line);
	if (!cells?.length || !cells.every((c) => DELIM.test(c))) return null;
	return cells.map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : null));
}

/** `\|` in a cell is a pipe (inside code too, as GitHub reads it); other escapes stay for the inline reader. */
function unescapePipes(cell: string): string {
	let out = '';
	for (let i = 0; i < cell.length; i++) {
		if (cell[i] === '\\' && i + 1 < cell.length) {
			out += cell[i + 1] === '|' ? '|' : cell[i] + cell[i + 1];
			i++;
		} else out += cell[i];
	}
	return out;
}

/** True when a table starts at line `i`: a row of cells, then a delimiter row as wide. */
export function isTableStart(lines: readonly string[], i: number): boolean {
	const head = splitRow(lines[i] ?? '');
	const delim = i + 1 < lines.length ? delimiterRow(lines[i + 1]) : null;
	return !!head && !!delim && head.length === delim.length;
}

/** A cell of `type` holding this inline content: in a paragraph when the cell holds blocks. */
export function createCell(type: NodeType, attrs: Record<string, unknown> | null, inline: readonly Node[] | null): Node {
	const paragraph = type.schema.nodes.paragraph;
	if (paragraph && type.contentMatch.matchType(paragraph)) return type.create(attrs, paragraph.create(null, inline?.length ? inline : null));
	return type.create(attrs, inline?.length ? inline : null);
}

/** A table of these cells (each cell's inline content, row by row), the first row a header if `header`. */
export function createTable(schema: Schema, o: { header: boolean; cells: (readonly Node[])[][]; aligns?: CellAlign[] }): Node {
	const { table, table_row, table_cell, table_header } = schema.nodes;
	const cols = Math.max(1, ...o.cells.map((r) => r.length));
	const rows = o.cells.map((row, r) => {
		const type = o.header && r === 0 ? table_header : table_cell;
		return table_row.create(null, Array.from({ length: cols }, (_, c) => createCell(type, { align: o.aligns?.[c] ?? null }, row[c] ?? null)));
	});
	return table.create(null, rows);
}

// ── Writing ─────────────────────────────────────────────────────────────────────────────────

const isHeaderRow = (row: Node) => row.childCount > 0 && Array.from({ length: row.childCount }, (_, i) => row.child(i)).every((c) => c.type.name === 'table_header');

/** A column's alignment: its first cell that has one. */
function columnAlign(table: Node, col: number): CellAlign {
	for (let r = 0; r < table.childCount; r++) {
		const row = table.child(r);
		const a = col < row.childCount ? (row.child(col).attrs.align as CellAlign) : null;
		if (a) return a;
	}
	return null;
}

/** Display width, so a column of wide characters still lines up roughly. */
const width = (s: string) => [...s].length;

/** A table as a pipe table. `inline` writes a cell's content (a line break as `<br>`). */
export function writeTable(table: Node, inline: (cell: Node) => string): string {
	const rows: string[][] = [];
	table.forEach((row) => {
		const cells: string[] = [];
		row.forEach((cell) => {
			cells.push(inline(cell).replace(/\n/g, ' ').replace(/\|/g, '\\|').trim());
			// Markdown can't span: the cells a span covers are written empty.
			for (let k = 1; k < Number(cell.attrs.colspan ?? 1); k++) cells.push('');
		});
		rows.push(cells);
	});
	if (!rows.length) return '';
	const cols = Math.max(1, ...rows.map((r) => r.length));
	const padded = rows.map((r) => [...r, ...Array<string>(cols - r.length).fill('')]);
	const header = isHeaderRow(table.child(0)) ? padded.shift()! : Array<string>(cols).fill('');
	const aligns = Array.from({ length: cols }, (_, c) => columnAlign(table, c));
	const widths = Array.from({ length: cols }, (_, c) => Math.max(3, ...[header, ...padded].map((r) => width(r[c]))));
	const pad = (s: string, c: number) => (aligns[c] === 'right' ? ' '.repeat(widths[c] - width(s)) + s : s + ' '.repeat(widths[c] - width(s)));
	const line = (r: string[]) => `| ${r.map(pad).join(' | ')} |`;
	const delim = aligns.map((a, c) => {
		const n = widths[c];
		return a === 'center' ? `:${'-'.repeat(n - 2)}:` : a === 'right' ? `${'-'.repeat(n - 1)}:` : a === 'left' ? `:${'-'.repeat(n - 1)}` : '-'.repeat(n);
	});
	return [line(header), `| ${delim.join(' | ')} |`, ...padded.map(line)].join('\n');
}

/** A cell's text blocks (its paragraphs), or the cell itself when it holds inline text. */
function cellLines(cell: Node): Node[] {
	if (cell.inlineContent) return [cell];
	const out: Node[] = [];
	cell.descendants((n) => (n.isTextblock ? (out.push(n), false) : true));
	return out;
}

export const tableMarkdown: MarkdownRules = {
	blocks: [
		{
			name: 'table',
			// 20: after footnotes (30), before lists (10).
			priority: 20,
			starts: isTableStart,
			parse(lines, at, md) {
				const head = splitRow(lines[at])!;
				const aligns = delimiterRow(lines[at + 1])!;
				const read: string[][] = [head];
				let j = at + 2;
				// Rows go on until a blank line, or a line that starts another block.
				for (; j < lines.length && lines[j].trim() && !md.blockAt(lines, j); j++) {
					read.push(splitRow(lines[j]) ?? [lines[j].trim()]);
				}
				// The table is as wide as its widest row, the header's missing cells empty with the rest:
				// a cell past the header's is text someone wrote, though Markdown's readers leave it out.
				const cols = Math.max(...read.map((r) => r.length));
				const rows = read.map((r) => Array.from({ length: cols }, (_, k) => r[k] ?? ''));
				const header = head.some((c) => c !== '');
				const body = header ? rows : rows.slice(1);
				if (!body.length) body.push(rows[0].map(() => ''));
				const cells = body.map((r) => r.map((c) => md.inline(unescapePipes(c))));
				return { node: createTable(md.schema, { header, cells, aligns }), lines: j - at };
			},
		},
	],
	write: {
		table: (node, md) => writeTable(node, (cell) => cellLines(cell).map((line) => md.inline(line, '<br>')).join('<br>')),
	},
};
