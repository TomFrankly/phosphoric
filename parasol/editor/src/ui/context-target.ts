/**
 * What a right-click in the page is on, for the editor's right-click menu (EditorMenu.svelte):
 *  - whole blocks: the box-selected blocks when it lands on one of them, or a block with no text
 *    of its own (a picture, a player, a divider, a page). These get the block menu's items.
 *  - text: everything else. A right-click inside the selection keeps it (Copy copies it); anywhere
 *    else the caret moves there, as in Notion and every text editor.
 *
 */
import { TextSelection, type EditorState, type Selection } from 'prosemirror-state';
import { selectionBlock } from '../model/blocks';
import { selectedBlocks } from '../extensions/box-select';

/**
 * A right-click the editor leaves to the browser, so its own menu (spelling suggestions, Look Up,
 * Inspect) can still be reached: Shift or Option/Alt held. The page can't tell whether the
 * word under the pointer is misspelled (no browser says), so the modifier is the way to the
 * suggestions until the editor checks spelling itself. Control isn't one: on a Mac Control-click
 * is the right-click.
 */
export const wantsNativeMenu = (event: Pick<MouseEvent, 'shiftKey' | 'altKey'>) => event.shiftKey || event.altKey;

/** `blocks` are block starts (model/blocks.ts), in one container. */
export type ContextTarget = { kind: 'blocks'; blocks: number[]; boxed: boolean } | { kind: 'text'; selection: Selection };

/**
 * What the right-click at `pos` (a document position, or null off the text) is on. `before` is the
 * selection when the button went down, since the browser may have moved it (a Mac right-click
 * selects the word under the pointer).
 */
export function contextTarget(state: EditorState, pos: number | null, before: Selection = state.selection): ContextTarget {
	const { doc } = state;
	const boxed = selectedBlocks(state);
	const inBox = pos !== null && boxed.some((p) => pos >= p && pos < p + (doc.nodeAt(p)?.nodeSize ?? 0));
	if (boxed.length && (pos === null || inBox)) return { kind: 'blocks', blocks: boxed, boxed: true };
	const block = pos === null ? null : selectionBlock(doc.resolve(Math.min(pos, doc.content.size)));
	if (block?.node.isAtom) return { kind: 'blocks', blocks: [block.pos], boxed: false };
	if (pos === null || (!before.empty && pos >= before.from && pos <= before.to && before instanceof TextSelection)) return { kind: 'text', selection: before };
	return { kind: 'text', selection: TextSelection.near(doc.resolve(pos)) };
}
