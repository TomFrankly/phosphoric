/**
 * Footnotes: a reference in the text (`footnote_ref`) and its note
 * (`footnote`, a line of text at the page's end), numbered by the order of the references.
 * Markdown is `[^1]` in the text and `[^1]: …` after the page (markdown/nodes/footnote.ts).
 *
 *   schema.ts     the two nodes
 *   numbers.ts    the numbers drawn, number labels kept in order, unused notes marked
 *   commands.ts   Insert footnote, the input rules, the jumps between a reference and its note
 *   view.ts       the reference's number
 *
 * Not in the page preset: an editor has footnotes when its extensions include `footnotes`
 * (PageEditor's `footnotes`, `pageSchemaWith({ footnotes: true })` for its Markdown). Without it
 * `[^1]` is text, read and written as typed.
 *
 * Left out: a separate editor per note and the remapping of
 * copied footnotes' labels on paste (a pasted reference keeps its label and finds the note with it).
 */
import { Plugin } from 'prosemirror-state';
import type { Extension } from '../../core/extension';
import { footnoteMarkdown } from '../../markdown/nodes/footnote';
import { goToFootnote, goToReference, insertFootnote, jumpFootnote, noteRule, openSelectedRef, refRule } from './commands';
import { footnoteNumbersPlugin } from './numbers';
import { FOOTNOTE_REF, footnoteNodes, isFootnoteRef } from './schema';
import { FootnoteRefView } from './view';

export { findNote, findReference, goToFootnote, goToReference, insertFootnote, jumpFootnote, newFootnoteLabel, notePlace, refAtCaret } from './commands';
export { footnoteNumbersKey, footnoteOrder, numbersOf, relabelling, touchesFootnotes } from './numbers';
export { FOOTNOTE, FOOTNOTE_REF, footnoteNodes, isFootnote, isFootnoteRef } from './schema';

/**
 * The keys: ⌘⇧8 inserts; ⌘⌥8 goes between a reference and its note (⌘⌥F is left for Full
 * Screen). Both come before the keys they share: ⌘⇧8 is otherwise a bulleted list (Google
 * Docs'; ⌘⌥5 still is), and ⌘⌥8 a code block (Notion's), which it still is wherever the caret
 * isn't at a footnote.
 */
export const INSERT_FOOTNOTE_KEY = 'Mod-Shift-8';
export const JUMP_FOOTNOTE_KEY = 'Mod-Alt-8';
/** Ahead of the list's ⌘⇧8 and the code block's ⌘⌥8 (both at 0). */
const FOOTNOTE_KEYS = 10;

/** A click on a reference opens its note; a press on a note's number goes back to the reference. */
const clicks = () =>
	new Plugin({
		props: {
			handleClickOn(view, _pos, node) {
				if (!isFootnoteRef(node)) return false;
				return goToFootnote(view, String(node.attrs.label));
			},
			handleDOMEvents: {
				mousedown(view, event) {
					const back = (event.target as Element | null)?.closest?.<HTMLElement>('[data-footnote-back]');
					if (!back) return false;
					event.preventDefault();
					// The button would keep a pressed look while the page moves.
					back.blur();
					goToReference(view, back.dataset.footnoteBack ?? '');
					return true;
				},
			},
		},
	});

export const footnotes: Extension = {
	name: 'footnotes',
	requires: ['paragraph', 'scroll'],
	nodes: footnoteNodes,
	markdown: footnoteMarkdown,
	commands: () => ({
		'footnote.insert': { run: insertFootnote, label: 'Insert footnote', keys: [INSERT_FOOTNOTE_KEY] },
		// Moving the caret is no edit.
		'footnote.jump': { run: jumpFootnote, label: 'Go to footnote or reference', keys: [JUMP_FOOTNOTE_KEY], step: false },
	}),
	keys: () => ({
		// ⌘⇧8 is only Footnote here: where a footnote can't go (code, a note) it does nothing
		// rather than fall through to the bulleted list (still ⌘⌥5; ⌘⇧8 too in editors without footnotes).
		[INSERT_FOOTNOTE_KEY]: [
			{ run: 'footnote.insert', priority: FOOTNOTE_KEYS },
			{ run: () => true, priority: FOOTNOTE_KEYS - 1 },
		],
		// Only at a reference or in a note (jumpFootnote says no elsewhere): ⌘⌥8 turns other blocks into code.
		[JUMP_FOOTNOTE_KEY]: { run: 'footnote.jump', priority: FOOTNOTE_KEYS },
		// 105: a selected reference is an atom (100's band), before media's Enter after a selected node (100).
		Enter: { run: openSelectedRef, priority: 105 },
	}),
	inputRules: () => [refRule(), noteRule()],
	// 990: with the other clicks on atoms (media, page blocks, mentions, links); 36: decorations only, beside the toggles' (35).
	plugins: () => [
		{ plugin: clicks(), priority: 990 },
		{ plugin: footnoteNumbersPlugin(), priority: 36 },
	],
	nodeViews: () => ({ [FOOTNOTE_REF]: (node, _view, _getPos, decorations) => new FootnoteRefView(node, decorations) }),
	slashItems: () => [{ id: 'footnote', group: 'Basic', icon: 'lucide:superscript', label: 'Footnote', hint: '[^1]', words: 'note reference citation endnote', aliases: ['fn'], keys: [INSERT_FOOTNOTE_KEY], run: insertFootnote }],
	barItems: () => [{ id: 'footnote', label: 'Footnote', icon: 'lucide:superscript', keys: [INSERT_FOOTNOTE_KEY], run: insertFootnote }],
};
