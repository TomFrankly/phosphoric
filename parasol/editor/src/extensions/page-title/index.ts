/**
 * The page's title above the editor (and Backspace to the title): Up on the first
 * line of the first block goes to the title's last line at the same x, and Backspace in an empty
 * first paragraph goes to the title's end (taking the paragraph away when more blocks follow). The
 * title is the host's, not part of the document (PageShell's field, ui/title-flow.ts); it comes in
 * as the `title` option, and without one these keys do nothing.
 */
import type { Extension } from '../../core/extension';
import { backspaceToTitle, upToTitle, type PageTitle } from './commands';

export { backspaceToTitle, upToTitle, type PageTitle } from './commands';
export { enterFromTitle, firstLineAt, startOfPage } from './body';

declare module '../../core/options' {
	interface EditorOptions {
		/** The page's title above the editor: where Up from the first line and Backspace in an empty first block go (extensions/page-title). */
		title?: PageTitle;
	}
}

export const pageTitle: Extension = {
	name: 'page-title',
	keys: ({ options }) => ({
		// 0, the default band: only at the very start of the page, and after every block's own
		// Backspace (an empty heading, list row or quote line turns to a paragraph first).
		ArrowUp: { run: upToTitle(options.title) },
		Backspace: { run: backspaceToTitle(options.title) },
	}),
};
