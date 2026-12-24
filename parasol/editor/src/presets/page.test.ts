/**
 * The page preset gives the old editor's schema, plugin order and key chains (editor.ts,
 * schema.ts and keymap.ts before the restructure).
 */
import { splitBlock } from 'prosemirror-commands';
import type { Command } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { buildEditor } from '../core/create';
import { keyChains } from '../core/keys';
import { buildSchema } from '../core/schema';
import type { Extension } from '../core/extension';
import { tableTools } from '../extensions/table-tools';
import { toggleHeadings } from '../extensions/toggle-heading';
import { wordCount } from '../extensions/word-count';
import { directiveViews } from '../ui/directive-view.svelte';
import { emojiExtensions } from '../ui/emoji-ui';
import { findExtensions } from '../ui/find-ui';
import { pageEditorExtensions } from './page-editor';
import { pageExtensions, pageExtensionsWith, schema } from './page';

/** A command's name in the chains: its registry name, or its function's (splitBlock is made by a factory, so it has none). */
const nameOf = (run: Command | string) => (typeof run === 'string' ? run : run === splitBlock ? 'splitBlock' : run.name || '?');

const mod = navigator.platform.includes('Mac') ? 'Meta' : 'Ctrl';

const options = { placeholder: '',onchange: () => {}, onmenus: () => {}, onslashkey: () => false, onerror: () => {}, blockMenu: { onmenu: () => {} } };

