// HTML comments as blocks: kept byte for byte, shown as a quiet marker, only where asked for.
import { describe, expect, it } from 'vitest';
import { NodeSelection, TextSelection } from 'prosemirror-state';
import { slashItemsOf } from '../../core/runtime';
import { fromMarkdown, writeMarkdown } from '../../markdown';
import { pageEditorExtensions } from '../../presets/page-editor';
import { pageExtensionsWith, pageSchemaWith, schema as pageSchema } from '../../presets/page';
import { doc, editorWith, p, press } from '../../testing';
import { commentLines, commentMarker, HTML_COMMENT } from '.';

const schema = pageSchemaWith({ htmlComments: true });
const round = (md: string) => writeMarkdown(fromMarkdown(md, schema));

describe('an HTML comment in Markdown', () => {
	it.each(['<!--more-->', '<!-- more -->', '<!--more Keep reading-->', '<!--nextpage-->', '<!-- Yay, no errors, warnings, or alerts! -->', '<!-- <img class="alignnone" src="https://example.com/a_b.jpg" alt="x *y*" width="1400" /> -->', '<!-- two\n\nparagraphs, and a # heading\n-->'])('keeps %s as one block, as written', (comment) => {
		const md = `Intro.\n\n${comment}\n\nRest.\n`;
		const page = fromMarkdown(md, schema);
		expect(page.childCount).toBe(3);
		expect(page.child(1).type.name).toBe(HTML_COMMENT);
		expect(page.child(1).attrs.source).toBe(comment);
		expect(writeMarkdown(page)).toBe(md);
	});

	it('leaves a comment with text after it, or one never closed, as text', () => {
		expect(commentLines(['<!-- a --> and text'], 0)).toBe(0);
		expect(commentLines(['<!-- never', 'closed'], 0)).toBe(0);
		expect(commentLines(['text <!-- a -->'], 0)).toBe(0);
		expect(fromMarkdown('<!-- a --> and text\n', schema).child(0).type.name).toBe('paragraph');
	});

	it('is text in the page preset, and a directive-only schema', () => {
		expect(fromMarkdown('<!--more-->\n', pageSchema).child(0).type.name).toBe('paragraph');
		expect(fromMarkdown('<!--more-->\n', pageSchemaWith({ directives: true })).child(0).type.name).toBe('paragraph');
	});

	it('sits with directives in one schema', () => {
		const both = pageSchemaWith({ directives: true, htmlComments: true });
		const md = 'Intro.\n\n<!--more-->\n\n::youtube[abc]\n';
		expect(writeMarkdown(fromMarkdown(md, both))).toBe(md);
		expect(round('<!--more-->\n')).toBe('<!--more-->\n');
	});
});

describe('an HTML comment in the editor', () => {
	it('says Read more for the more marker, Page break for nextpage, and Comment with its text otherwise', () => {
		expect(commentMarker('<!--more-->')).toEqual({ kind: 'more', label: 'Read more', text: '' });
		expect(commentMarker('<!--nextpage-->').label).toBe('Page break');
		expect(commentMarker('<!--  Calendly inline\nwidget begin -->')).toEqual({ kind: 'comment', label: 'Comment', text: 'Calendly inline widget begin' });
	});

	it('is a marker that is selected and deleted whole, never typed into', () => {
		const view = editorWith(doc(p('x')), { extensions: pageExtensionsWith({ htmlComments: true }, pageEditorExtensions) });
		view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, fromMarkdown('One.\n\n<!--more-->\n\nTwo.\n', view.state.schema).content));
		const dom = view.dom.querySelector<HTMLElement>('.pm-html-comment')!;
		expect([dom.textContent, dom.dataset.kind, dom.getAttribute('contenteditable')]).toEqual(['Read more', 'more', 'false']);
		const node = view.state.doc.child(1);
		expect([node.isAtom, NodeSelection.isSelectable(node)]).toEqual([true, true]);
		view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, view.state.doc.child(0).nodeSize)));
		press(view, 'Backspace');
		expect(writeMarkdown(view.state.doc)).toBe('One.\n\nTwo.\n');
	});

	it('is placed from the / menu as Read more, a <!--more--> line of its own', () => {
		const view = editorWith(doc(p('One.')), { extensions: pageExtensionsWith({ htmlComments: true }, pageEditorExtensions) });
		const item = slashItemsOf(view.state).find((i) => i.id === 'read-more');
		expect(item?.label).toBe('Read more');
		if (typeof item?.run !== 'function') throw new Error('Read more should be a command');
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 5)));
		item.run(view.state, view.dispatch, view);
		expect(writeMarkdown(view.state.doc)).toContain('One.\n\n<!--more-->');
	});

	it('is not in the / menu without htmlComments', () => {
		const view = editorWith(doc(p('One.')), { extensions: pageEditorExtensions });
		expect(slashItemsOf(view.state).some((i) => i.id === 'read-more')).toBe(false);
	});
});
