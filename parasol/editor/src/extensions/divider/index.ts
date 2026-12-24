/**
 * The divider (a horizontal rule): `---` as you type, or the `/` menu, with a paragraph after it to type in.
 * A click selects it (a node selection, ringed like a picture), as do the arrow keys; Backspace or
 * Delete then removes it, and it drags and copies like other blocks. Backspace in the blank line the
 * rule leaves under it removes that line and selects the divider, as Notion does, rather than taking
 * the rule back to `---` (`keepOnBackspace`); ⌘Z still does.
 */
import { InputRule } from 'prosemirror-inputrules';
import { keepOnBackspace, ruleRefused } from '../../core/input-rules';
import { TextSelection } from 'prosemirror-state';
import type { Extension } from '../../core/extension';
import { depthOf, keepDepth } from '../../model/depth';
import { dividerMarkdown } from './markdown';
import { outdentWhenLeavingFlatList } from '../list';
import { insertBlock } from '../paragraph';

// --- or *** → rule, with a paragraph after it to type in
const ruleRule = () =>
	new InputRule(/^(---|—-|___|\*\*\*)$/, (state, _match, start, end) => {
		const { horizontal_rule, paragraph } = state.schema.nodes;
		const $start = state.doc.resolve(start);
		if ($start.depth !== 1 || ruleRefused(state, start, end)) return null;
		const blockStart = $start.start() - 1;
		const blockEnd = $start.end() + 1;
		// Both take the line's depth.
		const depth = depthOf($start.parent);
		const hr = horizontal_rule.create(keepDepth(horizontal_rule, depth));
		const tr = state.tr.replaceWith(blockStart, blockEnd, [hr, paragraph.create(keepDepth(paragraph, depth))]);
		outdentWhenLeavingFlatList(tr, state.doc, start);
		tr.setSelection(TextSelection.create(tr.doc, blockStart + hr.nodeSize + 1));
		return keepOnBackspace(tr).scrollIntoView();
	});

export const divider: Extension = {
	name: 'divider',
	markdown: dividerMarkdown,
	requires: ['paragraph'],
	nodes: {
		horizontal_rule: {
			group: 'block',
			// A click selects it, and it drags like the other atom blocks (a picture, a comment marker).
			selectable: true,
			draggable: true,
			// Holds no text: the + line (insert-line) draws on its edges.
			holdsNoText: true,
			parseDOM: [{ tag: 'hr' }],
			toDOM: () => ['hr'],
		},
	},
	inputRules: () => [ruleRule()],
	slashItems: () => [{ id: 'rule', group: 'Basic', icon: 'lucide:minus', label: 'Divider', hint: '---', words: 'line rule hr separator', aliases: ['hr', '---'], run: insertBlock((s) => s.nodes.horizontal_rule.create()) }],
};
