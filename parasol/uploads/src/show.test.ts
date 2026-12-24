// jsdom (the default): sanitizeSvg cleans SVGs in its window.
import { describe, expect, it } from 'vitest';
import { INERT_TYPES } from './headers';
import { bytesOf, textOf } from './read';
import { opensInTab, showFile, textPreview } from './show';

const bytes = (...xs: (number | string)[]) => new Uint8Array(xs.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])));
const PNG = bytes(0x89, 'PNG\r\n', 0x1a, '\n', 0, 0, 0, 0x0d, 'IHDR');
const PAGE = '<!doctype html><title>Invoice</title><h1>Pay now</h1><script>parent.ran = 1</script>';
const XHTML = '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body><script>parent.ran = 1</script></body></html>';
const XML = '<?xml version="1.0"?><?xml-stylesheet href="data:text/xsl,x"?><doc><x:script xmlns:x="http://www.w3.org/1999/xhtml">parent.ran = 1</x:script></doc>';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30" onload="parent.ran=1"><script>parent.ran=1</script><rect width="40" height="30" fill="#c33"/><foreignObject><iframe src="https://example.com"></iframe></foreignObject></svg>';
const blob = (parts: BlobPart[], type = '') => new Blob(parts, { type });

/** Everything `showFile` hands back is typed one of INERT_TYPES; checked for every case below. */
async function show(parts: BlobPart[], name: string, type = '') {
	const out = await showFile(blob(parts, type), name);
	expect(INERT_TYPES).toContain(out.blob.type as (typeof INERT_TYPES)[number]);
	return out;
}

