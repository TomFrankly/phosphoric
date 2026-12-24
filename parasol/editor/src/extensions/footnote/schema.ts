/**
 * The footnote nodes: `footnote_ref`, the reference in the text (an inline atom), and `footnote`,
 * the note's text (a block of inline text, kept at the page's end). Both carry the footnote's
 * `label`, the `1` of Markdown's `[^1]`; the number a reader sees is worked out from the order of
 * the references (numbers.ts), never stored. Not `id`: a block's `id` is its block id.
 *
 * In HTML a reference is `<sup data-footnote-ref="1">1</sup>` and a note
 * `<div data-footnote="1">…</div>`, so a copy and paste between editors keeps them.
 */
import type { Node, NodeSpec } from 'prosemirror-model';

export const FOOTNOTE_REF = 'footnote_ref';
export const FOOTNOTE = 'footnote';

const labelOf = (dom: HTMLElement | string, attr: string) => (typeof dom === 'string' ? '' : (dom.getAttribute(attr) ?? '').trim());

export const footnoteNodes: Record<string, NodeSpec> = {
	[FOOTNOTE_REF]: {
		inline: true,
		group: 'inline',
		atom: true,
		selectable: true,
		attrs: { label: { default: '' } },
		parseDOM: [{ tag: 'sup[data-footnote-ref]', getAttrs: (dom) => ({ label: labelOf(dom, 'data-footnote-ref') }) }],
		toDOM: (node) => ['sup', { class: 'pm-footnote-ref', 'data-footnote-ref': String(node.attrs.label) }, String(node.attrs.label)],
	},
	[FOOTNOTE]: {
		content: 'inline*',
		group: 'block',
		defining: true,
		attrs: { label: { default: '' } },
		// Marks and smart typing; no block shortcuts (`# ` stays text in a note).
		inputRules: 'inline',
		placeholder: 'Footnote',
		parseDOM: [{ tag: 'div[data-footnote]', getAttrs: (dom) => ({ label: labelOf(dom, 'data-footnote') }) }],
		toDOM: (node) => ['div', { class: 'pm-footnote', 'data-footnote': String(node.attrs.label) }, 0],
	},
};

export const isFootnoteRef = (node: Node | null | undefined): boolean => node?.type.name === FOOTNOTE_REF;
export const isFootnote = (node: Node | null | undefined): boolean => node?.type.name === FOOTNOTE;
