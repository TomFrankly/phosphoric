// An imported file: whatever isn't in the page is named in `warnings`, so the app can say so.
import { describe, expect, it } from 'vitest';
import { importDocx, importMarkdown } from './index';
import { schema } from '../presets/page';

const docx = (html: string) => importDocx(new ArrayBuffer(0), { schema, convertToHtml: async () => ({ value: html, messages: [] }) });
const all = (d: { doc: { toJSON(): unknown }; title: string }) => d.title + JSON.stringify(d.doc.toJSON());

describe('a Word file', () => {
	it.each([
		['a picture in its title', '<h1>Trip <img src="data:image/png;base64,iVBORw0KGgo=" alt="map"></h1><p>Body</p>', 'iVBORw0KGgo'],
		['a link in its title', '<h1><a href="https://e.com/plan">Plan</a></h1><p>Body</p>', 'https://e.com/plan'],
		['a picture with an address', '<h1>Trip</h1><p>Body <img src="https://e.com/a.png"></p>', 'https://e.com/a.png'],
		['a picture in it', '<h1>Trip</h1><p>Body <img src="data:image/png;base64,iVBORw0KGgo="> more</p>', 'iVBORw0KGgo'],
		['a picture in a table', '<h1>Trip</h1><table><tr><td>One <img src="data:image/jpeg;base64,iVBORw0KGgo="></td></tr></table>', 'iVBORw0KGgo'],
		['a picture a page can’t show', '<h1>Trip</h1><p>Body <img src="data:image/x-emf;base64,AAAA" alt="chart"></p>', 'x-emf'],
		['a drawing', '<h1>Trip</h1><p>Body</p><svg><text>Label in it</text></svg>', 'Label in it'],
		['a list', '<h1>Trip</h1><ol><li>one<ul><li>two</li></ul></li></ol>', 'two'],
		['a table with a list in a cell', '<h1>Trip</h1><table><tr><td><ul><li>one</li><li>two</li></ul></td></tr></table>', 'two'],
		['a table in a cell', '<h1>Trip</h1><table><tr><td>one<table><tr><td>two</td></tr></table>three</td></tr></table>', 'three'],
		['a footnote', '<h1>Trip</h1><p>Body<sup><a href="#footnote-1" id="footnote-ref-1">[1]</a></sup></p><ol><li id="footnote-1"><p>The note</p></li></ol>', 'The note'],
	])('with %s keeps it, or warns', async (_, html, words) => {
		const got = await docx(html);
		expect(all(got).includes(words) || got.warnings.length > 0).toBe(true);
	});
});

describe('a Markdown file', () => {
	it.each([
		['a picture in its first heading', '# Trip ![map](a.png)\n\nBody', 'a.png'],
		['front matter', '---\ntitle: Trip\nteam: north\n---\n\nBody', 'north'],
		['nested front matter', '---\ntitle: Trip\nteam:\n  lead: Ana\n---\n\nBody', 'Ana'],
	])('with %s keeps it', (_, text, words) => expect(JSON.stringify(importMarkdown(text))).toContain(words));
	it('split at its headings keeps a picture in one', () => {
		expect(JSON.stringify(importMarkdown('# Trip ![map](a.png)\n\nBody', { split: 1 }))).toContain('a.png');
	});
});
