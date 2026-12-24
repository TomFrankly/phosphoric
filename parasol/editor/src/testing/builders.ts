/**
 * Doc builders for tests: `doc(p('one<>two'), bullet(1, 'row'))` builds a document over a schema
 * and remembers where its markers were.
 *
 * Markers, written inside text (or alone as a block-level child, for `<node>`):
 *   `<>`        the caret
 *   `<a>` `<b>` a text selection from a to b
 *   `<node>`    a node selection of the block (or inline atom) right after it
 *   `<all>`     the whole page selected (AllSelection)
 *
 * The idea is prosemirror-test-builder's (tags on built nodes), written small here since that
 * package isn't installed. Build over another schema with `builders(schema)`; the default
 * exports are over the page schema from the package's public API.
 */
import { kindIcon, type CalloutKind } from '../markdown/nodes/callout';
import type { Mark, MarkType, Node as PMNode, Schema } from 'prosemirror-model';
import { schema as pageSchema } from '../index';

/** Marker name → position. Inside a built node, positions count from that node's start. */
export type Tags = Record<string, number>;
/** Some built nodes and their markers, positions counted from the first node's start. */
export interface Built {
	nodes: PMNode[];
	tags: Tags;
}
/** A built document: the node and its markers' positions in it. */
export interface TaggedDoc {
	node: PMNode;
	tags: Tags;
}
export type Child = string | Built | PMNode;

const MARKER = /<(a|b|node|all|)>/g;

/** A string's text with its markers taken out, and where they were. */
export function parseMarkers(text: string): { text: string; tags: Tags } {
	const tags: Tags = {};
	let out = '';
	let last = 0;
	for (const m of text.matchAll(MARKER)) {
		out += text.slice(last, m.index);
		tags[m[1]] = out.length;
		last = m.index! + m[0].length;
	}
	return { text: out + text.slice(last), tags };
}

const isBuilt = (c: unknown): c is Built => typeof c === 'object' && c !== null && Array.isArray((c as Built).nodes);

function shift(tags: Tags, by: number, into: Tags) {
	for (const [k, v] of Object.entries(tags)) into[k] = v + by;
}

/** Children as inline content: strings become text (with `marks`), built pieces pass through. */
function inline(schema: Schema, children: Child[], marks: readonly Mark[] = []): Built {
	const nodes: PMNode[] = [];
	const tags: Tags = {};
	let size = 0;
	for (const child of children) {
		if (typeof child === 'string') {
			const parsed = parseMarkers(child);
			shift(parsed.tags, size, tags);
			if (parsed.text) {
				nodes.push(schema.text(parsed.text, marks));
				size += parsed.text.length;
			}
		} else if (isBuilt(child)) {
			shift(child.tags, size, tags);
			for (const n of child.nodes) {
				const node = marks.length ? n.mark(marks.reduce((set, m) => m.addToSet(set), n.marks)) : n;
				nodes.push(node);
				size += node.nodeSize;
			}
		} else {
			nodes.push(child);
			size += child.nodeSize;
		}
	}
	return { nodes, tags };
}

/** Children as block content: strings may only hold markers (`'<node>'` before a picture). */
function blocks(children: Child[]): Built {
	const nodes: PMNode[] = [];
	const tags: Tags = {};
	let size = 0;
	for (const child of children) {
		if (typeof child === 'string') {
			const parsed = parseMarkers(child);
			if (parsed.text) throw new Error(`Text "${parsed.text}" can't stand alone between blocks; wrap it in p(…)`);
			shift(parsed.tags, size, tags);
		} else if (isBuilt(child)) {
			shift(child.tags, size, tags);
			for (const n of child.nodes) {
				nodes.push(n);
				size += n.nodeSize;
			}
		} else {
			nodes.push(child);
			size += child.nodeSize;
		}
	}
	return { nodes, tags };
}

/** A node with content: its markers move in by one (past the node's opening). */
function wrap(node: PMNode, content: Built): Built {
	const tags: Tags = {};
	shift(content.tags, 1, tags);
	return { nodes: [node], tags };
}

/** A cell's `(align?, ...content)`. */
type CellArgs = ['left' | 'center' | 'right', ...Child[]] | Child[];

/** `(depth?, checked?, ...content)`. */
type ListArgs = [number, boolean, ...Child[]] | [number, ...Child[]] | [boolean, ...Child[]] | Child[];
/** Leading number = depth, leading boolean = checked, the rest is content. */
function listArgs(args: ListArgs): { depth: number; checked: boolean; children: Child[] } {
	let depth = 0;
	let checked = false;
	let i = 0;
	if (typeof args[i] === 'number') depth = args[i++] as number;
	if (typeof args[i] === 'boolean') checked = args[i++] as boolean;
	return { depth, checked, children: args.slice(i) as Child[] };
}