describe('showFile', () => {
	it('shows a page, an XHTML or an XML file as text, whatever its name and type claim', async () => {
		for (const [text, name, type] of [
			[PAGE, 'Invoice.html', 'text/html'],
			[PAGE, 'Photo.png', 'image/png'],
			[PAGE, 'Report.pdf', 'application/pdf'],
			[PAGE, 'clip.mp4', 'video/mp4'],
			[XHTML, 'page.xhtml', 'application/xhtml+xml'],
			[XHTML, 'Photo.jpg', 'image/jpeg'],
			[XML, 'feed.xml', 'text/xml'],
			[PAGE, 'no-extension', ''],
		]) {
			const out = await show([text], name, type);
			expect(out, name).toMatchObject({ as: 'text' });
			expect(out.blob.type, name).toBe('text/plain;charset=utf-8');
			expect(await textOf(out.blob)).toBe(text);
		}
	});

	it('cleans an SVG with a script, an onload and a foreignObject before it shows', async () => {
		const out = await show([SVG], 'Drawing.svg', 'image/svg+xml');
		expect(out.as).toBe('svg');
		expect(out.blob.type).toBe('image/svg+xml');
		const text = await textOf(out.blob);
		expect(text).toContain('<rect');
		expect(text).not.toMatch(/script|onload|foreignObject|iframe|ran/i);
	});

	it('cleans an SVG named as something else, and one past the first bytes read', async () => {
		expect((await show([SVG], 'Photo.png', 'image/png')).as).toBe('svg');
		const long = `<!-- ${'x'.repeat(5000)} -->${SVG}`;
		const out = await show([long], 'Drawing.svg');
		expect(out.as).toBe('svg');
		expect(await textOf(out.blob)).not.toMatch(/script|onload/i);
	});

	it('shows a polyglot (a picture header, then a page) only as the picture', async () => {
		for (const [head, type] of [
			[PNG, 'image/png'],
			[bytes('GIF89a', 1, 0, 1, 0), 'image/gif'],
			[bytes(0xff, 0xd8, 0xff, 0xe0), 'image/jpeg'],
		] as const) {
			const out = await show([head, PAGE], 'page.html', 'text/html');
			expect(out).toMatchObject({ as: 'image' });
			expect(out.blob.type).toBe(type);
		}
		// A PDF header then a page: the browser's PDF viewer, never a page.
		expect((await show(['%PDF-1.7\n', PAGE], 'x.html', 'text/html')).blob.type).toBe('application/pdf');
	});

	it('shows an empty file as a download only', async () => {
		const out = await show([], 'empty.html', 'text/html');
		expect(out.as).toBe('file');
		expect(out.blob.type).toBe('application/octet-stream');
	});

	it('goes by the bytes when the extension is wrong or missing', async () => {
		expect(await show([PNG], 'photo.txt', 'text/plain')).toMatchObject({ as: 'image', blob: { type: 'image/png' } });
		expect(await show([PNG], 'photo')).toMatchObject({ as: 'image', blob: { type: 'image/png' } });
		expect(await show(['%PDF-1.7\n'], 'report')).toMatchObject({ as: 'pdf', blob: { type: 'application/pdf' } });
		expect(await show(['just some notes'], 'notes.png', 'image/png')).toMatchObject({ as: 'text' });
	});

	it('offers anything else only as a download, typed so the browser never opens it', async () => {
		for (const [parts, name] of [
			[[bytes('MZ', 0x90, 0, 3, 0)], 'Setup.exe'],
			[[bytes('PK', 3, 4, 20, 0)], 'Report.docx'],
			[[bytes('8BPS', 0, 1, 0, 0)], 'Art.psd'],
			[[bytes(0x89, 'PN'), '<html>'], 'cut.png'],
			[['<html>\u0000</html>'], 'nul.html'],
		] as const) {
			const out = await show([...parts], name, 'text/html');
			expect(out.as, name).toBe('file');
			expect(out.blob.type, name).toBe('application/octet-stream');
		}
	});

	it('tells recordings apart by their extension, never typing them as a page', async () => {
		const mp4 = bytes(0, 0, 0, 0x18, 'ftypmp42', 0, 0, 0, 0);
		const ogg = bytes('OggS', 0, 2);
		const webm = bytes(0x1a, 0x45, 0xdf, 0xa3, 0x9f);
		expect(await show([mp4], 'voice.m4a')).toMatchObject({ as: 'audio', blob: { type: 'audio/mp4' } });
		expect(await show([mp4], 'clip.mp4')).toMatchObject({ as: 'video', blob: { type: 'video/mp4' } });
		expect(await show([ogg], 'clip.ogv')).toMatchObject({ as: 'video', blob: { type: 'video/ogg' } });
		expect(await show([ogg], 'voice.opus')).toMatchObject({ as: 'audio', blob: { type: 'audio/ogg' } });
		expect(await show([webm], 'voice.weba')).toMatchObject({ as: 'audio', blob: { type: 'audio/webm' } });
		expect(await show([webm], 'clip.mkv')).toMatchObject({ as: 'video', blob: { type: 'video/webm' } });
	});

	it('keeps the bytes of what it shows', async () => {
		const out = await show([PNG], 'a.png');
		expect([...(await bytesOf(out.blob))]).toEqual([...PNG]);
	});
});

describe('opensInTab', () => {
	it('is false only for a file that can only be downloaded', () => {
		expect(opensInTab('file')).toBe(false);
		for (const as of ['image', 'svg', 'pdf', 'audio', 'video', 'text'] as const) expect(opensInTab(as)).toBe(true);
	});
});

describe('textPreview', () => {
	it('shows a short file whole', async () => {
		expect(await textPreview(blob(['a\nb\n']))).toEqual({ text: 'a\nb\n', more: false });
	});

	it('cuts a long file at the end of a line and says there is more', async () => {
		expect(await textPreview(blob(['one\ntwo\nthree']), 10)).toEqual({ text: 'one\ntwo\n', more: true });
	});

	it('cuts one long line where it must, never inside a character', async () => {
		expect(await textPreview(blob(['ab€cd']), 4)).toEqual({ text: 'ab', more: true });
	});
});
