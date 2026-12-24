/**
 * HTML comments as blocks: a comment alone on its lines (`<!--more-->`, `<!-- a note -->`) is kept
 * exactly as written and shown as a quiet marker, never as text. WordPress's `<!--more-->` (where
 * a post's excerpt ends) shows as a "Read more" line and `<!--nextpage-->` as "Page break"; any
 * other comment shows as "Comment" with its text. Selected, moved and deleted like a divider.
 *
 * Not in the page preset: an editor has them when its extensions include `htmlComment`
 * (PageEditor's `htmlComments`). Without it a comment's line is text, as all raw HTML in Markdown
 * is to this editor (it has no raw HTML block). The `/` menu's Read more places a `<!--more-->`.
 * No DOM or Svelte.
 */
import type { Node, NodeSpec } from 'prosemirror-model';
import type { Extension } from '../../core/extension';
import { HTML_COMMENT, htmlCommentMarkdown } from '../../markdown/nodes/html-comment';
import { insertBlock } from '../paragraph';

export { commentLines, HTML_COMMENT, htmlCommentMarkdown } from '../../markdown/nodes/html-comment';

/** What is between a comment's `<!--` and `-->`, trimmed. */
export const commentText = (source: string): string => source.trim().replace(/^<!--/, '').replace(/-->$/, '').trim();

/** What the marker says: WordPress's two, or "Comment" and the comment's own text. */
export function commentMarker(source: string): { kind: 'more' | 'nextpage' | 'comment'; label: string; text: string } {
	const text = commentText(source);
	if (/^more\b/i.test(text)) return { kind: 'more', label: 'Read more', text: '' };
	if (/^nextpage$/i.test(text)) return { kind: 'nextpage', label: 'Page break', text: '' };
	return { kind: 'comment', label: 'Comment', text: text.replace(/\s+/g, ' ') };
}

const spec: NodeSpec = {
	group: 'block',
	atom: true,
	selectable: true,
	draggable: true,
	// Holds no text: the + line (insert-line) draws on its edges.
	holdsNoText: true,
	attrs: { source: { default: '<!---->' } },
	leafText: (node) => String(node.attrs.source),
	parseDOM: [{ tag: 'div[data-html-comment]', getAttrs: (dom) => ({ source: (dom as HTMLElement).getAttribute('data-html-comment') }) }],
	toDOM: (node: Node) => {
		const shown = commentMarker(String(node.attrs.source));
		return ['div', { class: 'pm-html-comment', 'data-html-comment': String(node.attrs.source), 'data-kind': shown.kind, contenteditable: 'false' }, ['span', { class: 'pm-html-comment-label' }, shown.label], ...(shown.text ? [['span', { class: 'pm-html-comment-text' }, shown.text]] : [])];
	},
};

export const htmlComment: Extension = {
	name: 'html-comment',
	markdown: htmlCommentMarkdown,
	nodes: { [HTML_COMMENT]: spec },
	// Where a post's excerpt ends (WordPress's `<!--more-->`): the one marker a writer places by hand.
	slashItems: () => [
		{ id: 'read-more', group: 'Basic', icon: 'lucide:scissors-line-dashed', label: 'Read more', hint: '', words: 'more excerpt break teaser summary cut', run: insertBlock((s) => s.nodes[HTML_COMMENT].create({ source: '<!--more-->' })) },
	],
};
