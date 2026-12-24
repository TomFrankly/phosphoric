/**
 * Colour: text colour and highlight on text (marks), and a block's colour or background
 * (a `color` attribute on every block, as Notion's blocks have). Nine colours, Notion's, drawn
 * with Parasol UI's hues so they follow the theme. The format bar's Colour button and the block menu's
 * Colour pick them (ui/ColorPanel.svelte, ui/BlockColorMenu.svelte).
 *
 * ⌘⇧H sets the last colour picked again (Notion's key).
 *
 * Text color and highlight are written in Markdown as other editors read them (`==text==`, and
 * `<span style="color: red">` / `<mark style="background-color: blue">`; ./markdown.ts). A block's
 * color has no Markdown and is written without it.
 */
import type { Extension } from '../../core/extension';
import { both } from '../../core/keys';
import { setColor } from './commands';
import { applyLastColor, lastColorPlugin } from './last';
import { blockColorPlugin } from './plugin';
import { colorMarkdown } from './markdown';
import { colorMarks } from './schema';

export { COLORS, blockColorParts, colorLabel, isBlockColor, isColor, textColorVar, tintVar, type BlockColor, type ColorName } from './palette';
export { blockColorOf, colorOn, colorsAt, setBlockColor, setColor, type ColorMark } from './commands';

export const color: Extension = {
	name: 'color',
	marks: colorMarks,
	markdown: colorMarkdown,
	blockAttrs: { color: { default: null } },
	// 25: decorations only, after the placeholder's (30) and before the drop cursor (20); the order doesn't matter to either.
	// last-color holds state only; its place doesn't matter.
	plugins: () => [{ plugin: blockColorPlugin(), priority: 25 }, { plugin: lastColorPlugin(), priority: 25 }],
	commands: () => ({ 'color.last': { run: applyLastColor(setColor), label: 'Last color', keys: ['Mod-Shift-h'] } }),
	keys: () => both('Mod-Shift-h', { run: 'color.last' }),
};