describe('the page preset', () => {
	it('builds the old schema, nodes and marks in the old order, then the unsupported nodes', () => {
		expect(Object.keys(schema.nodes)).toEqual(['doc', 'paragraph', 'heading', 'flat_list_item', 'blockquote', 'code_block', 'horizontal_rule', 'image', 'inline_image', 'video', 'embed', 'page', 'column_list', 'column', 'toggle', 'toggle_summary', 'callout', 'table', 'table_row', 'table_header', 'table_cell', 'database', 'database_tab', 'hard_break', 'mention', 'unsupported_block', 'unsupported_inline', 'text']);
		expect(Object.keys(schema.marks)).toEqual(['strong', 'em', 'underline', 'strikethrough', 'code', 'link', 'textColor', 'highlight']);
	});

	it('gives every block an id attribute, but not an unsupported block', () => {
		const withId = Object.values(schema.nodes).filter((t) => t.isBlock && t.spec.attrs?.id).map((t) => t.name);
		expect(withId).toEqual(['paragraph', 'heading', 'flat_list_item', 'blockquote', 'code_block', 'horizontal_rule', 'image', 'video', 'embed', 'page', 'column_list', 'toggle', 'callout', 'table', 'database']);
	});

	it('shares one schema between the preset, the editor preset and a rebuild', () => {
		expect(buildSchema(pageEditorExtensions)).toBe(schema);
		expect(buildSchema([...pageExtensions])).toBe(schema);
	});

	it('puts the plugins in the old editorPlugins order', () => {
		const { plugins } = buildEditor(pageEditorExtensions, options);
		expect(plugins.map((p) => `${p.priority} ${p.from}`)).toEqual([
			'Infinity core:runtime',
			// The gap classes the element before a block gives it, drawn on the DOM only: the first view
			// to update, so the grip and the other views that measure see the blocks where the gaps put them.
			'2000 core:gaps',
			// Hemingway mode, off until turned on: a refused key stops before anything else acts on it.
			'1010 hemingway',
			// A paste or drop noted for the page blocks (a copy becomes a link).
			'1000 page',
			'1000 caret-first',
			// Enter and Backspace from keyboards that send no key (Android).
			'1000 soft-keyboard',
			// Mod+Shift+V marked, then the paste pipeline's start: the trace and the undo step.
			'1000 paste',
			'1000 paste:start',
			// Takes out what's selected ahead of an edit, where ProseMirror's own delete would take more.
			'999 selection-delete',
			// The clicks, once the view's own props, which ran before any plugin's.
			'990 media',
			'990 page',
			'990 mention',
			'990 link',
			'980 paste:code',
			// A paste in a table goes into its cells.
			'975 table:cells',
			'970 paste:own-type',
			'960 paste:external-html',
			'955 paste:html-lists',
			'950 paste:image',
			'941 media',
			'940 media:files',
			// The Paste as menu after a pasted address takes its keys first.
			'510 paste',
			'500 menus',
			'450 block-handles',
			// The column resize handle: a view beside the grip.
			'445 columns',
			// The table's row and column grips, and its sideways scroll to the caret.
			'440 table',
			'440 table',
			'410 block-select',
			'400 box-select',
			'300 clipboard',
			// A table in plain text: tabs, lined-up columns, pipe rows.
			'295 table:text-table',
			'290 paste:markdown',
			'280 paste:fit',
			'200 mention',
			'150 core:input-rules',
			// ⌘K, which stops the key when it opens the link field.
			'105 link',
			// The keymap holds every extension's keys, then the base keymap's (the old ⌘/ keymap too).
			'100 core:keymap',
			// The numbers and the to-do click, then the to-dos' checkboxes for screen readers.
			// prosemirror-tables: cell selection, Left and Right across cells, fixing tables.
			'90 table',
			'50 list',
			'50 list',
			'40 insert-line',
			// Which toggles are open: decorations, beside the placeholder's.
			'35 toggle',
			// Code blocks' defaults: wrap, line numbers, Tab; before their decorations read them.
			'31 code',
			// The text the link field will link, held while the field has focus.
			'30 link',
			'30 placeholder',
			'30 atom-selection',
			// Code blocks' colours, line numbers and look.
			'30 code-views',
			// Links the app marks broken.
			'29 link',
			// Nested blocks drawn in, and a depth kept through a change of type.
			'26 nest',
			'25 color',
			'25 color',
			// A stored code mark dropped once the caret is away from code, then the format mode
			// that keeps a format turned on at a bare caret.
			'22 marks',
			'22 marks',
			'20 cursors',
			'10 cursors',
			// The steps plugin (undo step grouping), then prosemirror-history itself.
			'0 history',
			'0 history',
			// Undo and redo put the box selection back, read after the history.
			'-1 box-select',
			// Block-step scrolling, a fallback for any extension's own.
			'-100 scroll',
			// The mark a reveal leaves for a moment (an app's "Jump to").
			'-100 scroll',
			// Page blocks and the tree kept in step, before the fix-ups that settle what it makes.
			'-800 page',
			'-900 normalize',
			'-950 block-ids',
			'-1000 paste:prosemirror',
			'-1000 section',
			// Screen-reader announcements (ui/announce.ts): they only read what a change did.
			'-1000 announcements',
		]);
	});

	it('adds these plugins and keys with every PageEditor option on', () => {
		// PageEditor's list with `directives`, `htmlComments`, `footnotes`, `find`, `onwords`, `emoji`, `toggleHeadings` and `tableTools`.
		const everything = [...pageExtensionsWith({ directives: true, htmlComments: true, footnotes: true }, pageEditorExtensions), directiveViews, ...findExtensions, wordCount, ...emojiExtensions, toggleHeadings, tableTools];
		const base = buildEditor(pageEditorExtensions, options);
		const full = buildEditor(everything, options);
		const added = <T,>(all: T[], some: T[]) => all.filter((x) => !some.includes(x));
		const named = (built: typeof full) => built.plugins.map((p) => `${p.priority} ${p.from}`);
		expect(added(named(full), named(base))).toEqual([
			// A reference's click and a note's number.
			'990 footnotes',
			// The `:` list's keys.
			'500 emoji',
			// Dragging a row or column by its grip; the + strips on a table's edges.
			'440 table-tools',
			'440 table-tools',
			// The numbers in reading order, and the relabelling that follows them.
			'36 footnotes',
			// The matches and the current one.
			'30 find',
			// The word count after a change.
			'-200 word-count',
		]);
		const chains = (built: typeof full, list: Extension[]) => keyChains(list, built.ctx).flatMap((k) => k.chain.map((b) => `${k.key}: ${b.from} ${b.priority}`));
		expect(added(chains(full, everything), chains(base, pageEditorExtensions))).toEqual([
			// Enter on a selected reference goes to its note.
			'Enter: footnotes 105',
			// A toggle heading back to its heading from its title's start.
			'Backspace: toggle-headings 55',
			// Insert a footnote (⌘⇧8, ahead of the bulleted list), and go between a reference and its note (⌘⌥8, ahead of the code block).
			`Shift-${mod}-8: footnotes 10`,
			`Shift-${mod}-8: footnotes 9`,
			`${mod}-Alt-8: footnotes 10`,
			`${mod}-f: find 0`,
			`${mod}-g: find 0`,
			`Shift-${mod}-g: find 0`,
		]);
	});

	it('leaves the grip out without blockMenu, and keeps its keys', () => {
		const { blockMenu: _, ...rest } = options;
		const built = buildEditor(pageEditorExtensions, rest);
		expect(built.plugins.some((p) => p.from === 'block-handles')).toBe(false);
		expect(keyChains(pageEditorExtensions, built.ctx).find((k) => k.key.endsWith('-/'))?.chain.map((b) => b.from)).toEqual(['block-handles']);
	});

	it('chains Enter, Backspace, Tab and the rest in the old order', () => {
		const { ctx } = buildEditor(pageEditorExtensions, options);
		const chains = Object.fromEntries(keyChains(pageEditorExtensions, ctx).map((k) => [k.key, k.chain.map((b) => `${b.from} ${nameOf(b.run)}`)]));

		expect(chains['Enter']).toEqual([
			'page page.open',
			'media paragraphAfterSelectedNode',
			// In a table, the cell below.
			'table table.cellBelow',
			'paragraph insertParagraphAboveAtBlockStart',
			'list list.splitOrExit',
			// An empty nested line goes out a level before it leaves anything else.
			'nest outdentEmptyNested',
			// A summary's text goes into its toggle; an empty last line inside leaves it.
			'toggle enterFromSummary',
			'toggle exitToggleOnEnter',
			// An empty last line in a callout leaves it.
			'callout exitCalloutOnEnter',
			'heading exitHeadingOnEnter',
			'quote exitEmptyBlockquote',
			'code newlineInCodeBlock',
			// A new line at the end of a nested block keeps its depth.
			'paragraph splitKeepingDepth',
		]);
		// Mod+Enter checks a to-do, after code's and a picture's; a selected page block opens first;
		// Mod+Enter leaves a table; in a summary it opens or closes the toggle (a summary is never a to-do).
		expect(chains[`${mod}-Enter`]).toEqual(['page page.open', 'code code.exit', 'media paragraphAfterSelectedNode', 'table table.leave', 'list list.toggleTodo', 'toggle toggle.flip']);
		expect(chains['Shift-Enter']).toEqual(['code code.exit', 'hard-break insertHardBreak']);
		// The block after a quote joins it first (60); a quote's first line leaves it last (10, after headings and code).
		expect(chains['Backspace']).toEqual([
			'history history.undoRule',
			// A cell's start keeps the cell before it out.
			'table keepCellEdge',
			'quote joinIntoQuoteAbove',
			'list convertTopLevelFlatListOnBackspace',
			'list joinNestedFlatListOnBackspace',
			// A summary's start unwraps its toggle; the line after a closed toggle joins its summary.
			'toggle unwrapOnBackspace',
			'toggle joinSummaryOnBackspace',
			'heading unsetEmptyHeading',
			'quote backspaceAtQuoteStart',
			'code unsetCode',
			// The start of a callout's first line unwraps it.
			'callout unwrapCalloutAtStart',
			// The start of a nested line takes it out a level, once nothing else has.
			'nest outdentAtStart',
			// An empty first paragraph goes to the page's title, after every block's own Backspace.
			'page-title backspaceIntoTitle',
		]);
		// Tab stays in the editor in a quote too (and a callout).
		// Any other block nests after a list row's own; a nested block keeps Tab too.
		// A table's cells first.
		// In a code block, Tab indents its lines before anything moves the block.
		expect(chains['Tab']).toEqual(['table table.nextCell', 'code code.indent', 'list list.indent', 'list inList', 'nest block.indent', 'nest inNested', 'quote inQuote', 'callout inCallout']);
		expect(chains['Shift-Tab']).toEqual(['table table.previousCell', 'code code.outdent', 'list list.outdent', 'list inList', 'nest block.outdent', 'nest inNested', 'quote inQuote', 'callout inCallout']);
		// A selected block's arrows go to the next block before the title takes ↑.
		// Along a table's column, and into a table from the line next to it; the caret steps over a closed toggle's blocks.
		expect(chains['ArrowUp']).toEqual(['table alongColumn', 'cursors pastSelectedBlock', 'toggle overHidden', 'page-title upIntoTitle']);
		expect(chains['ArrowDown']).toEqual(['table alongColumn', 'cursors pastSelectedBlock', 'toggle overHidden']);
		// Notion's keys that only one extension binds.
		expect(chains[`${mod}-Alt-9`]).toEqual(['page page.fromLine']);
		expect(chains['Home']).toEqual(['cursors blockEdge']);
		expect(chains['Shift-End']).toEqual(['cursors blockEdge']);
	});
});
