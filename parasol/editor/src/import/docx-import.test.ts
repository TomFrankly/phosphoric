// DOCX import: mammoth's HTML, cleaned (imported HTML is never trusted), read by
// the schema; the title from a first Heading 1; split at headings.
import { describe, expect, it, vi } from 'vitest';
import { schema } from '../presets/page';
import { writeMarkdown } from '../markdown';
import { cleanImportedHtml, htmlToDoc, importDocx, splitDoc, type ConvertToHtml } from '.';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

describe('cleanImportedHtml', () => {
	it('takes out everything that could load, run or act', () => {
		const body = cleanImportedHtml(
			[
				'<p onclick="steal()" style="color:red" class="x" id="y">Hi<script>steal()</script></p>',
				'<iframe src="https://evil.example"></iframe><object data="x"></object><form><input></form>',
				'<svg><a href="javascript:alert(1)"><text>svg</text></a></svg>',
				'<style>p{}</style><img src="x" onerror="steal()">',
			].join(''),
		);
		expect(body.innerHTML).toBe('<p>Hi</p>');
	});

	it('keeps safe links and drops unsafe ones, keeping their text', () => {
		const body = cleanImportedHtml('<a href="https://a.com/x">web</a> <a href="#_Toc1">here</a> <a href="notes.md">rel</a> <a href=" JavaScript:alert(1)">js</a> <a href="data:text/html,x">data</a> <a href="vbscript:x">vb</a>');
		expect([...body.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['https://a.com/x', '#_Toc1', 'notes.md', null, null, null]);
		expect(body.textContent).toBe('web here rel js data vb');
	});

	it('keeps web and data: pictures only', () => {
		const body = cleanImportedHtml(`<img src="${PNG}" alt="a"><img src="https://x.com/p.jpg"><img src="data:image/svg+xml;base64,PHN2Zz4="><img src="data:text/html;base64,PGI+"><img src="file:///etc/x"><img>`);
		expect([...body.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual([PNG, 'https://x.com/p.jpg']);
		expect(body.querySelector('img')?.getAttribute('alt')).toBe('a');
	});

	it('runs nothing while it reads', () => {
		const ran = vi.fn();
		(globalThis as { __ran?: () => void }).__ran = ran;
		cleanImportedHtml('<img src="x" onerror="__ran()"><script>__ran()</script>');
		expect(ran).not.toHaveBeenCalled();
	});
});

describe('htmlToDoc', () => {
	it('reads Word’s HTML as the page’s blocks and marks', () => {
		const doc = htmlToDoc('<h1>Title</h1><p>Some <strong>bold</strong> and <em>it</em> with <a href="https://a.com">a link</a>.</p><ul><li>one</li><li>two<ul><li>deep</li></ul></li></ul><ol><li>first</li></ol><p><a href="javascript:x">bad</a></p>', schema);
		expect(writeMarkdown(doc)).toBe('# Title\n\nSome **bold** and *it* with [a link](https://a.com).\n\n- one\n- two\n  - deep\n\n1. first\n\nbad\n');
	});

	it('is an empty page for empty HTML', () => {
		const doc = htmlToDoc('<script>x</script>', schema);
		expect(doc.childCount).toBe(1);
		expect(doc.firstChild?.type.name).toBe('paragraph');
	});
});

describe('importDocx', () => {
	const convert = (html: string, messages: { type: string; message: string }[] = []): ConvertToHtml => vi.fn(async () => ({ value: html, messages }));

	it('hands mammoth the bytes, and takes a first Heading 1 as the title', async () => {
		const convertToHtml = convert('<h1>My Essay</h1><p>Body <img src="data:image/png;base64,AAAA"></p><p onclick="x">More</p>', [
			{ type: 'warning', message: 'Unrecognised paragraph style: Fancy' },
			{ type: 'info', message: 'ok' },
		]);
		const bytes = new ArrayBuffer(4);
		const out = await importDocx(bytes, { schema, convertToHtml, mammoth: { styleMap: ['x'] } });
		expect(convertToHtml).toHaveBeenCalledWith({ arrayBuffer: bytes }, { styleMap: ['x'] });
		expect(out.title).toBe('My Essay');
		expect(out.warnings).toEqual(['Unrecognised paragraph style: Fancy']);
		expect(out.doc.firstChild?.type.name).toBe('paragraph');
		expect(out.doc.textContent).toBe('BodyMore');
	});

	it('keeps the heading when asked, or when there is none to take', async () => {
		expect((await importDocx(new ArrayBuffer(0), { schema, convertToHtml: convert('<h1>T</h1><p>x</p>'), titleFromHeading: false })).title).toBeNull();
		const plain = await importDocx(new ArrayBuffer(0), { schema, convertToHtml: convert('<p>x</p><h1>Later</h1>') });
		expect(plain.title).toBeNull();
		expect(plain.doc.childCount).toBe(2);
		const only = await importDocx(new ArrayBuffer(0), { schema, convertToHtml: convert('<h1>Only</h1>') });
		expect(only.title).toBe('Only');
		expect(only.doc.childCount).toBe(1);
	});

	it('passes mammoth’s failure on', async () => {
		const convertToHtml: ConvertToHtml = async () => {
			throw new Error('not a docx');
		};
		await expect(importDocx(new ArrayBuffer(0), { schema, convertToHtml })).rejects.toThrow('not a docx');
	});
});

describe('splitDoc', () => {
	it('splits at headings of the level and above', () => {
		const doc = htmlToDoc('<p>Pre</p><h1>A</h1><p>a</p><h2>A.1</h2><p>a1</p><h1>B</h1>', schema);
		expect(splitDoc(doc, 1).map((p) => [p.title, p.doc.textContent])).toEqual([
			[null, 'Pre'],
			['A', 'aA.1a1'],
			['B', ''],
		]);
		expect(splitDoc(doc, 2).map((p) => p.title)).toEqual([null, 'A', 'A.1', 'B']);
	});
});
