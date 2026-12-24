/**
 * Columns in Markdown, as container directives (the generic directives proposal, as
 * remark-directive and markdown-it-container read them): a `::::columns` fence around a
 * `:::column` fence per column, each column's blocks read as a page's are. A width is written only
 * when the columns aren't even, as the column's share of the list (`{width=0.67}`); a column's other
 * attributes are kept as they were read.
 *
 *     ::::columns
 *     :::column{width=0.67}
 *     Left
 *     :::
 *     :::column
 *     Right
 *     :::
 *     ::::
 *
 * Any app that doesn't know the fences shows the columns one after the other. A fence inside a
 * column (a host's own `:::note`) nests; a code fence's lines are left alone.
 */
import type { MarkdownRules } from '../../core/markdown';
import { attributeOf, keptAttributes, readAttributes, withAttribute } from '../../markdown/attributes';
import { CONTAINER_OPEN } from '../../markdown/verbatim';
import { evenWidths, widthsOf } from './model';
import { shares } from './widths';

/** `::::columns` (three or more colons) alone on a line. */
const LIST_OPEN = /^ {0,3}(:{3,})columns\s*$/;
/** `:::column`, with an attribute block after it (`{width=0.5 .note}`) or not. */
const COLUMN_OPEN = /^ {0,3}(:{3,})column(\{.*\})?\s*$/;
/** What a column's fence says: its width, and the block when there's more in it than that. Null for a line that isn't a column's. */
function columnAt(line: string): { width?: number; directive: string | null } | null {
	const open = COLUMN_OPEN.exec(line);
	if (!open || (open[2] && !keptAttributes(open[2]))) return null;
	const width = Number(attributeOf(open[2], 'width'));
	return { width: width > 0 ? width : undefined, directive: open[2] && readAttributes(open[2]).some((a) => a.key !== 'width') ? open[2] : null };
}
/** A fence that closes (colons alone). */
const CLOSE = /^ {0,3}(:{3,})\s*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/**
 * The fence that opens at line `at`: its body's lines and the line after its close (the end of
 * the text if it never closes). Fences inside it nest; code fences are skipped.
 */
function fenced(lines: readonly string[], at: number): { body: string[]; next: number } {
	const body: string[] = [];
	let depth = 1;
	let code = '';
	let j = at + 1;
	for (; j < lines.length; j++) {
		const line = lines[j];
		if (code) {
			const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
			if (close && close[1][0] === code[0] && close[1].length >= code.length) code = '';
		} else if (FENCE.test(line)) code = FENCE.exec(line)![1];
		else if (CONTAINER_OPEN.test(line)) depth++;
		else if (CLOSE.test(line) && --depth === 0) return { body, next: j + 1 };
		body.push(line);
	}
	return { body, next: j };
}

export const columnsMarkdown: MarkdownRules = {
	blocks: [
		{
			name: 'columns',
			// 85: after host directives (90), whose `::name[…]` lines these never match, before the divider (80).
			priority: 85,
			starts: (lines, at) => LIST_OPEN.test(lines[at]),
			parse(lines, at, md) {
				const { body, next } = fenced(lines, at);
				const { column, column_list, paragraph } = md.schema.nodes;
				const columns: ReturnType<typeof column.create>[] = [];
				let stray: string[] = [];
				const add = (inner: string[], attrs?: Record<string, unknown>) => {
					const blocks = md.blocks(inner);
					columns.push(column.create(attrs, blocks.length ? blocks : [paragraph.create()]));
				};
				for (let i = 0; i < body.length; ) {
					const open = columnAt(body[i]);
					if (!open) {
						if (body[i].trim()) stray.push(body[i]);
						i++;
						continue;
					}
					// Text between the columns goes into a column of its own, never lost.
					if (stray.length) add(stray), (stray = []);
					const col = fenced(body, i);
					add(col.body, { ...(open.width && { width: open.width }), ...(open.directive && 'directive' in (column.spec.attrs ?? {}) && { directive: open.directive }) });
					i = col.next;
				}
				if (stray.length) add(stray);
				if (!columns.length) return null;
				return { node: column_list.create(null, columns), lines: next - at };
			},
		},
	],
	write: {
		column_list(node, md) {
			const even = evenWidths(node);
			const share = shares(widthsOf(node));
			const out = ['::::columns'];
			node.forEach((column, _o, i) => {
				// Its other attributes as they were read, with the width it has now.
				out.push(`:::column${withAttribute(column.attrs.directive, 'width', even ? null : String(share[i]), { bare: true }) ?? ''}`);
				const body = md.blocks(column);
				if (body) out.push(body);
				out.push(':::');
			});
			out.push('::::');
			return out.join('\n');
		},
		// A column on its own (a copy cut from inside a list) is its blocks.
		column: (node, md) => md.blocks(node),
	},
};
