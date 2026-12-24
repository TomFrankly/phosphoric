/**
 * The drop cursor (a line where a drag will land), the gap cursor (a caret beside a picture
 * or a divider where no text can go), and ↑ ↓ from a selected block to the next one
 * (commands.ts), so the gap cursor never stops between two pictures on the way; Home and End to
 * the caret's block's edges on a Mac; Alt+← → by word off a Mac, never the browser's Back.
 */
import { dropCursor } from 'prosemirror-dropcursor';
import { gapCursor } from 'prosemirror-gapcursor';
import type { Extension } from '../../core/extension';
import { arrowPastSelectedBlock, toBlockEdge, wordMove } from './commands';

export { arrowPastSelectedBlock, toBlockEdge, wordMove } from './commands';

// 100, atoms and special blocks: a selected block's arrows go before the title's (0) and the gap cursor's plugin.
const ATOM = 100;

export const cursors: Extension = {
	name: 'cursors',
	keys: () => ({
		ArrowUp: { run: arrowPastSelectedBlock(-1), priority: ATOM },
		ArrowDown: { run: arrowPastSelectedBlock(1), priority: ATOM },
		Home: { run: toBlockEdge('start') },
		End: { run: toBlockEdge('end') },
		'Shift-Home': { run: toBlockEdge('start', true) },
		'Shift-End': { run: toBlockEdge('end', true) },
		// Off a Mac, a word left or right instead of the browser's Back and Forward.
		'Alt-ArrowLeft': { run: wordMove(-1) },
		'Alt-ArrowRight': { run: wordMove(1) },
	}),
	plugins: () => [
		// 20 and 10: after the keymap (100) and the + line (40), so their keys and clicks come last, as before.
		{ plugin: dropCursor({ color: 'var(--ring)', width: 2 }), priority: 20 },
		{ plugin: gapCursor(), priority: 10 },
	],
};
