/**
 * Making, changing and leaving callouts:
 *
 *   `/` menu        Note, Tip, Important, Warning or Caution callout: the caret's block (and the
 *                   blocks nested under it) go into a new callout of that kind; in a callout, the
 *                   item changes its kind instead
 *   the kind menu   at the callout's top (view.ts): `setKindIn`
 *   the block menu  Show icon and Show kind: `toggleCalloutIcon`, `toggleCalloutKind`
 *   the icon        a click opens the icon picker (view.ts): `setIconIn`
 *   Enter           on an empty last line inside: that line leaves the callout
 *   Backspace       at the start of a callout's first line: the callout goes, its blocks stay
 *   Tab             taken in a callout, so focus doesn't leave the editor (as in a quote)
 *
 * The keys follow the toggle's and the quote's.
 */
import { Fragment, type Node } from 'prosemirror-model';
import { TextSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state';
import { blockAt } from '../../model/blocks';
import { depthOf, keepDepth, withDepth } from '../../model/depth';
import { groupEnd } from '../list';
import { CALLOUT, calloutIcon, calloutKindOrNone, DEFAULT_CALLOUT_ICON, kindIcon, typeIcon, typeKind, type CalloutKind } from './schema';

const isCallout = (node: Node | null | undefined) => node?.type.name === CALLOUT;

/** The callout the caret is in, innermost first, or null. */
export function calloutAt(state: EditorState): { pos: number; node: Node } | null {
	const { $from } = state.selection;
	for (let d = $from.depth; d > 0; d--) if (isCallout($from.node(d))) return { pos: $from.before(d), node: $from.node(d) };
	return null;
}

/** Whether `icon` is `kind`'s own icon (the one it came with). */
const isKindIcon = (icon: unknown, kind: CalloutKind | null) => {
	const i = calloutIcon(icon);
	return !!i && !!kind && i.type === 'icon' && i.name === kindIcon(kind).name;
};

/**
 * In `tr`, the callout at `pos` becomes `kind` (null: no kind). An icon that was the old kind's
 * own becomes the new kind's; one chosen in the picker stays. False where there's no callout.
 */
export function setKindIn(tr: Transaction, pos: number, kind: CalloutKind | null): boolean {
	const node = tr.doc.nodeAt(pos);
	if (!isCallout(node)) return false;
	const was = calloutKindOrNone(node!.attrs.kind);
	if (was === kind) return true;
	const marker = typeof node!.attrs.marker === 'string' ? node!.attrs.marker : null;
	// An icon that was the old kind's, or the Markdown type's, becomes the new kind's.
	const ownIcon = isKindIcon(node!.attrs.icon, was) || (!!marker && JSON.stringify(calloutIcon(node!.attrs.icon)) === JSON.stringify(typeIcon(marker)));
	const icon = kind && ownIcon ? kindIcon(kind) : node!.attrs.icon;
	// The type it was read as goes once it reads as another kind: it's written as GitHub's kind.
	tr.setNodeMarkup(pos, null, { ...node!.attrs, kind, icon, marker: marker && typeKind(marker) === kind ? marker : null });
	return true;
}

/** In `tr`, the callout at `pos` shows `icon` (an icon value), or none. False where there's no callout. */
export function setIconIn(tr: Transaction, pos: number, icon: unknown): boolean {
	const node = tr.doc.nodeAt(pos);
	if (!isCallout(node)) return false;
	const next = calloutIcon(icon);
	if (JSON.stringify(next) !== JSON.stringify(calloutIcon(node!.attrs.icon))) tr.setNodeMarkup(pos, null, { ...node!.attrs, icon: next });
	return true;
}

/** Show icon (the block menu): the callout at `pos` gets an icon (its kind's, else the info bubble), or loses it. */
export const toggleCalloutIcon =
	(pos: number): Command =>
	(state, dispatch) => {
		const node = state.doc.nodeAt(pos);
		if (!isCallout(node)) return false;
		if (dispatch) {
			const kind = calloutKindOrNone(node!.attrs.kind);
			const tr = state.tr;
			setIconIn(tr, pos, calloutIcon(node!.attrs.icon) ? null : kind ? kindIcon(kind) : DEFAULT_CALLOUT_ICON);
			dispatch(tr);
		}
		return true;
	};

/** Show kind (the block menu): the callout at `pos` gets a kind (Note) with its menu on top, or loses it. */
export const toggleCalloutKind =
	(pos: number): Command =>
	(state, dispatch) => {
		const node = state.doc.nodeAt(pos);
		if (!isCallout(node)) return false;
		if (dispatch) {
			const tr = state.tr;
			setKindIn(tr, pos, calloutKindOrNone(node!.attrs.kind) ? null : 'note');
			dispatch(tr);
		}
		return true;
	};

/** The callout around the caret becomes `kind`; false when the caret isn't in one. */
export const setCalloutKind =
	(kind: CalloutKind | null): Command =>
	(state, dispatch) => {
		const c = calloutAt(state);
		if (!c) return false;
		if (dispatch) {
			const tr = state.tr;
			setKindIn(tr, c.pos, kind);
			dispatch(tr);
		}
		return true;
	};

/**
 * The caret's block goes into a new callout at its depth, the caret where it was; the blocks
 * nested under it come inside, nested under it as they were (as a toggle takes them). With a
 * `kind`, the callout shows it and its icon (GitHub's alert); without, it's the plain box.
 */
export const wrapInCallout =
	(kind: CalloutKind | null = null): Command =>
	(state, dispatch) => {
		const type = state.schema.nodes[CALLOUT];
		const block = blockAt(state.selection.$from);
		if (!type || !block) return false;
		const c = block.container;
		if (!c.node.canReplaceWith(block.index, block.index + 1, type)) return false;
		if (dispatch) {
			const end = groupEnd(c.node, block.index);
			const base = depthOf(block.node);
			const inside: Node[] = [];
			let to = block.pos;
			for (let i = block.index; i < end; i++) {
				const child = c.node.child(i);
				inside.push(withDepth(child, depthOf(child) - base));
				to += child.nodeSize;
			}
			const made = type.create(keepDepth(type, base, { kind, icon: kind ? kindIcon(kind) : null }), inside);
			const tr = state.tr.replaceWith(block.pos, to, made);
			// Only depths changed inside, so every position in it is one further on (past the callout's start).
			const { anchor, head, from } = state.selection;
			const within = Math.max(anchor, head) <= to;
			tr.setSelection(within ? TextSelection.between(tr.doc.resolve(anchor + 1), tr.doc.resolve(head + 1)) : TextSelection.near(tr.doc.resolve(from + 1)));
			dispatch(tr.scrollIntoView());
		}
		return true;
	};

/**
 * The `/` menu's callout. A kind's (Note callout …) changes the kind of the callout the caret is
 * in, else makes one; the plain Callout always makes one (in a callout, a callout inside it).
 */
export const calloutFromMenu =
	(kind: CalloutKind | null = null): Command =>
	(state, dispatch, view) =>
		(kind !== null && setCalloutKind(kind)(state, dispatch, view)) || wrapInCallout(kind)(state, dispatch, view);

/** Enter on an empty paragraph that is the last of a callout's blocks (not its only one): it moves out, under the callout. */
export const exitCalloutOnEnter: Command = (state, dispatch) => {
	const { $from, empty } = state.selection;
	const { paragraph } = state.schema.nodes;
	if (!empty || $from.parent.type !== paragraph || $from.parent.content.size || $from.depth < 2) return false;
	const callout = $from.node(-1);
	if (!isCallout(callout) || callout.childCount < 2 || $from.index(-1) !== callout.childCount - 1 || depthOf($from.parent)) return false;
	if (dispatch) {
		const line = $from.before();
		const end = $from.after(-1);
		const tr = state.tr.delete(line, line + $from.parent.nodeSize);
		const at = end - $from.parent.nodeSize;
		tr.insert(at, paragraph.create(keepDepth(paragraph, depthOf(callout))));
		tr.setSelection(TextSelection.create(tr.doc, at + 1));
		dispatch(tr.scrollIntoView());
	}
	return true;
};

/**
 * Backspace at the start of a callout's first line: the callout goes and its blocks take its
 * place, at its depth (Notion turns a callout back into text). Code keeps its own Backspace.
 */
export const unwrapCalloutAtStart: Command = (state, dispatch) => {
	const { $from, empty } = state.selection;
	if (!empty || $from.parentOffset !== 0 || $from.depth < 2) return false;
	if (!$from.parent.isTextblock || $from.parent.type.spec.code) return false;
	const callout = $from.node(-1);
	if (!isCallout(callout) || $from.index(-1) !== 0) return false;
	if (dispatch) {
		const pos = $from.before(-1);
		const base = depthOf(callout);
		const blocks: Node[] = [];
		callout.forEach((child) => blocks.push(withDepth(child, depthOf(child) + base)));
		const tr = state.tr.replaceWith(pos, pos + callout.nodeSize, Fragment.from(blocks));
		tr.setSelection(TextSelection.create(tr.doc, pos + 1));
		dispatch(tr.scrollIntoView());
	}
	return true;
};

/** Tab in a callout is taken, so focus doesn't leave the editor mid-callout. */
export const inCallout: Command = (state) => calloutAt(state) !== null;
