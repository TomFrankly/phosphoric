/**
 * Unsupported blocks: what a saved page holds that this editor can't read (another
 * app's tables, toggles, callouts, footnotes; a node from a bigger preset) is kept whole, shown as a
 * quiet box naming it ("Table: can't be edited here"), and written back untouched on save
 * (model/read.ts reads and writes them). It can be selected, moved and deleted like a picture,
 * never edited. Notion calls this an "unsupported block".
 */
import type { Node, NodeSpec } from 'prosemirror-model';
import type { Extension } from '../../core/extension';
import type { MarkdownWriter } from '../../core/markdown';
import { keptText, UNSUPPORTED_BLOCK, UNSUPPORTED_INLINE } from '../../model/read';

/** `toggle_summary` → "Toggle summary". */
const nameOf = (json: unknown) => {
	const type = String((json as { type?: unknown } | null)?.type ?? 'block');
	const words = type.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').toLowerCase();
	return words.charAt(0).toUpperCase() + words.slice(1);
};

const jsonAttr = (node: Node) => JSON.stringify(node.attrs.json);
const parseJson = (dom: HTMLElement | string) => {
	try {
		return { json: JSON.parse((dom as HTMLElement).getAttribute('data-unsupported') ?? '') };
	} catch {
		return false;
	}
};

const block: NodeSpec = {
	group: 'block',
	atom: true,
	selectable: true,
	draggable: true,
	// Holds no text: the + line (insert-line) draws on its edges.
	holdsNoText: true,
	// No block id: it's written back exactly as read, so an id given here would be a new one on each read.
	noBlockAttrs: true,
	attrs: { json: { default: null } },
	leafText: (node) => keptText(node.attrs.json),
	parseDOM: [{ tag: 'div[data-unsupported]', getAttrs: parseJson }],
	toDOM: (node) => {
		const text = keptText(node.attrs.json);
		return ['div', { class: 'pm-unsupported', 'data-unsupported': jsonAttr(node), contenteditable: 'false' }, ['span', { class: 'pm-unsupported-name' }, `${nameOf(node.attrs.json)}: can't be edited here`], ...(text ? [['span', { class: 'pm-unsupported-text' }, text]] : [])];
	},
};

const inline: NodeSpec = {
	group: 'inline',
	inline: true,
	atom: true,
	selectable: true,
	attrs: { json: { default: null } },
	leafText: (node) => keptText(node.attrs.json),
	parseDOM: [{ tag: 'span[data-unsupported]', getAttrs: parseJson }],
	toDOM: (node) => ['span', { class: 'pm-unsupported-inline', 'data-unsupported': jsonAttr(node), 'data-name': nameOf(node.attrs.json), contenteditable: 'false' }, keptText(node.attrs.json) || nameOf(node.attrs.json)],
};

/**
 * In Markdown a kept block is its text, as plain paragraphs (one per block inside it: a table's
 * rows, a toggle's summary and body), escaped so none reads as Markdown. Markdown is a reading
 * copy: the block itself lives on only in the saved JSON, so a page that holds one should be
 * kept as JSON too. A kept inline is its text (the writer's default).
 */
function writeKept(node: Node, md: MarkdownWriter): string {
	const json = node.attrs.json as { text?: unknown; content?: unknown[] } | null;
	const parts = (json?.content ?? []).filter((c) => c && typeof c === 'object') as { text?: unknown }[];
	const blocks = parts.length > 0 && parts.every((c) => typeof c.text !== 'string');
	const lines = (blocks ? parts.map(keptText) : [keptText(json)]).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
	return lines.map((t) => md.escapeLine(md.escape(t))).join('\n\n');
}

export const unsupported: Extension = {
	name: 'unsupported',
	nodes: { [UNSUPPORTED_BLOCK]: block, [UNSUPPORTED_INLINE]: inline },
	markdown: { write: { [UNSUPPORTED_BLOCK]: writeKept } },
};
