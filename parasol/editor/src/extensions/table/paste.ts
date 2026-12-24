/**
 * Pasting with tables. Two handlers in the paste pipeline (extensions/paste):
 *
 *   975 cells       inside a table: copied cells, an HTML table or a table in plain text go into
 *                   the cells from the caret's on (prosemirror-tables' `handlePaste`, which also
 *                   fills a selection of cells); anything else lands in the cell as paragraphs,
 *                   never as blocks that would split the table. Pictures, clips and players, which a
 *                   cell can't hold, go under the table, and the editor says so.
 *   295 text-table  elsewhere: plain text that is a table (tabs, lined-up columns, pipe rows with
 *                   no delimiter row: text-tables.ts) lands as a table. A Markdown pipe table is
 *                   the Markdown paste's (290); an HTML table, the HTML paste's.
 */
import { Fragment, Slice, type Node, type Schema } from 'prosemirror-model';
import { handlePaste as pasteCells, isInTable } from 'prosemirror-tables';
import type { EditorView } from 'prosemirror-view';
import type { PasteHandler } from '../../core/extension';
import { runtimeOf } from '../../core/runtime';
import { looksLikeMarkdown, placeBlocks, textToBlocks } from '../paste';
import { keepHeader, tableAround } from './model';
import { hasHeaderRow } from './schema';
import { underTable } from '../../model/blocks';
import { textTable } from './text-tables';

/** The text blocks of `nodes` as paragraphs (a heading's or a row's text kept with its marks); blocks with no text dropped. */
export function asParagraphs(nodes: readonly Node[], schema: Schema): Node[] {
	const out: Node[] = [];
	const visit = (node: Node) => {
		if (node.isTextblock) {
			const code = node.type.spec.code;
			out.push(schema.nodes.paragraph.create(null, code ? (node.textContent ? schema.text(node.textContent) : null) : node.content));
		} else if (node.isInline) {
			const last = out[out.length - 1];
			if (last) out[out.length - 1] = last.copy(last.content.addToEnd(node));
			else out.push(schema.nodes.paragraph.create(null, node));
		} else node.forEach(visit);
	};
	nodes.forEach(visit);
	return out;
}

/** The pictures, clips and other blocks without text among `nodes`, which a cell can't hold (a divider is left out). */
function withoutText(nodes: readonly Node[]): Node[] {
	const out: Node[] = [];
	const visit = (node: Node) => {
		if (node.isInline || node.isTextblock) return;
		if (!node.isAtom) node.forEach(visit);
		else if (node.type.name !== 'horizontal_rule') out.push(node);
	};
	nodes.forEach(visit);
	return out;
}

/** A table in text as cells to paste: plain cells (the table pasted into keeps its own header row). */
function tableSlice(table: Node): Slice {
	const { table_cell } = table.type.schema.nodes;
	const rows: Node[] = [];
	table.forEach((row) => {
		const cells: Node[] = [];
		row.forEach((cell) => void cells.push(cell.type === table_cell ? cell : table_cell.create(cell.attrs, cell.content, cell.marks)));
		rows.push(row.copy(Fragment.from(cells)));
	});
	return new Slice(Fragment.from(table.copy(Fragment.from(rows))), 0, 0);
}

const markdownOn = (view: EditorView) => runtimeOf(view.state)?.ctx.options.markdownText !== false;

function pasteInTable(view: EditorView, event: ClipboardEvent, slice: Slice): boolean {
	if (!isInTable(view.state)) return false;
	const html = event.clipboardData?.getData('text/html') ?? '';
	const text = event.clipboardData?.getData('text/plain') ?? '';
	const { schema } = view.state;
	// A table in plain text (no HTML table with it): its cells.
	const fromText = !/<table/i.test(html) && text ? textTable(text, schema, { markdown: markdownOn(view) }) : null;
	const table = tableAround(view.state.selection.$head);
	const header = !!table && hasHeaderRow(table.node);
	if (pasteCells(view, event, fromText ? tableSlice(fromText) : slice)) {
		// Copied cells come with their own kind (a header cell, a plain one): the table keeps its header row as it was.
		if (table) {
			const tr = keepHeader(view.state.tr, table.pos, header);
			if (tr.docChanged) view.dispatch(tr);
		}
		return true;
	}
	if (view.state.selection.$from.parent.type.spec.code) return false;
	// Anything else: as paragraphs in the cell, the first joining the caret's line.
	let nodes: Node[] = [];
	if (!html && text && markdownOn(view) && looksLikeMarkdown(text)) nodes = textToBlocks(text, schema) ?? [];
	else slice.content.forEach((n) => void nodes.push(n));
	const paragraphs = asParagraphs(nodes, schema);
	const under = withoutText(nodes);
	// A picture that came as a file is stored first (the media extension's paste, which puts it under the table too).
	if (!paragraphs.length && (!under.length || (event.clipboardData?.files?.length && !/data-src=/.test(html)))) return false;
	const tr = view.state.tr;
	if (paragraphs.length) tr.replaceSelection(new Slice(Fragment.from(paragraphs), 1, 1));
	if (under.length && table) {
		const at = tr.mapping.map(table.pos, -1);
		tr.insert(at + tr.doc.nodeAt(at)!.nodeSize, under);
	}
	view.dispatch(tr.scrollIntoView());
	if (under.length) runtimeOf(view.state)?.ctx.options.onerror?.(underTable(under[0].type.name === 'image', under.length > 1));
	return true;
}

function pasteTextTable(view: EditorView, event: ClipboardEvent): boolean {
	const html = event.clipboardData?.getData('text/html') ?? '';
	const text = event.clipboardData?.getData('text/plain') ?? '';
	if (!text || /<table/i.test(html) || view.state.selection.$from.parent.type.spec.code) return false;
	// The Markdown pipe table is the Markdown paste's; the plain forms are read here.
	if (/^[^\S\n]*(?:\|[^\S\n]*)?:?-+:?[^\S\n]*\|/m.test(text)) return false;
	const table = textTable(text, view.state.schema, { markdown: markdownOn(view) });
	if (!table) return false;
	placeBlocks(view, [table]);
	return true;
}

export const cellPaste: PasteHandler = { name: 'cells', priority: 975, handlePaste: pasteInTable };
export const textTablePaste: PasteHandler = { name: 'text-table', priority: 295, handlePaste: pasteTextTable };
