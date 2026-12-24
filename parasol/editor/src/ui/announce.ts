/**
 * What a screen reader hears when the page changes without the caret saying so: a block
 * moved or duplicated, blocks turned into another kind, a to-do checked from the keyboard, blocks
 * selected. Said through the kit's one polite live region (`@parasolui/ui/a11y`), as Google Docs
 * says "Moved" or "Checked". Undo and redo are PageEditor's (it knows each step's summary).
 *
 * `describeChange` is the pure part, unit tested in announce.test.ts; the `pageAnnouncements`
 * extension says what it returns, once per change.
 *
 * In ui/ because it speaks through the UI kit.
 */
import { RELOAD } from '../core/runtime';
import type { Node as PMNode } from 'prosemirror-model';
import { isHistoryTransaction } from 'prosemirror-history';
import { Plugin, PluginKey, type EditorState, type Transaction } from 'prosemirror-state';
import { AttrStep, ReplaceAroundStep } from 'prosemirror-transform';
import { announce } from '@parasolui/ui/a11y';
import type { Extension } from '../core/extension';
import { containerAt } from '../model/blocks';
import { blocksInSpan, changedSpan } from '../model/changes';
import { blockKind, MOVED_RANGE, TURN_INTO, type MovedRange } from '../extensions/block-commands';
import { selectedBlocks } from '../extensions/box-select';

/**
 * `turned` and `checked` once per change: the announcements and the undo list both ask
 * about the same transaction.
 */
type Asked = { before: PMNode; turn?: string | null; check?: string | null };
const asked = new WeakMap<Transaction, Asked>();
function once(tr: Transaction, before: PMNode, key: 'turn' | 'check', f: (tr: Transaction, before: PMNode) => string | null): string | null {
	let memo = asked.get(tr);
	if (!memo || memo.before !== before) asked.set(tr, (memo = { before }));
	const known = memo[key];
	if (known !== undefined) return known;
	return (memo[key] = f(tr, before));
}

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);
const kindLabel = (kind: string) => TURN_INTO.find((t) => t.id === kind)?.label ?? kind;

/** A move or a duplicate: the blocks now at `from`…`to` of their container's blocks (the page's, a quote's). */
function moved(tr: Transaction, before: PMNode): string | null {
	const range = tr.getMeta(MOVED_RANGE) as MovedRange | undefined;
	if (!range) return null;
	const n = range.to - range.from;
	const count = containerAt(tr.doc.resolve(range.start)).node.childCount;
	if (tr.doc.content.size > before.content.size) return n === 1 ? 'Duplicated' : `Duplicated ${n} blocks`;
	const at = n === 1 ? `${range.from + 1}` : `${range.from + 1} to ${range.to}`;
	return `Moved ${n === 1 ? '' : `${n} blocks `}to block ${at} of ${count}`;
}

/**
 * Blocks that changed kind in place (Turn into, ⌘⌥1, `# `, the `/` menu, Enter on an empty list row).
 * Only the blocks the change touched are compared: the ones before them are the same, and
 * the ones after are the same blocks, moved by the change's size.
 */
function turned(tr: Transaction, before: PMNode): string | null {
	return once(tr, before, 'turn', turnedNow);
}
function turnedNow(tr: Transaction, before: PMNode): string | null {
	const after = tr.doc;
	if (after.childCount !== before.childCount) return null;
	const span = changedSpan([tr]);
	if (!span) return null;
	const grew = after.content.size - before.content.size;
	// The touched blocks of every container (the page's, a quote's), paired by where they start.
	const was = new Map(blocksInSpan(before, { from: span.from, to: span.to - grew }).map((b) => [b.pos, b.node]));
	const kinds = new Set<string>();
	let n = 0;
	for (const { pos, node: b } of blocksInSpan(after, span)) {
		const a = was.get(pos);
		if (!a || a === b) continue;
		const from = blockKind(a);
		const to = blockKind(b);
		if (!from || !to || from === to) continue;
		kinds.add(to);
		n++;
	}
	if (!n || kinds.size !== 1) return null;
	const label = kindLabel([...kinds][0]);
	return n === 1 ? label : `${n} blocks turned into ${label}`;
}

