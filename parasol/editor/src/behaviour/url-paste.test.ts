// The Paste as menu after a pasted web address (extensions/paste/url-menu.ts): the
// paste lands as before, and the menu offers the other form (URL, Embed, Video, Image) when there
// is one. Picking goes through the menu's own keys or `pickUrlForm`, as a row's click does.
import { describe, expect, it } from 'vitest';
import { markNextPastePlain, pickUrlForm, urlPasteOf } from '../index';
import { NodeSelection } from 'prosemirror-state';
import { bullet, doc, dump, editorWith, embed, expectDoc, img, link, p, paste, press, type, video } from '../testing';

const YT = 'https://youtu.be/abcdefgh';

describe('the Paste as menu', () => {
	it('opens after a video page pasted into text, with URL now and Embed offered', () => {
		const view = editorWith(doc(p('see <>')));
		paste(view, { text: YT });
		expectDoc(view, doc(p('see ', link(YT, YT), '<>')));
		expect(urlPasteOf(view.state)).toMatchObject({ href: YT, form: 'url', forms: ['url', 'embed'], index: 0 });
	});

	it('opens after a video page pasted on an empty line, with Embed now and URL offered', () => {
		const view = editorWith(doc(p('<>')));
		paste(view, { text: YT });
		expectDoc(view, doc(embed(YT), p('<>')));
		expect(urlPasteOf(view.state)).toMatchObject({ form: 'embed', forms: ['url', 'embed'], index: 1 });
	});

	it('a pasted video page has no caption: a player’s own name is kept as the video’s title', () => {
		const view = editorWith(doc(p('<>')));
		paste(view, { text: YT });
		expect(view.state.doc.firstChild!.attrs).toMatchObject({ title: null, alt: 'video' });
		const html = (title: string) => `<iframe src="https://www.youtube.com/embed/abcdefgh" title="${title}"></iframe>`;
		const pasted = (title: string) => {
			const v = editorWith(doc(p('<>')));
			paste(v, { html: html(title) });
			let found: Record<string, unknown> | null = null;
			v.state.doc.descendants((n) => void (n.type.name === 'embed' && (found = n.attrs)));
			return found;
		};
		expect(pasted('Big Buck Bunny')).toMatchObject({ title: null, alt: 'Big Buck Bunny' });
		expect(pasted('YouTube video player')).toMatchObject({ title: null, alt: 'video' });
	});

	it('doesn’t open for a page that can only be a link', () => {
		const view = editorWith(doc(p('<>')));
		paste(view, { text: 'https://example.com/page' });
		expect(urlPasteOf(view.state)).toBeNull();
	});

	it('doesn’t open for an address pasted over selected text (it links the text)', () => {
		const view = editorWith(doc(p('<a>word<b>')));
		paste(view, { text: YT });
		expect(urlPasteOf(view.state)).toBeNull();
	});

	it('doesn’t open for a plain paste', () => {
		const view = editorWith(doc(p('a <>')));
		markNextPastePlain(view);
		paste(view, { text: YT });
		expectDoc(view, doc(p(`a ${YT}<>`)));
		expect(urlPasteOf(view.state)).toBeNull();
	});

	it('Embed: a link mid-line becomes a player after the line', () => {
		const view = editorWith(doc(p('see <>'), p('next')));
		paste(view, { text: YT });
		expect(pickUrlForm(view, 'embed')).toBe(true);
		expectDoc(view, doc(p('see '), embed(YT), p('<>next')));
		expect(urlPasteOf(view.state)).toBeNull();
	});

	it('URL: a picture on an empty line between others goes back to a link there', () => {
		const view = editorWith(doc(p('x'), p('<>'), p('y')));
		paste(view, { text: 'https://x.com/a.png' });
		expectDoc(view, doc(p('x'), img('https://x.com/a.png'), p('<>y')));
		pickUrlForm(view, 'url');
		expectDoc(view, doc(p('x'), p(link('https://x.com/a.png', 'https://x.com/a.png'), '<>'), p('y')));
	});

	it('URL: a player goes back to a link on a line of its own', () => {
		const view = editorWith(doc(p('<>'), p('after')));
		paste(view, { text: YT });
		expectDoc(view, doc(embed(YT), p('<>after')));
		pickUrlForm(view, 'url');
		expectDoc(view, doc(p(link(YT, YT), '<>'), p('after')));
	});

	it('Video and Image: a clip’s and a picture’s address', () => {
		const clip = editorWith(doc(p('a <>')));
		paste(clip, { text: 'https://x.com/c.mp4' });
		pickUrlForm(clip, 'video');
		expectDoc(clip, doc(p('a '), video('https://x.com/c.mp4'), p('<>')));
		const pic = editorWith(doc(bullet('a <>')));
		paste(pic, { text: 'https://x.com/a.png' });
		pickUrlForm(pic, 'image');
		expectDoc(pic, doc(bullet('a '), img('https://x.com/a.png'), p('<>')));
	});

	it('arrows move the highlight, Enter picks it', () => {
		const view = editorWith(doc(p('see <>')));
		paste(view, { text: YT });
		press(view, 'ArrowDown');
		expect(urlPasteOf(view.state)?.index).toBe(1);
		press(view, 'Enter');
		expectDoc(view, doc(p('see '), embed(YT), p('<>')));
	});

	it('Enter on the form it already is closes the menu and keeps it (no new line)', () => {
		const view = editorWith(doc(p('see <>')));
		paste(view, { text: YT });
		press(view, 'Enter');
		expectDoc(view, doc(p('see ', link(YT, YT), '<>')));
		expect(urlPasteOf(view.state)).toBeNull();
	});

	it('Escape closes it and keeps the paste', () => {
		const view = editorWith(doc(p('see <>')));
		paste(view, { text: YT });
		expect(press(view, 'Escape')).toBe(true);
		expect(urlPasteOf(view.state)).toBeNull();
		expectDoc(view, doc(p('see ', link(YT, YT), '<>')));
	});

	it('typing closes it, and the text goes on', () => {
		const view = editorWith(doc(p('see <>')));
		paste(view, { text: YT });
		type(view, ' ok');
		expect(urlPasteOf(view.state)).toBeNull();
		expectDoc(view, doc(p('see ', link(YT, YT), ' ok<>')));
	});

	it('picking is one undo step: undo goes back to the pasted link', () => {
		const view = editorWith(doc(p('see <>')));
		paste(view, { text: YT });
		pickUrlForm(view, 'embed');
		press(view, 'Mod-z');
		expectDoc(view, doc(p('see ', link(YT, YT), '<>')));
	});
});

describe('pasted pictures land under a selected block', () => {
	it('a selected picture stays; the new one goes after it and is selected', () => {
		const view = editorWith(doc(p('a'), img('https://x.com/1.png'), p('b')));
		view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 3)));
		paste(view, { html: '<img src="https://x.com/2.png">' });
		expect(dump(view)).toBe('p "a"\nimg https://x.com/1.png\n<node>\nimg https://x.com/2.png\np "b"');
	});
});
