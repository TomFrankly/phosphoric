/**
 * The table nodes: `table` > `table_row` > `table_header` | `table_cell`. A table is one block of
 * its container (it isn't a container itself: its paragraphs aren't blocks the block commands
 * move), so the grip, box select, drag and Markdown treat it whole. Each cell holds paragraphs
 * (`paragraph+`: `inline*` cells break the caret and an empty cell's height), keeps
 * its column's alignment (`align`, which Markdown writes) and prosemirror-tables' span attributes,
 * so its cell selection and commands work. A header row is the first row's cells being
 * `table_header`. Cells let mark and smart-typing rules fire but no block rules
 * (`inputRules: 'inline'`, core/input-rules.ts): `# ` in a cell stays text.
 *
 * Paragraphs in cells, no DOM-only paste rules (a pasted cell's paragraphs stay paragraphs),
 * and the block attributes (id, depth, colour) come from the other extensions' `blockAttrs`.
 *
 * Nothing here imports prosemirror-tables, so a server can build the schema without it.
 */
import type { Node, NodeSpec } from 'prosemirror-model';

export type { CellAlign } from '../../markdown/nodes/table';
import type { CellAlign } from '../../markdown/nodes/table';

/** The most columns or rows a cell spans, HTML's own limit for columns: a table's map has a slot for each. */
const MAX_SPAN = 1000;
const ALIGNS = new Set(['left', 'center', 'right']);

/** A pasted cell's alignment (`style="text-align: …"` or `align`), or null. */
function alignOf(el: HTMLElement): CellAlign {
	const a = (el.style?.textAlign || el.getAttribute('align') || '').toLowerCase();
	return ALIGNS.has(a) ? (a as CellAlign) : null;
}

const span = (el: HTMLElement, name: string) => Math.min(MAX_SPAN, Math.max(1, Math.floor(Number(el.getAttribute(name))) || 1));
/** A saved cell with a span no table has is kept whole as unsupported (model/read.ts), not laid out. */
const checkSpan = (n: unknown) => {
	if (typeof n !== 'number' || !(n >= 0 && n <= MAX_SPAN)) throw new RangeError(`[editor] a cell can't span ${String(n)}`);
};

function cellSpec(tag: 'td' | 'th', role: 'cell' | 'header_cell'): NodeSpec {
	return {
		content: 'paragraph+',
		attrs: { colspan: { default: 1, validate: checkSpan }, rowspan: { default: 1, validate: checkSpan }, colwidth: { default: null }, align: { default: null } },
		tableRole: role,
		isolating: true,
		// Marks and smart typing, no block shortcuts.
		inputRules: 'inline',
		parseDOM: [{ tag, getAttrs: (dom) => ({ align: alignOf(dom as HTMLElement), colspan: span(dom as HTMLElement, 'colspan'), rowspan: span(dom as HTMLElement, 'rowspan') }) }],
		toDOM: (node) => {
			const attrs: Record<string, string> = {};
			if (ALIGNS.has(node.attrs.align)) attrs.style = `text-align: ${node.attrs.align}`;
			if (node.attrs.colspan > 1) attrs.colspan = String(node.attrs.colspan);
			if (node.attrs.rowspan > 1) attrs.rowspan = String(node.attrs.rowspan);
			if (role === 'header_cell') attrs.scope = 'col';
			return [tag, attrs, 0];
		},
	};
}

export const tableNodes: Record<string, NodeSpec> = {
	table: {
		content: 'table_row+',
		group: 'block',
		tableRole: 'table',
		isolating: true,
		parseDOM: [{ tag: 'table' }],
		// The box scrolls a table wider than the page, inside itself.
		toDOM: () => ['div', { class: 'pm-table' }, ['table', ['tbody', 0]]],
	},
	table_row: {
		content: '(table_cell | table_header)+',
		tableRole: 'row',
		parseDOM: [{ tag: 'tr' }],
		toDOM: () => ['tr', 0],
	},
	table_header: cellSpec('th', 'header_cell'),
	table_cell: cellSpec('td', 'cell'),
};

export const isTable = (node: Node | null | undefined): node is Node => node?.type.spec.tableRole === 'table';
export const isCell = (node: Node | null | undefined): node is Node => !!node && (node.type.spec.tableRole === 'cell' || node.type.spec.tableRole === 'header_cell');

/** True when a row is all header cells. */
export function isHeaderRow(row: Node | null | undefined): boolean {
	if (!row?.childCount) return false;
	for (let i = 0; i < row.childCount; i++) if (row.child(i).type.spec.tableRole !== 'header_cell') return false;
	return true;
}

/** True when the table's first row is a header row. */
export const hasHeaderRow = (table: Node): boolean => isHeaderRow(table.firstChild);