/** To-dos whose box changed and nothing else (a press, ⌘↵). */
function checked(tr: Transaction, before: PMNode): string | null {
	return once(tr, before, 'check', checkedNow);
}
function checkedNow(tr: Transaction, before: PMNode): string | null {
	if (!tr.steps.length || !tr.steps.every((s) => s instanceof ReplaceAroundStep || s instanceof AttrStep)) return null;
	let on = 0;
	let off = 0;
	// Only the blocks the change touched, as `turned` does.
	const span = changedSpan([tr]);
	if (!span) return null;
	const grew = tr.doc.content.size - before.content.size;
	before.nodesBetween(span.from, span.to - grew, (node, pos) => {
		if (node.type.name !== 'flat_list_item' || node.attrs.kind !== 'todo') return !node.isTextblock;
		const now = tr.doc.nodeAt(tr.mapping.map(pos));
		if (now && now.attrs.kind === 'todo' && !!now.attrs.checked !== !!node.attrs.checked) now.attrs.checked ? on++ : off++;
		return false;
	});
	if (on && !off) return on === 1 ? 'Checked' : `Checked ${on} to-dos`;
	if (off && !on) return off === 1 ? 'Unchecked' : `Unchecked ${off} to-dos`;
	return null;
}

/**
 * A short name for a block change, as the undo list and "Undo: …" say it ("Move block",
 * "Turn into Heading 1", "Check to-do"); null for any other change.
 */
export function changeLabel(tr: Transaction, before: PMNode): string | null {
	const range = tr.getMeta(MOVED_RANGE) as MovedRange | undefined;
	if (range) {
		const n = range.to - range.from;
		const verb = tr.doc.content.size > before.content.size ? 'Duplicate' : 'Move';
		return n === 1 ? `${verb} block` : `${verb} ${n} blocks`;
	}
	const turn = turned(tr, before);
	if (turn) return `Turn into ${turn.replace(/^\d+ blocks turned into /, '')}`;
	const check = checked(tr, before);
	if (check) return check === 'Checked' ? 'Check to-do' : check === 'Unchecked' ? 'Uncheck to-do' : check.replace(/^(Unc|C)hecked/, (_, start: string) => `${start}heck`);
	return null;
}

/** The box selection grew, shrank or started (Escape, ⇧↓, a third ⌘A, a grip's click). */
function selection(before: EditorState, after: EditorState): string | null {
	const was = selectedBlocks(before).length;
	const now = selectedBlocks(after).length;
	if (now === was || !now) return null;
	return now === 1 ? 'Block selected' : `${now} ${plural(now, 'block')} selected`;
}

/**
 * What to say about a change, or null. Undo and redo say nothing here (PageEditor says them with
 * their step), nor does a page that came in (`reloadDoc`), nor typing: the caret already reads what was typed.
 */
export function describeChange(tr: Transaction, before: EditorState, after: EditorState): string | null {
	if (isHistoryTransaction(tr) || tr.getMeta(RELOAD)) return null;
	if (tr.docChanged) return moved(tr, before.doc) ?? turned(tr, before.doc) ?? checked(tr, before.doc);
	return selection(before, after);
}

type Said = { text: string | null; seq: number };
const announceKey = new PluginKey<Said>('announce');

/** Says each change's `describeChange` through the kit's live region. */
export function announcePlugin(say: (text: string) => void = (text) => announce(text)): Plugin<Said> {
	return new Plugin<Said>({
		key: announceKey,
		state: {
			init: () => ({ text: null, seq: 0 }),
			apply(tr, prev, before, after) {
				const text = describeChange(tr, before, after);
				return text ? { text, seq: prev.seq + 1 } : prev;
			},
		},
		view: (view) => {
			let seen = announceKey.getState(view.state)?.seq ?? 0;
			return {
				update(v) {
					const said = announceKey.getState(v.state);
					if (!said || said.seq === seen) return;
					seen = said.seq;
					if (said.text) say(said.text);
				},
			};
		},
	});
}

export const pageAnnouncements: Extension = {
	name: 'announcements',
	requires: ['block-commands', 'box-select'],
	// Last: it only reads what the change did.
	plugins: () => [{ plugin: announcePlugin(), priority: -1000 }],
};
