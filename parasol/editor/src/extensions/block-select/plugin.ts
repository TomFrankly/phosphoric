/**
 * The keys and clicks of the block selection that box select's own plugin (box-select.ts:
 * Backspace, ↑ ↓, Enter, Escape, copy) leaves alone. It runs just before box select, so while
 * blocks are selected these keys act on them instead of letting the selection go:
 *
 *   Tab / Shift+Tab   indent or outdent the selected list rows (all or none; always taken)
 *   ⌘D                duplicate them, the copies selected
 *   ⌘A                select every block
 *   ⌘⇧↑ ⌘⇧↓           move them (`blocks.up` / `blocks.down`)
 *   ⌘⌥0–8             turn them into text, a heading, a list, code
 *   ⌘↵                open or close the selected toggles (`toggle.flip`); with none, box
 *                     select's ⌘↵ checks the selected to-dos
 *
 * Escape with no blocks selected selects the caret's block (`blocks.select`). It is bound here,
 * not in the keymap, so it can stop the key going further: the same Escape mustn't also close the
 * page or the dialog around it. Shift+click on a block extends the
 * selection to it; ⌘⇧ click adds or takes away one block.
 */
import { Plugin, type Command } from 'prosemirror-state';
import { keydownHandler } from 'prosemirror-keymap';
import type { EditorView } from 'prosemirror-view';
import type { EditorContext } from '../../core/extension';
import { selectionBlock } from '../../model/blocks';
import { TURN_INTO, type BlockKind } from '../block-commands';
import { extendedSelection, hasBlockSelection, selectBlocks, toggledSelection } from '../box-select';
import { duplicateSelected, selectEveryBlock, shiftSelected, turnSelected } from './commands';

/**
 * ⌘⌥ and a digit, as Notion has them, from TURN_INTO's keys (7 only with the toggle extension;
 * 9, a page, turns the caret's line only: page extension).
 */
export const TURN_KEYS: Record<string, BlockKind> = Object.fromEntries(
	TURN_INTO.flatMap((t) => (/^Mod-Alt-\d$/.test(t.key) ? [[t.key.slice(-1), t.id]] : [])),
);

function selectedKeys(ctx: EditorContext) {
	const named =
		(name: string): Command =>
		(state, dispatch, view) =>
			ctx.commands.get(name)?.run(state, dispatch, view) ?? false;
	const bindings: Record<string, Command> = {
		Tab: shiftSelected('indent'),
		'Shift-Tab': shiftSelected('outdent'),
		// A letter and its capital (Caps Lock on), as core's `both` binds them.
		'Mod-d': duplicateSelected,
		'Mod-D': duplicateSelected,
		'Mod-a': selectEveryBlock,
		'Mod-A': selectEveryBlock,
		'Mod-Shift-ArrowUp': named('blocks.up'),
		'Mod-Shift-ArrowDown': named('blocks.down'),
		// False with no toggle selected (or no toggle extension), so the key goes on to box select's to-dos.
		'Mod-Enter': named('toggle.flip'),
	};
	for (const [digit, kind] of Object.entries(TURN_KEYS)) bindings[`Mod-Alt-${digit}`] = turnSelected(kind);
	return keydownHandler(bindings);
}

/** Where the block under the pointer starts (in its innermost container); -1 if none. */
function blockAtPointer(view: EditorView, e: MouseEvent): number {
	const hit = view.posAtCoords({ left: e.clientX, top: e.clientY });
	if (!hit) return -1;
	const pos = hit.inside >= 0 ? hit.inside : hit.pos;
	return selectionBlock(view.state.doc.resolve(Math.min(pos, view.state.doc.content.size)))?.pos ?? -1;
}

export function blockSelectPlugin(ctx: EditorContext): Plugin {
	const keys = selectedKeys(ctx);
	return new Plugin({
		props: {
			handleKeyDown(view, e) {
				if (hasBlockSelection(view.state)) return keys(view, e);
				if (e.key !== 'Escape' || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return false;
				const select = ctx.commands.get('blocks.select');
				if (!select?.run(view.state, view.dispatch, view)) return false;
				// The guard: this Escape selected a block; nothing around the editor should act on it too.
				e.stopPropagation();
				return true;
			},
			handleDOMEvents: {
				mousedown(view, e) {
					if (!e.shiftKey || e.altKey || e.button !== 0) return false;
					const mod = e.metaKey || e.ctrlKey;
					if (!mod && !hasBlockSelection(view.state)) return false;
					const pos = blockAtPointer(view, e);
					if (pos < 0) return false;
					e.preventDefault();
					selectBlocks(view, mod ? toggledSelection(view.state, pos) : extendedSelection(view.state, pos));
					return true;
				},
			},
		},
	});
}
