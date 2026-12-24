/**
 * Column lists: blocks side by side. A `column_list` block holds two or more
 * `column`s; each column is a container (model/blocks.ts), so its blocks move, nest, number,
 * select and take the `/` menu as the page's do, each with its own grip. Columns are made from the
 * `/` menu (2 columns, 3 columns) or by dropping a block on another block's left or right edge
 * (block-handles' target.ts and columns.ts, landing through `placeBeside`); dropping on a column's
 * edge adds a column. The handle between two columns resizes them (resize.ts). A list left with
 * one column unwraps and a list inside a column unwraps (the normalizer, by the specs'
 * `minChildren` and `unwrapInside`); `columnsWith({ nested: true })` leaves the second out for a
 * host whose columns nest. Markdown: container directives (markdown.ts).
 *
 * Notion's column lists are the model.
 */
import type { Extension } from '../../core/extension';
import { keptAttributes } from '../../markdown/attributes';
import { insertColumns } from './commands';
import { columnsMarkdown } from './markdown';
import { COLUMN } from './model';
import { columnsResizePlugin } from './resize';
import { ColumnView } from './view';

export { insertColumns, setWidths } from './commands';
export { blocksFitColumn, columnsAllowedAt, hasColumns, isColumn, isColumnList, makeColumnList, placeBeside, widthOf, widthsOf, type Side } from './model';
export { resizeAt, shares, SNAPS } from './widths';

/** Columns, nesting or not. */
export function columnsWith({ nested = false }: { nested?: boolean } = {}): Extension {
	return {
		name: 'columns',
		requires: ['paragraph'],
		markdown: columnsMarkdown,
		nodes: {
			column_list: {
				// Permissive: any number of columns reads; the normalizer unwraps a list of one.
				content: 'column+',
				group: 'block',
				isolating: true,
				minChildren: 2,
				unwrapInside: nested ? undefined : [COLUMN],
				parseDOM: [{ tag: 'div[data-type="column_list"]' }],
				toDOM: () => ['div', { class: 'pm-columns', 'data-type': 'column_list' }, 0],
			},
			column: {
				content: 'block+',
				// Its blocks are blocks as the page's are (model/blocks.ts).
				container: true,
				isolating: true,
				/** `directive`: what else its `:::column{…}` said, kept and written back, or null. */
				attrs: { width: { default: 1 }, directive: { default: null } },
				unsetAttrs: { directive: null },
				parseDOM: [{ tag: 'div[data-type="column"]', getAttrs: (dom) => ({ width: Number((dom as HTMLElement).dataset.width) || 1, directive: keptAttributes((dom as HTMLElement).dataset.directive) }) }],
				toDOM: (node) => ['div', { class: 'pm-column', 'data-type': 'column', 'data-width': String(node.attrs.width), ...(node.attrs.directive && { 'data-directive': String(node.attrs.directive) }), style: `flex-grow: ${Number(node.attrs.width) || 1}` }, 0],
			},
		},
		nodeViews: () => ({ column: (node) => new ColumnView(node) }),
		commands: () => ({
			'columns.two': { run: insertColumns(2), label: '2 columns' },
			'columns.three': { run: insertColumns(3), label: '3 columns' },
		}),
		slashItems: () => [
			{ id: 'columns-2', group: 'Basic', icon: 'lucide:columns-2', label: '2 columns', hint: '', words: 'columns two side by side layout', run: insertColumns(2), fits: (s) => insertColumns(2)(s) },
			{ id: 'columns-3', group: 'Basic', icon: 'lucide:columns-3', label: '3 columns', hint: '', words: 'columns three side by side layout', run: insertColumns(3), fits: (s) => insertColumns(3)(s) },
		],
		// 445: beside the grip (450); a view only, no keys.
		plugins: () => [{ plugin: columnsResizePlugin(), priority: 445 }],
	};
}

/** Columns as Notion's: no columns inside a column. */
export const columns: Extension = columnsWith();
