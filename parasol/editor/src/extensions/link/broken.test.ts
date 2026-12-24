// Links the app marks broken: drawn, never stored; follow the text; tooltips through the page UI's hook.
import { describe, expect, it, vi } from 'vitest';
import { doc, editorWith, link, p, strong } from '../../testing';
import { toMarkdown } from '../../markdown';
import { docJSON } from '../../model/read';
import { undoDepth } from 'prosemirror-history';
import { BROKEN_LINK, brokenReason, setBrokenLinks } from './broken';

const PAGE = () => doc(p('See ', link('/gone/', 'the old ', strong('post')), ' and ', link('/here/', 'this one'), '<>'));
const icons = (el: HTMLElement) => [...el.querySelectorAll('.pm-link-broken-icon')] as HTMLElement[];

describe('broken links', () => {
	it('draw nothing until the app marks some', () => {
		const view = editorWith(PAGE());
		expect(view.dom.querySelector('.pm-link-broken')).toBeNull();
		expect(icons(view.dom)).toEqual([]);
	});

	it('mark each link to a broken address once, with its reason, and change nothing stored', () => {
		const tip = vi.fn();
		const view = editorWith(PAGE(), { editor: { brokenLinkTip: tip } });
		const before = { json: JSON.stringify(docJSON(view.state.doc)), md: toMarkdown(view.state.doc), depth: undoDepth(view.state) };
		setBrokenLinks(view, { '/gone/': 'The post was deleted' });
		// One run across the bold part, one icon after it.
		expect(icons(view.dom)).toHaveLength(1);
		expect(icons(view.dom)[0].getAttribute('aria-label')).toBe('Broken link: The post was deleted');
		expect(tip).toHaveBeenCalledWith(icons(view.dom)[0], 'The post was deleted');
		const marked = [...view.dom.querySelectorAll('.pm-link-broken')].map((e) => e.textContent).join('');
		expect(marked).toBe('the old post');
		expect(view.dom.querySelector('a[href="/here/"] .pm-link-broken')).toBeNull();
		expect(brokenReason(view.state, '/gone/')).toBe('The post was deleted');
		expect(brokenReason(view.state, '/here/')).toBeNull();
		expect({ json: JSON.stringify(docJSON(view.state.doc)), md: toMarkdown(view.state.doc), depth: undoDepth(view.state) }).toEqual(before);
	});

	it('follow typing, and go when the app clears them', () => {
		const view = editorWith(PAGE());
		setBrokenLinks(view, new Map([['/here/', '']]));
		expect(icons(view.dom)[0].getAttribute('aria-label')).toBe(BROKEN_LINK);
		view.dispatch(view.state.tr.insertText('Hello. ', 1));
		expect(icons(view.dom)).toHaveLength(1);
		expect(view.dom.querySelector('.pm-link-broken')?.textContent).toBe('this one');
		// A new link to the broken address, typed later, is marked too.
		const end = view.state.doc.content.size - 1;
		view.dispatch(view.state.tr.insertText(' again', end).addMark(end + 1, end + 6, view.state.schema.marks.link.create({ href: '/here/' })));
		expect(icons(view.dom)).toHaveLength(2);
		setBrokenLinks(view, null);
		expect(icons(view.dom)).toEqual([]);
	});

	it('the tooltip is cleaned up with its icon', () => {
		const off = vi.fn();
		const view = editorWith(PAGE(), { editor: { brokenLinkTip: () => off } });
		setBrokenLinks(view, { '/gone/': 'Gone' });
		setBrokenLinks(view, {});
		expect(off).toHaveBeenCalledTimes(1);
	});
});
