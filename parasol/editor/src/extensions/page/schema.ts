/**
 * The page block: a page inside this one, placed in its text (Notion's sub-page). It holds no
 * text and no structure: `page` names a node of the app's tree (`services.pages`), which owns the
 * page's title, icon, parent and order. `title` is only a copy of the title when last seen, for
 * Markdown, a plain-text copy and an editor with no pages service; the block draws the live one
 * (ui/page-view.ts).
 *
 * Copied out it is `<div data-page="<id>">Title</div>`, read back the same way.
 */
import type { NodeSpec } from 'prosemirror-model';

/** A page mention's id (`page:<id>`): what a copy of a page block becomes, a link to the page (as the catalog's `@` makes). */
export const PAGE_MENTION = 'page:';

export const pageSpec: NodeSpec = {
	group: 'block',
	atom: true,
	selectable: true,
	draggable: true,
	// Holds no text: the + line (insert-line) draws on its edges.
	holdsNoText: true,
	attrs: { page: { default: '' }, title: { default: '' } },
	leafText: (node) => String(node.attrs.title || 'Untitled'),
	parseDOM: [
		{
			tag: 'div[data-page]',
			getAttrs: (dom) => {
				const page = (dom as HTMLElement).getAttribute('data-page');
				return page ? { page, title: (dom as HTMLElement).textContent?.trim() ?? '' } : false;
			},
		},
	],
	toDOM: (node) => ['div', { 'data-page': node.attrs.page, class: 'pm-page' }, String(node.attrs.title || 'Untitled')],
};
