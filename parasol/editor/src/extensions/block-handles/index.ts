/**
 * The block grip (drag to move, click to select the block and open its menu) and the block keys:
 * ⌘/ opens the menu, ⌘⇧↑ ⌘⇧↓ (or ⌥⇧↑ ⌥⇧↓) move the blocks. The keys are bound with or without
 * the grip; the grip shows only when the host passes `blockMenu` (its menu is the host's).
 */
import type { Extension } from '../../core/extension';
import { blockHandlesPlugin, openBlockMenu, type BlockHandlesOptions } from './handles';
import { moveSelectedBlocks } from './move';

export { blockHandlesKey, blockHandlesPlugin, openBlockMenu, releaseBlockMenu, type BlockHandlesOptions, type BlockMenuOpen } from './handles';
export { keepBoxed, moveSelectedBlocks } from './move';
export { gripBlock } from './geometry';
export { clampDepth, dropBlocks, dropDepths, dropsInPlace, type DepthRange, type DropOptions, type DropTarget } from './drop';

declare module '../../core/options' {
	interface EditorOptions {
		/**
		 * The block grip: its menu is wanted (a click on the grip, or ⌘/), and how the grip is
		 * dressed (its tooltip). No grip without it; ⌥⇧↑ ⌥⇧↓ move blocks either way.
		 */
		blockMenu?: BlockHandlesOptions;
	}
}

export const blockHandles: Extension = {
	name: 'block-handles',
	requires: ['block-commands', 'box-select'],
	commands: () => ({
		'blocks.menu': { run: (_state, _dispatch, view) => !!view && openBlockMenu(view), label: 'Block menu', keys: ['Mod-/'] },
		'blocks.up': { run: moveSelectedBlocks('up'), label: 'Move up', keys: ['Mod-Shift-ArrowUp', 'Alt-Shift-ArrowUp'] },
		'blocks.down': { run: moveSelectedBlocks('down'), label: 'Move down', keys: ['Mod-Shift-ArrowDown', 'Alt-Shift-ArrowDown'] },
	}),
	// 0, the plain band: no other extension binds these keys. Box select (400) lets them through to here.
	keys: () => ({
		'Mod-/': { run: 'blocks.menu' },
		// ⌘⇧↑ ↓ are Notion's; ⌥⇧↑ ↓ stay for the hands that learned them.
		'Mod-Shift-ArrowUp': { run: 'blocks.up' },
		'Mod-Shift-ArrowDown': { run: 'blocks.down' },
		'Alt-Shift-ArrowUp': { run: 'blocks.up' },
		'Alt-Shift-ArrowDown': { run: 'blocks.down' },
	}),
	// 450: after the menus (500), before box select (400): the grip's view only, no keys or paste.
	plugins: ({ options }) => (options.blockMenu ? [{ plugin: blockHandlesPlugin(options.blockMenu), priority: 450 }] : []),
};
