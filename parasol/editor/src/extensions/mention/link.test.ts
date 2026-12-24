// `@` picks as ordinary links: a source with `links` puts `[Title](href)` instead of a chip.
import { describe, expect, it } from 'vitest';
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { doc, editorWith, p } from '../../testing';
import { runMention, type SlashState } from '../menus';
import { toMarkdown } from '../../markdown';
import { undo } from '../history';
import type { MentionSource } from './core';

const POSTS: MentionSource = {
	search: () => [{ id: 'post:1', label: 'How to Study', group: 'Posts', href: '/how-to-study/' }],
	get: (id) => (id === 'post:1' ? { label: 'How to Study' } : null),
	dates: false,
};

/** Types `@how` at the caret and picks the hit, as the `@` menu does. */
function pick(view: EditorView, hit = POSTS.search('')[0]) {
	view.dispatch(view.state.tr.insertText('@how'));
	const to = view.state.selection.from;
	const slash: SlashState = { kind: 'mention', query: 'how', from: to - 4, to, box: { left: 0, right: 0, top: 0, bottom: 0 } };
	runMention(view, slash, hit);
}

describe('@ as links', () => {
	it('by default, a pick is a mention chip, as before', () => {
		const view = editorWith(doc(p('See <>')), { editor: { services: { mentions: POSTS } } });
		pick(view);
		expect(view.state.doc.firstChild!.child(1).type.name).toBe('mention');
	});

	it('with `links`, the title linked to its address, then a space; plain Markdown', () => {
		const view = editorWith(doc(p('See <>')), { editor: { services: { mentions: { ...POSTS, links: true } } } });
		pick(view);
		const para = view.state.doc.firstChild!;
		expect(para.textContent).toBe('See How to Study ');
		expect(para.child(1).marks.map((m) => [m.type.name, m.attrs.href])).toEqual([['link', '/how-to-study/']]);
		expect(para.child(2).marks).toEqual([]);
		expect(view.state.selection.from).toBe(para.content.size + 1);
		expect(toMarkdown(view.state.doc).trim()).toBe('See [How to Study](/how-to-study/)');
	});

	it('punctuation typed next takes the space’s place; undo takes back the whole pick', () => {
		const view = editorWith(doc(p('See <>')), { editor: { services: { mentions: { ...POSTS, links: true } } } });
		pick(view);
		const at = view.state.selection.from;
		const handled = view.someProp('handleTextInput', (f) => f(view, at, at, '.', () => view.state.tr));
		expect(handled).toBe(true);
		expect(view.state.doc.firstChild!.textContent).toBe('See How to Study.');
		undo(view.state, view.dispatch, view);
		undo(view.state, view.dispatch, view);
		expect(view.state.doc.firstChild!.textContent).toBe('See ');
	});

	it('keeps the marks around it, and a hit with no address (or an unsafe one) is still a chip', () => {
		const view = editorWith(doc(p('See <>')), { editor: { services: { mentions: { ...POSTS, links: true } } } });
		pick(view, { id: 'post:2', label: 'Draft', group: 'Posts' });
		expect(view.state.doc.firstChild!.child(1).type.name).toBe('mention');
		view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
		pick(view, { id: 'post:3', label: 'Bad', group: 'Posts', href: 'javascript:alert(1)' });
		expect(view.state.doc.firstChild!.childCount).toBeGreaterThan(2);
		expect(toMarkdown(view.state.doc)).not.toContain('javascript:');
	});
});
