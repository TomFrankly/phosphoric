/**
 * Sub-page blocks: a page inside this one, placed in its text as its own block, as
 * Notion's. The app's tree (`services.pages`, `@parasolui/tree`'s `pagesService`) owns which pages are
 * inside which; the block is a view of one child page, and the sync plugin (sync.ts) keeps the
 * tree and the blocks in step. Needs `createEditor({ page })` (PageEditor's `id`) to know which
 * page it edits; without it and a pages service, blocks draw from their saved title and nothing
 * is reported.
 *
 *   schema.ts    the `page` node ({ page, title })
 *   blocks.ts    where the page blocks are; the editor's own page
 *   sync.ts      blocks ↔ tree: delete trashes, undo restores, cut and paste moves, a copy links
 *   commands.ts  `/page` and ⌘⌥9 (the caret's line as a page), open on click, Enter or ⌘Enter
 *   markdown.ts  `[Title](page:<id>)` alone on a line
 *
 * The block's look (icon and title, live) is the page UI's (ui/page-view.ts).
 */
import type { Extension } from '../../core/extension';
import { clickToOpen } from '../../core/open';
import { servicesOf } from '../../core/runtime';
import { insertPage, lineToPage, openPage, openSelectedPage } from './commands';
import { pageMarkdown } from './markdown';
import { pageSpec } from './schema';
import { pageSync, pasteWatch } from './sync';

export { PAGE_MENTION } from './schema';
export { pageBlocks, pageIds, pageOf, type PageBlock } from './blocks';
export { insertPage, lineToPage, openPage, openSelectedPage } from './commands';
export { followTree, pageSyncKey } from './sync';

declare module '../../core/options' {
	interface EditorOptions {
		/** The page this editor edits: its id in the app's tree (`services.pages`). Page blocks need it. */
		page?: string;
	}
}

/**
 * Every click on a page block opens its page: ⌘-click (Ctrl-click) or a middle-click in a new tab,
 * ⌥-click in a peek (core/open.ts `OpenRequest`). Shift+click selects it, as any block.
 */
const pageClick = () =>
	clickToOpen(
		'.pm-page[data-page]',
		(el, how, view) => openPage(view.state, el.dataset.page ?? '', how),
		(el, view) => !!el.dataset.page && !!servicesOf(view.state).pages?.open,
	);

export const page: Extension = {
	name: 'page',
	requires: ['paragraph'],
	markdown: pageMarkdown,
	nodes: { page: pageSpec },
	commands: () => ({
		'page.insert': { run: insertPage(), label: 'Page' },
		'page.open': { run: openSelectedPage, label: 'Open page', keys: ['Enter', 'Mod-Enter'] },
		'page.fromLine': { run: lineToPage, label: 'Turn into page', keys: ['Mod-Alt-9'] },
	}),
	keys: () => ({
		// 110: before media's Enter and ⌘Enter (100), which put a paragraph after any selected atom.
		Enter: { run: 'page.open', priority: 110 },
		'Mod-Enter': { run: 'page.open', priority: 110 },
		// Notion's ⌘⌥9; nothing else binds it.
		'Mod-Alt-9': { run: 'page.fromLine' },
	}),
	plugins: () => [
		// 1000: notes a paste or drop (a DOM event handler, so before any paste handler is asked).
		{ plugin: pasteWatch(), priority: 1000 },
		// 990: with the mention and link clicks.
		{ plugin: pageClick(), priority: 990 },
		// -800: after the clipboard and paste, before the normalizer (-900) and block ids (-950), which settle what it makes.
		{ plugin: pageSync(), priority: -800 },
	],
	// Only in an editor that knows its page: a page has to be made inside one.
	slashItems: ({ options }) =>
		options.page
			? [
					{
						id: 'page',
						group: 'Basic',
						icon: 'lucide:file-text',
						label: 'Page',
						hint: '',
						keys: ['Mod-Alt-9'],
						words: 'page subpage sub-page child new',
						run: (state, dispatch) => !!servicesOf(state).pages && insertPage()(state, dispatch),
					},
				]
			: [],
};
