/**
 * Whole-block commands: move, duplicate, delete, insert a paragraph, turn into another kind (the
 * grip, its menu and the block keys use them), and ⌘A that selects the block's text first.
 */
import { both } from '../../core/keys';
import type { Extension } from '../../core/extension';
import { selectBlockThenAll } from './select-all';

export * from './blocks';
export { selectBlockThenAll } from './select-all';

export const blockCommands: Extension = {
	name: 'block-commands',
	requires: ['list'],
	commands: () => ({ 'blocks.selectAll': { run: selectBlockThenAll, label: 'Select all', keys: ['Mod-a'] } }),
	// 0, the plain band; the base keymap's select-all comes after it.
	keys: () => ({ ...both('Mod-a', { run: 'blocks.selectAll' }) }),
};
