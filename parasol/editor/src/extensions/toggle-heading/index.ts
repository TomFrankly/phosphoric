/**
 * Toggle headings, as Notion's: a toggle whose title is a Heading 1, 2 or 3, so a
 * long post or an FAQ folds by section. It is a toggle (extensions/toggle) whose summary has a
 * `heading` level, so everything a toggle does it does: the chevron, ⌘Enter, ⌘⌥T, its blocks moving and
 * nesting, and its open or closed state, which is kept the same way (decorations, never the
 * document: moved, undone or changed in level, it stays as it was; a page opens with it closed).
 *
 * Made from the `/` menu (Toggle heading 1, 2, 3; on a toggle, it makes its title that heading),
 * or `> ` at the start of a heading (Notion's). Backspace at the start of its title turns it back
 * into that heading, its blocks nested under it, as Backspace in a toggle's title makes a paragraph.
 *
 * Markdown: `<details>\n<summary><h2>Title</h2></summary>` (markdown/nodes/toggle.ts), as GitHub
 * draws a heading that folds. Every editor reads and writes the level, with this extension or
 * without, so no page loses one; this only adds the ways to make one. Off by default (PageEditor's
 * `toggleHeadings`).
 */
import { InputRule } from 'prosemirror-inputrules';
import type { Command, EditorState, Transaction } from 'prosemirror-state';
import type { Extension } from '../../core/extension';
import { summaryAt, summaryLevel, toggleBlockAt, unwrapToggle } from '../toggle';

/** In `tr`, sets the level of the summary at `pos` (0 makes it a plain toggle again). */
function setLevel(tr: Transaction, pos: number, level: number): Transaction {
	const node = tr.doc.nodeAt(pos);
	return node ? tr.setNodeMarkup(pos, null, { ...node.attrs, heading: summaryLevel(level) }) : tr;
}

/**
 * Makes the caret's line a toggle heading of `level`: a toggle's title becomes that heading; any
 * other text line becomes a toggle (open, its nested blocks inside) whose title is that heading.
 */
export const toggleHeading =
	(level: number): Command =>
	(state, dispatch) => {
		const t = summaryAt(state);
		if (t) {
			if (summaryLevel(t.node.firstChild!.attrs.heading) === level) return false;
			if (dispatch) dispatch(setLevel(state.tr, t.pos + 1, level).scrollIntoView());
			return true;
		}
		const tr = state.tr;
		if (!toggleBlockAt(tr, state.selection.from)) return false;
		if (dispatch) dispatch(setLevel(tr, tr.selection.$from.before(), level).scrollIntoView());
		return true;
	};

/** The level of the toggle heading whose title holds the caret, or 0. */
export function toggleHeadingLevel(state: EditorState): number {
	const t = summaryAt(state);
	return t ? summaryLevel(t.node.firstChild!.attrs.heading) : 0;
}

/** Backspace at the start of a toggle heading's title: back to that heading, its blocks nested under it. */
export const headingOnBackspace: Command = (state, dispatch) => {
	const { $from, empty } = state.selection;
	const level = toggleHeadingLevel(state);
	if (!level || !empty || $from.parentOffset > 0) return false;
	const heading = state.schema.nodes.heading;
	if (!heading) return false;
	let out: Transaction | null = null;
	if (!unwrapToggle(state, (tr) => (out = tr))) return false;
	if (dispatch && out) {
		const tr = out as Transaction;
		const pos = tr.selection.$from.before();
		const para = tr.doc.nodeAt(pos)!;
		const attrs: Record<string, unknown> = { level };
		for (const key of Object.keys(heading.spec.attrs ?? {})) if (key in para.attrs && key !== 'level') attrs[key] = para.attrs[key];
		dispatch(tr.setNodeMarkup(pos, heading, attrs));
	}
	return true;
};

/** `> ` at the start of a heading makes it a toggle heading of its level (Notion's). */
export const toggleHeadingRule = () =>
	new InputRule(/^>\s$/, (state, _match, start, end) => {
		const $start = state.doc.resolve(start);
		const block = $start.parent;
		if (block.type.name !== 'heading' || state.schema.marks.code?.isInSet(state.storedMarks ?? $start.marks())) return null;
		const level = Number(block.attrs.level);
		// The heading's kept attributes (its colour) go with it to the toggle.
		const tr = state.tr.delete(start, end);
		if (!toggleBlockAt(tr, start)) return null;
		return setLevel(tr, tr.selection.$from.before(), level).scrollIntoView();
	});

const LEVELS = [1, 2, 3] as const;

export const toggleHeadings: Extension = {
	name: 'toggle-headings',
	requires: ['toggle', 'heading'],
	commands: () => Object.fromEntries(LEVELS.map((n) => [`toggleHeading.h${n}`, { run: toggleHeading(n), label: `Toggle heading ${n}` }])),
	keys: () => ({
		// 55: before a toggle's own Backspace at the start of its title (50), which makes a paragraph.
		Backspace: { run: headingOnBackspace, priority: 55 },
	}),
	// 10: before the toggle's own `> ` (0), which makes a plain toggle.
	inputRules: () => [{ rule: toggleHeadingRule(), priority: 10 }],
	slashItems: () =>
		LEVELS.map((n) => ({
			id: `toggle-h${n}`,
			group: 'Basic',
			icon: `lucide:heading-${n}`,
			label: `Toggle heading ${n}`,
			hint: '',
			words: 'toggle collapse collapsible details fold accordion faq section heading',
			run: toggleHeading(n),
		})),
};
