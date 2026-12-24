/**
 * Footnotes in Markdown, the footnote extension's `markdown` (extensions/footnote):
 *
 *   reference   `[^id]` in the text (`[^id](…)` is a link)
 *   footnote    `[^id]: text`, its lines after the first indented four spaces
 *               (two line breaks are a second paragraph, after a blank line); written after the
 *               rest of the page, one to a line, in the order of their first references (ones
 *               nothing refers to last)
 *
 * Nodes: `footnote_ref` (inline atom) and `footnote` (a block of inline text), each with the
 * footnote's `label` (the `1` of `[^1]`). Not `id`: every block's `id` is its block id (block-ids).
 */
import type { Node } from 'prosemirror-model';
import type { MarkdownRules } from '../../core/markdown';

/** `[^id]: text` at the start of a line. */
export const FOOTNOTE_DEF = /^ {0,3}\[\^([^\]\s^]+)\]:(?:[ \t]+(.*)|[ \t]*)$/s;

/** A footnote reference `[^id]` starting at `i`, or null. `[^id](…)` is a link, not a reference. */
export function footnoteRefAt(s: string, i: number): { id: string; end: number } | null {
	if (s[i] !== '[' || s[i + 1] !== '^') return null;
	const m = /^\[\^([^\]\s^]+)\]/.exec(s.slice(i));
	if (!m || s[i + m[0].length] === '(') return null;
	return { id: m[1], end: i + m[0].length };
}

/** The footnotes' ids in the order their first references come: the first is footnote 1. */
export function footnoteOrder(doc: Node): string[] {
	const out: string[] = [];
	doc.descendants((n) => {
		if (n.type.name === 'footnote_ref' && n.attrs.label && !out.includes(String(n.attrs.label))) out.push(String(n.attrs.label));
	});
	return out;
}

/** The page with its footnotes moved to the end, in the order of their first references (ones nothing refers to last). */
export function footnotesLast(doc: Node): Node {
	const rest: Node[] = [];
	const notes: Node[] = [];
	// top-level-ok: footnote definitions are the page's own blocks
	doc.forEach((n) => (n.type.name === 'footnote' ? notes : rest).push(n));
	if (!notes.length) return doc;
	const order = footnoteOrder(doc);
	const rank = (n: Node) => {
		const k = order.indexOf(String(n.attrs.label));
		return k < 0 ? order.length : k;
	};
	notes.sort((a, b) => rank(a) - rank(b));
	return doc.type.create(doc.attrs, [...rest, ...notes]);
}

export const footnoteMarkdown: MarkdownRules = {
	blocks: [
		{
			name: 'footnote',
			// 30: after a picture line (40), before tables (20) and lists (10).
			priority: 30,
			starts: (lines, at) => FOOTNOTE_DEF.test(lines[at]),
			// A reference that starts a line, then a colon: not a footnote's text.
			escape: (line) => line.replace(']:', ']\\:'),
			parse(lines, at, md) {
				const note = FOOTNOTE_DEF.exec(lines[at])!;
				const text = [note[2] ?? ''];
				let i = at + 1;
				for (; i < lines.length && lines[i].trim() && !md.blockAt(lines, i); i++) text.push(lines[i]);
				const content = md.text(text);
				// More paragraphs of it, each after a blank line and indented: two line breaks stand between them.
				const br = md.schema.nodes.hard_break;
				for (let next = i; br; ) {
					while (next < lines.length && !lines[next].trim()) next++;
					if (next === i || !/^(?: {4}|\t)\s*\S/.test(lines[next] ?? '')) break;
					const more: string[] = [];
					for (; next < lines.length && lines[next].trim() && (!more.length || !md.blockAt(lines, next)); next++) more.push(lines[next]);
					content.push(br.create(), br.create(), ...md.text(more));
					i = next;
				}
				return { node: md.schema.nodes.footnote.create({ label: note[1] }, content), lines: i - at };
			},
		},
	],
	inline: [
		{
			name: 'footnote-ref',
			start: '[',
			// 20: before mentions (10) and links (0).
			priority: 20,
			parse(s, i, md) {
				const ref = footnoteRefAt(s, i);
				return ref ? { nodes: [md.schema.nodes.footnote_ref.create({ label: ref.id }, null, md.marks)], length: ref.end - i } : null;
			},
		},
	],
	write: {
		footnote_ref: (node) => `[^${node.attrs.label}]`,
		footnote(node, md) {
			// A line break goes on to a line indented four spaces.
			const text = md
				.inline(node)
				// Two line breaks start another paragraph of it.
				.replace(/([^\n])\\\n\\\n(?!\\\n)/g, '$1\n\n')
				.split('\n')
				.map((l, k) => (k && l ? `    ${md.escapeLine(l)}` : l))
				.join('\n');
			return `[^${node.attrs.label}]:${text ? ` ${text}` : ''}`;
		},
	},
	// Footnotes, one to a line.
	tight: (node, md) => node.type.name === 'footnote' && md.parent.child(md.index - 1).type.name === 'footnote',
	prepare: footnotesLast,
};
