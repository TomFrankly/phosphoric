/**
 * Colouring text and blocks. Picking a colour replaces the old one in one step (one undo), and
 * Default takes it off. `colorsAt` says which colour all of the selection has, for the bar to
 * show as picked.
 *
 */
import type { MarkType, Node } from 'prosemirror-model';
import type { Command, EditorState } from 'prosemirror-state';
import { noteColor } from './last';
import { isBlockColor, isColor, type BlockColor, type ColorName } from './palette';

export type ColorMark = 'textColor' | 'highlight';

/** Sets the text colour or highlight on the selection (null takes it off); with only a caret, on what's typed next. */
export const setColor =
	(mark: ColorMark, color: ColorName | null): Command =>
	(state, dispatch) => {
		const type = state.schema.marks[mark];
		if (!type) return false;
		const { empty, $from, ranges } = state.selection;
		if (empty) {
			if (dispatch) {
				const marks = type.removeFromSet(state.storedMarks ?? $from.marks());
				dispatch(noteColor(state.tr.setStoredMarks(color ? type.create({ color }).addToSet(marks) : marks), { mark, color }));
			}
			return true;
		}
		if (dispatch) {
			const tr = state.tr;
			for (const { $from: a, $to: b } of ranges) {
				tr.removeMark(a.pos, b.pos, type);
				if (color) tr.addMark(a.pos, b.pos, type.create({ color }));
			}
			dispatch(noteColor(tr, { mark, color }).scrollIntoView());
		}
		return true;
	};

/** The colour all of the selection's text has for this mark, or null (none, or more than one). */
export function colorOn(state: EditorState, type: MarkType | undefined): ColorName | null {
	if (!type) return null;
	const { from, to, empty, $from } = state.selection;
	if (empty) {
		const color = type.isInSet(state.storedMarks ?? $from.marks())?.attrs.color;
		return isColor(color) ? color : null;
	}
	let found: ColorName | null | undefined;
	state.doc.nodesBetween(from, to, (node) => {
		if (found === null || !node.isText) return found !== null;
		const color = type.isInSet(node.marks)?.attrs.color;
		found = found === undefined || found === color ? (isColor(color) ? color : null) : null;
		return false;
	});
	return found ?? null;
}

/** The text colour and highlight all of the selection has. */
export const colorsAt = (state: EditorState) => ({
	text: colorOn(state, state.schema.marks.textColor),
	highlight: colorOn(state, state.schema.marks.highlight),
});

/** Gives these blocks (their positions) a colour, or none: one step, replacing what they had. */
export const setBlockColor =
	(positions: number[], color: BlockColor | null): Command =>
	(state, dispatch) => {
		const blocks = positions.filter((pos) => 'color' in (state.doc.nodeAt(pos)?.attrs ?? {}));
		if (!blocks.length) return false;
		if (dispatch) {
			const tr = state.tr;
			for (const pos of blocks) tr.setNodeAttribute(pos, 'color', color);
			dispatch(tr);
		}
		return true;
	};

/** The colour these blocks all have, or null. */
export function blockColorOf(nodes: Node[]): BlockColor | null {
	const colors = new Set(nodes.map((n) => n.attrs.color ?? null));
	const [one] = colors;
	return colors.size === 1 && isBlockColor(one) ? one : null;
}