export function builders(schema: Schema) {
	const { nodes, marks } = schema;
	/** A text block; a leading number is its depth (`p(1, 'nested')`). */
	const textblock = (type: string, attrs: Record<string, unknown> | null) => (...args: [number, ...Child[]] | Child[]): Built => {
		const depth = typeof args[0] === 'number' ? (args[0] as number) : 0;
		const content = inline(schema, (typeof args[0] === 'number' ? args.slice(1) : args) as Child[]);
		return wrap(nodes[type].create(depth ? { ...attrs, depth } : attrs, content.nodes), content);
	};
	const markBuilder = (type: MarkType, attrs?: Record<string, unknown>) => (...children: Child[]): Built => inline(schema, children, [type.create(attrs)]);
	const li = (kind: string, ...args: ListArgs): Built => {
		const { depth, checked, children } = listArgs(args);
		const content = inline(schema, children);
		return wrap(nodes.flat_list_item.create({ kind, depth, checked }, content.nodes), content);
	};
	const leaf = (node: PMNode): Built => ({ nodes: [node], tags: {} });
	const cell = (type: string, args: CellArgs): Built => {
		const align = args[0] === 'left' || args[0] === 'center' || args[0] === 'right' ? args[0] : null;
		const children = (align ? args.slice(1) : args) as Child[];
		// Paragraphs as they are; text and marks into one paragraph.
		const isBlocks = children.some((c) => isBuilt(c) && c.nodes.some((n) => n.isBlock));
		const content = isBlocks ? blocks(children) : (() => {
			const text = inline(schema, children);
			return wrap(nodes.paragraph.create(null, text.nodes), text);
		})();
		return wrap(nodes[type].create(align ? { align } : null, content.nodes), content);
	};

	return {
		/** The document. Its markers count from 0, the start of its content. */
		doc(...children: Child[]): TaggedDoc {
			const content = blocks(children);
			return { node: nodes.doc.create(null, content.nodes), tags: content.tags };
		},
		p: textblock('paragraph', null),
		h1: textblock('heading', { level: 1 }),
		h2: textblock('heading', { level: 2 }),
		h3: textblock('heading', { level: 3 }),
		/** A list row: `li('todo', 1, true, 'text')`; depth and checked are optional. */
		li,
		bullet: (...args: ListArgs) => li('bullet', ...args),
		numbered: (...args: ListArgs) => li('ordered', ...args),
		todo: (...args: ListArgs) => li('todo', ...args),
		/** A quote; a leading number is its depth. */
		quote(...args: [number, ...Child[]] | Child[]): Built {
			const depth = typeof args[0] === 'number' ? (args[0] as number) : 0;
			const content = blocks((depth || typeof args[0] === 'number' ? args.slice(1) : args) as Child[]);
			return wrap(nodes.blockquote.create(depth ? { depth } : null, content.nodes), content);
		},
		/** A toggle's summary line (extensions/toggle): `summary('Title', '<a>')`. */
		summary: textblock('toggle_summary', null),
		/**
		 * A toggle: its summary (text, or `summary(…)` built), then its blocks. A leading number is its
		 * depth: `toggle('Title', p('inside'))`, `toggle(1, 'Title')`.
		 */
		toggle(...args: [number, Child, ...Child[]] | [Child, ...Child[]]): Built {
			const depth = typeof args[0] === 'number' ? (args[0] as number) : 0;
			const [head, ...body] = (typeof args[0] === 'number' ? args.slice(1) : args) as Child[];
			const summary = isBuilt(head) && head.nodes[0]?.type === nodes.toggle_summary ? head : wrap(nodes.toggle_summary.create(null, inline(schema, [head]).nodes), inline(schema, [head]));
			const content = blocks([summary, ...body]);
			return wrap(nodes.toggle.create(depth ? { depth } : null, content.nodes), content);
		},
		/** A callout (extensions/callout) of these blocks; a leading kind (shown with its icon, as the `/` menu makes it) and then a number (its depth) are optional: `callout('tip', p('a'))`. With no kind it's the plain box. */
		callout(...args: Child[] | [string, ...Child[]] | [string, number, ...Child[]] | [number, ...Child[]]): Built {
			let i = 0;
			const kind = typeof args[0] === 'string' && ['note', 'tip', 'important', 'warning', 'caution'].includes(args[0]) ? (args[i++] as CalloutKind) : null;
			const depth = typeof args[i] === 'number' ? (args[i++] as number) : 0;
			const content = blocks(args.slice(i) as Child[]);
			const attrs = { kind, icon: kind ? kindIcon(kind) : null };
			return wrap(nodes.callout.create(depth ? { ...attrs, depth } : attrs, content.nodes), content);
		},
		/** Built blocks at a depth: `at(1, img())`, `at(2, page('p1'))`. */
		at(depth: number, built: Built): Built {
			return { ...built, nodes: built.nodes.map((n) => n.type.create({ ...n.attrs, depth }, n.content, n.marks)) };
		},
		/** A code block; its text may hold newlines and markers. */
		code(text = ''): Built {
			const parsed = parseMarkers(text);
			const content: Built = { nodes: parsed.text ? [schema.text(parsed.text)] : [], tags: parsed.tags };
			return wrap(nodes.code_block.create(null, content.nodes), content);
		},
		hr: () => leaf(nodes.horizontal_rule.create()),
		img: (src = 'https://example.com/a.png', alt = '') => leaf(nodes.image.create({ src, alt })),
		video: (src = 'https://example.com/a.mp4') => leaf(nodes.video.create({ src })),
		embed: (href: string) => leaf(nodes.embed.create({ href })),
		br: () => leaf(nodes.hard_break.create()),
		mention: (id: string, label = '') => leaf(nodes.mention.create({ id, label })),
		/** A column list (extensions/columns) of these columns; a leading number is its depth. */
		columns(...args: [number, ...Built[]] | Built[]): Built {
			const depth = typeof args[0] === 'number' ? (args[0] as number) : 0;
			const content = blocks((typeof args[0] === 'number' ? args.slice(1) : args) as Built[]);
			return wrap(nodes.column_list.create(depth ? { depth } : null, content.nodes), content);
		},
		/** A column of these blocks; a leading number is its width (a share of the list, 1 by default). */
		column(...args: [number, ...Child[]] | Child[]): Built {
			const width = typeof args[0] === 'number' ? (args[0] as number) : null;
			const content = blocks((typeof args[0] === 'number' ? args.slice(1) : args) as Child[]);
			return wrap(nodes.column.create(width === null ? null : { width }, content.nodes), content);
		},
		/** A table (extensions/table) of these rows; a leading number is its depth. */
		table(...args: [number, ...Built[]] | Built[]): Built {
			const depth = typeof args[0] === 'number' ? (args[0] as number) : 0;
			const content = blocks((typeof args[0] === 'number' ? args.slice(1) : args) as Built[]);
			return wrap(nodes.table.create(depth ? { depth } : null, content.nodes), content);
		},
		/** A table row of these cells. */
		tr(...cells: Built[]): Built {
			const content = blocks(cells);
			return wrap(nodes.table_row.create(null, content.nodes), content);
		},
		/** A cell: its text (in one paragraph), or its paragraphs; a leading `'left' | 'center' | 'right'` is its alignment. */
		td: (...args: CellArgs) => cell('table_cell', args),
		/** A header cell, as `td`. */
		th: (...args: CellArgs) => cell('table_header', args),
		/** A page block (extensions/page): the page it holds and its title copy. */
		page: (page: string, title = '') => leaf(nodes.page.create({ page, title })),
		strong: markBuilder(marks.strong),
		em: markBuilder(marks.em),
		u: markBuilder(marks.underline),
		strike: markBuilder(marks.strikethrough),
		/** Inline code (the mark); `code` is the code block. */
		inlineCode: markBuilder(marks.code),
		link: (href: string, ...children: Child[]) => markBuilder(marks.link, { href })(...children),
		/** Text in a colour (the color extension's marks): `textColor('red', 'ab')`, `highlight('yellow', 'ab')`. */
		textColor: (color: string, ...children: Child[]) => markBuilder(marks.textColor, { color })(...children),
		highlight: (color: string, ...children: Child[]) => markBuilder(marks.highlight, { color })(...children),
	};
}

export type Builders = ReturnType<typeof builders>;

/** The builders over the page schema (today's PageEditor). */
export const { doc, p, h1, h2, h3, li, bullet, numbered, todo, quote, columns, column, table, tr, td, th, at, code, hr, img, video, embed, br, mention, page, summary, toggle, callout, strong, em, u, strike, inlineCode, link, textColor, highlight } = builders(pageSchema);
