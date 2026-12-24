/**
 * Block selection from the keyboard and the pointer, as in Notion: Escape selects the caret's
 * block, Shift+↑ ↓ past a block's edge and a third ⌘A select blocks, and with blocks selected Tab,
 * ⌘D, ⌘⇧↑ ↓ and ⌘⌥0–8 act on all of them (plugin.ts). The selection itself is box select's
 * (box-select/state.ts); the grip's click (block-handles) selects through box-select/shape.ts.
 *
 * The keys are Notion's.
 */
import type { Extension } from '../../core/extension';
import { duplicateSelected, extendPastEdge, selectCaretBlock, selectEveryBlock } from './commands';
import { blockSelectPlugin } from './plugin';

export { duplicateSelected, extendPastEdge, selectCaretBlock, selectEveryBlock, shiftSelected, turnKeepingSelection, turnSelected } from './commands';
export { TURN_KEYS } from './plugin';

export const blockSelect: Extension = {
	name: 'block-select',
	requires: ['box-select', 'block-commands', 'block-handles', 'list'],
	commands: () => ({
		// Bound in plugin.ts, which stops the key from going on (see there).
		'blocks.select': { run: selectCaretBlock, label: 'Select block', keys: ['Escape'] },
		'blocks.duplicate': { run: duplicateSelected, label: 'Duplicate', keys: ['Mod-d'] },
		'blocks.selectUp': { run: extendPastEdge(-1), label: 'Select block above', keys: ['Shift-ArrowUp'] },
		'blocks.selectDown': { run: extendPastEdge(1), label: 'Select block below', keys: ['Shift-ArrowDown'] },
	}),
	keys: () => ({
		'Mod-d': { run: 'blocks.duplicate' },
		'Mod-D': { run: 'blocks.duplicate' },
		'Shift-ArrowUp': { run: 'blocks.selectUp' },
		'Shift-ArrowDown': { run: 'blocks.selectDown' },
		// 10: before block-commands' ⌘A (0), which selects the block's text, then the page; a third press selects every block.
		'Mod-a': { run: selectEveryBlock, priority: 10 },
		'Mod-A': { run: selectEveryBlock, priority: 10 },
	}),
	// 410: just before box select (400), so these keys act on the selected blocks before box select lets them go.
	plugins: (ctx) => [{ plugin: blockSelectPlugin(ctx), priority: 410 }],
};
