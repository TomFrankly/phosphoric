/**
 * Plain text that is a table, as a table node: a Markdown pipe table (by the Markdown reader, with
 * its alignment), pipe rows with no delimiter row (`| a | b |` on every line), tab-separated rows
 * (a spreadsheet's or a terminal's copy) and columns lined up with two or more spaces (Notion's
 * and many apps' plain-text copy of a table: three rows at least, so two sentences with a double
 * space don't become one). The first row is the header row, as the Markdown reader makes it.
 * Only text that is one table and nothing else counts.
 *
 * Tabs are read apart from the aligned and pipe forms, so an empty cell stays a cell.
 */
import type { Node, Schema } from 'prosemirror-model';
import { createTable } from '../../markdown/nodes/table';
import { inlineMarkdown, markdownToNodes } from '../../markdown/parse';
import { isTable } from './schema';

/** The non-blank lines, if they are one run with no blank line between them. */
function oneRun(text: string): string[] | null {
	const lines = text.replace(/\r\n?/g, '\n').replace(/^\s*\n|\n\s*$/g, '').split('\n');
	return lines.length && lines.every((l) => l.trim()) ? lines : null;
}

/** `| a | b |`: the cells, or null when the line isn't a pipe row. */
function pipeRow(line: string): string[] | null {
	const t = line.trim();
	if (t.length < 3 || !t.startsWith('|') || !t.endsWith('|') || t.endsWith('\\|')) return null;
	return t.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
}

const aligned = (line: string) => line.trim().split(/\s{2,}/).map((c) => c.trim()).filter(Boolean);

/** Rows of a table that isn't Markdown, or null. */
function plainRows(lines: string[]): { rows: string[][]; markdown: boolean } | null {
	const pipes = lines.map(pipeRow);
	if (lines.length >= 2 && pipes.every((r) => r && r.length >= 2)) return { rows: pipes as string[][], markdown: true };
	if (lines.length >= 2 && lines.every((l) => l.includes('\t'))) {
		const rows = lines.map((l) => l.replace(/^\s+|\s+$/g, (s) => s.replace(/[^\t]/g, '')).split('\t').map((c) => c.trim()));
		if (rows.every((r) => r.length >= 2)) return { rows, markdown: false };
	}
	if (lines.length >= 3 && !lines.some((l) => l.includes('|'))) {
		const rows = lines.map(aligned);
		const widths = rows.map((r) => r.length);
		if (Math.min(...widths) >= 2 && Math.max(...widths) - Math.min(...widths) <= 1) return { rows, markdown: false };
	}
	return null;
}

/** The table `text` is, or null. `markdown: false` leaves the pipe forms (Markdown) out. */
export function textTable(text: string, schema: Schema, { markdown = true } = {}): Node | null {
	if (!schema.nodes.table) return null;
	const lines = oneRun(text);
	if (!lines || lines.length < 2) return null;
	if (markdown) {
		const read = markdownToNodes(lines.join('\n'), schema);
		if (read?.length === 1 && isTable(read[0])) return read[0];
	}
	const plain = plainRows(lines);
	if (!plain || (plain.markdown && !markdown)) return null;
	const cells = plain.rows.map((row) => row.map((c) => (plain.markdown ? inlineMarkdown(c, schema) : c ? [schema.text(c)] : [])));
	return createTable(schema, { header: true, cells });
}
