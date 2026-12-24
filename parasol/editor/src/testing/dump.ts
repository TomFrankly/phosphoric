/**
 * A document and its selection as short text, one block per line, so a failing test reads like
 * the builders that made it:
 *
 *   p "one<>two"
 *   p:1 "nested under it"
 *   bullet:1 "row with strong{bold}"
 *   todo:0 [x] "done"
 *   quote
 *     p "<a>inside<b>"
 *   <node>
 *   img https://example.com/a.png
 *
 * Marks are written by their builders' names (`strong{bold}`, `link(https://x.com){text}`), so
 * typed Markdown characters stay visibly characters; a hard break is `\n`, a mention `@{id}`. Markers are the builders' (`<>`, `<a>`/`<b>`, `<node>`,
 * `<all>`); any other selection is a `<sel from-to>` line on top.
 */
import type { Mark, Node as PMNode } from 'prosemirror-model';
import { AllSelection, NodeSelection, TextSelection, type Selection } from 'prosemirror-state';
import type { TaggedDoc } from './builders';

/** Marks by their builder names, so `strong{b}` is bold and `**b**` is the characters. */
const MARK_WRAP: Record<string, (inner: string, mark: Mark) => string> = {
	strong: (s) => `strong{${s}}`,
	em: (s) => `em{${s}}`,
	code: (s) => `inlineCode{${s}}`,
	strikethrough: (s) => `strike{${s}}`,
	underline: (s) => `u{${s}}`,
	link: (s, m) => `link(${m.attrs.href}){${s}}`,
	textColor: (s, m) => `textColor(${m.attrs.color}){${s}}`,
	highlight: (s, m) => `highlight(${m.attrs.color}){${s}}`,
};

/** A block's label, with `:depth` after its first word when it's nested and isn't a list row (which always shows it): `p:1 "x"`. */
function blockLabel(node: PMNode): string {
	const label = baseLabel(node);
	const depth = Number(node.attrs.depth ?? 0);
	if (!depth || node.type.name === 'flat_list_item') return label;
	const cut = label.search(/ |$/);
	return `${label.slice(0, cut)}:${depth}${label.slice(cut)}`;
}

function baseLabel(node: PMNode): string {
	switch (node.type.name) {
		case 'paragraph':
			return 'p';
		case 'heading':
			return `h${node.attrs.level}`;
		case 'flat_list_item': {
			const kind = node.attrs.kind === 'ordered' ? 'numbered' : String(node.attrs.kind);
			return `${kind}:${node.attrs.depth}${node.attrs.kind === 'todo' ? (node.attrs.checked ? ' [x]' : ' [ ]') : ''}`;
		}
		case 'blockquote':
			return 'quote';
		case 'code_block':
			return 'code';
		case 'horizontal_rule':
			return 'hr';
		case 'image':
			return `img ${node.attrs.src}${node.attrs.alt ? ` "${node.attrs.alt}"` : ''}`;
		case 'video':
			return `video ${node.attrs.src}`;
		case 'embed':
			return `embed ${node.attrs.href}`;
		case 'page':
			return `page ${node.attrs.page}`;
		case 'column_list':
			return 'columns';
		case 'toggle':
			return 'toggle';
		case 'callout':
			return `callout ${node.attrs.kind ?? 'plain'}${node.attrs.icon ? ' icon' : ''}`;
		case 'toggle_summary':
			return 'summary';
		case 'column':
			return `column${node.attrs.width === 1 ? '' : ` ${node.attrs.width}`}`;
		case 'table':
			return 'table';
		case 'table_row':
			return 'tr';
		case 'table_cell':
		case 'table_header': {
			const { align, colspan, rowspan } = node.attrs;
			return `${node.type.name === 'table_cell' ? 'td' : 'th'}${align ? ` ${align}` : ''}${colspan > 1 ? ` colspan=${colspan}` : ''}${rowspan > 1 ? ` rowspan=${rowspan}` : ''}`;
		}
		default:
			return `${node.type.name}${Object.keys(node.attrs).length ? ' ' + JSON.stringify(node.attrs) : ''}`;
	}
}

/** Where markers go: position → marker text. */
type Spots = Map<number, string>;

function spotsFor(sel: Selection | null): { spots: Spots; header: string[]; nodeAt: number | null } {
	const spots: Spots = new Map();
	const header: string[] = [];
	let nodeAt: number | null = null;
	if (!sel) return { spots, header, nodeAt };
	if (sel instanceof AllSelection) header.push('<all>');
	else if (sel instanceof NodeSelection) nodeAt = sel.from;
	else if (sel instanceof TextSelection) {
		if (sel.empty) spots.set(sel.from, '<>');
		else {
			spots.set(sel.from, '<a>');
			spots.set(sel.to, '<b>');
		}
	} else header.push(`<sel ${sel.from}-${sel.to}>`);
	return { spots, header, nodeAt };
}

function inlineText(block: PMNode, contentStart: number, spots: Spots, nodeAt: number | null): string {
	let out = '';
	const at = (pos: number) => spots.get(pos) ?? '';
	let pos = contentStart;
	block.forEach((child) => {
		let piece: string;
		if (child.isText) {
			const text = child.text ?? '';
			piece = '';
			for (let i = 0; i < text.length; i++) piece += (i > 0 ? at(pos + i) : '') + (text[i] === '\n' ? '\\n' : text[i]);
		} else if (child.type.name === 'hard_break') piece = '\\n';
		else if (child.type.name === 'mention') piece = `@{${child.attrs.id}}`;
		else piece = `{${child.type.name}}`;
		for (let i = child.marks.length - 1; i >= 0; i--) {
			const wrap = MARK_WRAP[child.marks[i].type.name];
			piece = wrap ? wrap(piece, child.marks[i]) : `${child.marks[i].type.name}{${piece}}`;
		}
		out += at(pos) + (nodeAt === pos ? '<node>' : '') + piece;
		pos += child.nodeSize;
	});
	return out + at(pos);
}

function dumpBlocks(parent: PMNode, contentStart: number, indent: string, spots: Spots, nodeAt: number | null, lines: string[]) {
	let pos = contentStart;
	parent.forEach((child) => {
		if (nodeAt === pos) lines.push(`${indent}<node>`);
		const label = blockLabel(child);
		if (child.isTextblock) lines.push(`${indent}${label} "${inlineText(child, pos + 1, spots, nodeAt)}"`);
		else if (child.isLeaf) lines.push(`${indent}${label}`);
		else {
			lines.push(`${indent}${label}`);
			dumpBlocks(child, pos + 1, indent + '  ', spots, nodeAt, lines);
		}
		pos += child.nodeSize;
	});
}

/** The document as text, with the selection's markers if one is given. */
export function dumpDoc(doc: PMNode, selection: Selection | null = null): string {
	const { spots, header, nodeAt } = spotsFor(selection);
	const lines = [...header];
	dumpBlocks(doc, 0, '', spots, nodeAt, lines);
	return lines.join('\n');
}

/** The selection a built document's markers stand for, or null if it has none. */
export function selectionFromTags({ node, tags }: TaggedDoc): Selection | null {
	if ('all' in tags) return new AllSelection(node);
	if ('node' in tags) return NodeSelection.create(node, tags.node);
	if ('a' in tags) return TextSelection.create(node, tags.a, tags.b ?? tags.a);
	if ('' in tags) return TextSelection.create(node, tags['']);
	return null;
}

/** A built document as text (what `expectDoc` compares). */
export const dumpTagged = (tagged: TaggedDoc): string => dumpDoc(tagged.node, selectionFromTags(tagged));
