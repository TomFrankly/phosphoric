/**
 * Any block can nest: a `depth` on every block (`blockAttrs`), the same flat model as list
 * rows, so a paragraph, a heading, a quote, a picture or a page block sits under the block above
 * it and moves with it, as in Notion. Children are the deeper blocks right after a block in the
 * same container (the document or a quote); real containers stay only for quotes (and, later,
 * columns, toggles and callouts). Grips, drag depth, Turn into, copy and paste and Markdown all
 * follow depth.
 *
 *   commands.ts  Tab and Shift+Tab, Enter on an empty nested line, Backspace at a nested line's start
 *   plugin.ts    the indent drawn (a node decoration), depth kept through a type change
 *
 * The depth logic is model/flat.ts's and model/depth.ts's; normalize keeps every block at most one
 * under the block above. Without this extension only list rows nest.
 */
import type { Extension } from '../../core/extension';
import { indentBlock, inNested, outdentAtStart, outdentBlock, outdentEmptyNested } from './commands';
import { nestPlugin } from './plugin';

export { indentBlock, inNested, outdentAtStart, outdentBlock, outdentEmptyNested } from './commands';
export { drawDepth, NEST_INDENT_REM, nestedAttrs, nestKey } from './plugin';

// 50, the containers band: after the list's own (50, listed first), before a quote swallows Tab (50, listed after).
const NEST = 50;

export const nest: Extension = {
	name: 'nest',
	blockAttrs: { depth: { default: 0 } },
	commands: () => ({
		'block.indent': { run: indentBlock, label: 'Indent', keys: ['Tab'] },
		'block.outdent': { run: outdentBlock, label: 'Outdent', keys: ['Shift-Tab'] },
	}),
	keys: () => ({
		Tab: [
			{ run: 'block.indent', priority: NEST },
			{ run: inNested, priority: NEST },
		],
		'Shift-Tab': [
			{ run: 'block.outdent', priority: NEST },
			{ run: inNested, priority: NEST },
		],
		// 50: with the list's empty-row Enter; before a quote's (10) and the split (-100).
		Enter: { run: outdentEmptyNested, priority: NEST },
		// 5: after a heading turns to text (10) and a quote's first line leaves it (10), before the page title (0) and the join.
		Backspace: { run: outdentAtStart, priority: 5 },
	}),
	// 26: decorations, beside the block colour's (25); the type-change fix runs before normalize (-900).
	plugins: () => [{ plugin: nestPlugin(), priority: 26 }],
};
