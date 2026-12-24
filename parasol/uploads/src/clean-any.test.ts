// `cleanAny`: what an app that keeps files its own way is handed. Everything comes through but what
// would be a lie or a risk, and a second cleaning changes nothing.
import { describe, expect, it } from 'vitest';
import { textOf } from './read';
import { cleanAny } from './any';

const bytes = (...parts: (string | number[])[]) => Uint8Array.from(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
const PNG = bytes([0x89], 'PNG\r\n\x1a\n');
const JPEG = bytes([0xff, 0xd8, 0xff, 0xd9]);
const HEIC = bytes([0, 0, 0, 24], 'ftypheic', [0, 0, 0, 0], 'mif1heic');
const TIFF = bytes('II*\0', [8, 0, 0, 0]);
const ZIP = bytes('PK\x03\x04', [0, 0]);
const PAGE = '<!doctype html><script>x()</script>';
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><rect width="1" height="1"/></svg>';
const clean = (part: BlobPart, name: string, type = '') => cleanAny(new File([part], name, { type }), name);
const said = (out: unknown) => (out instanceof File ? [out.name, out.type] : (out as { message: string }).message);

describe('comes through as it is', () => {
	it.each([
		['a file with nothing to clean', PNG, 'a.png', 'image/png'],
		['no type and no extension', bytes([1, 0, 2]), 'data', ''],
		['an empty file', '', 'empty.txt', 'text/plain'],
		['an office file, whose type has xml in it', ZIP, 'a.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
		['a recording by its own name', bytes([0, 0, 0, 16], 'ftypisom', [0, 0, 0, 0]), 'voice.m4a', 'audio/x-m4a'],
		['a camera’s own picture, a TIFF inside', TIFF, 'a.dng', 'image/x-adobe-dng'],
		['a document that opens as another kind', bytes('key'), 'server.key', ''],
		['JSON that doesn’t parse', '{"a":', 'a.json', 'application/json'],
	] as const)('%s', async (_, part, name, type) => {
		const file = new File([part as BlobPart], name, { type });
		expect(await cleanAny(file, name)).toEqual(expect.objectContaining({ name, size: file.size }));
		if (type) expect(await cleanAny(file, name)).toBe(file);
	});
	it('however large: only its first bytes are read', async () => {
		const file = new File([ZIP], 'huge.zip', { type: 'application/zip' });
		Object.defineProperty(file, 'size', { value: 9e9 });
		Object.defineProperty(file, 'arrayBuffer', { value: () => Promise.reject(new Error('read whole')) });
		expect(await cleanAny(file, 'huge.zip')).toBe(file);
	});
});

describe('is typed by its bytes', () => {
	it.each([
		['a page', PAGE, 'Invoice.html', 'text/html', ['Invoice.html', 'text/plain']],
		['a script', 'x()', 'a.js', 'text/javascript', ['a.js', 'text/plain']],
		['TypeScript, which browsers call a video', 'let a = 1', 'a.ts', 'video/mp2t', ['a.ts', 'text/plain']],
		['a page in bytes that aren’t text', bytes([0xff, 0xfe, 60, 0]), 'a.html', 'text/html', ['a.html', 'application/octet-stream']],
		['a zipped drawing', bytes([0x1f, 0x8b, 8]), 'a.svgz', 'image/svg+xml', ['a.svgz', 'application/octet-stream']],
		['a photo named as another', HEIC, 'IMG_1.jpg', 'image/jpeg', ['IMG_1.heic', 'image/heic']],
		['a folder in its name', JPEG, '../../a.jpg', 'image/jpeg', ['a.jpg', 'image/jpeg']],
		['a drawing named as a photo', SVG, 'a.png', 'image/png', ['a.svg', 'image/svg+xml']],
	] as const)('%s', async (_, part, name, type, out) => {
		expect(said(await clean(part as BlobPart, name, type))).toEqual(out);
	});
});

describe('is turned away', () => {
	it.each([
		['a page named as a picture', PAGE, 'a.png', 'image/png', '“a.png” isn’t really a PNG file'],
		['a page with a picture’s type and no extension', PAGE, 'photo', 'image/png', '“photo” isn’t really a PNG file'],
		['a page named as a PDF', PAGE, 'a.pdf', 'application/pdf', '“a.pdf” isn’t really a PDF file'],
		['a page named as a drawing', PAGE, 'a.svg', 'image/svg+xml', '“a.svg” isn’t really an SVG file'],
		['a drawing in letters the check can’t read', bytes([0xff, 0xfe, 60, 0, 115, 0]), 'a.svg', 'image/svg+xml', '“a.svg” isn’t really an SVG file'],
	] as const)('%s', async (_, part, name, type, message) => {
		expect(said(await clean(part as BlobPart, name, type))).toBe(message);
	});
	it('one that can’t be read', async () => {
		const file = new File([JPEG], 'a.jpg');
		Object.defineProperty(file, 'slice', { value: () => ({ arrayBuffer: () => Promise.reject(new Error('gone')) }) });
		expect(said(await cleanAny(file, 'a.jpg'))).toBe('“a.jpg” couldn’t be read');
	});
});

describe('is cleaned', () => {
	it('an SVG of any size and however late it starts, and twice is the same', async () => {
		for (const text of [SVG, `<!--${'x'.repeat(6_000)}-->${SVG}`, SVG.replace('<rect', `<desc>${'y'.repeat(5_100_000)}</desc><rect`)]) {
			const once = (await clean(text, 'a.svg', 'image/svg+xml')) as File;
			const out = await textOf(once);
			expect(out).toContain('<rect');
			expect(out).not.toContain('onload');
			expect(await textOf((await cleanAny(once, once.name)) as File)).toBe(out);
		}
	});
	it('a clip with no brand, as old cameras write them', async () => {
		const box = (type: string, body: Uint8Array) => bytes([0, 0, 0, body.length + 8], type, [...body]);
		const old = box('moov', box('udta', box('\xa9xyz', bytes([0, 8, 0, 0], '+00.0000'))));
		const out = (await clean(old as BlobPart, 'a.mov', 'video/quicktime')) as File;
		expect(await textOf(out)).not.toContain('+00');
		expect([out.name, out.type, out.size]).toEqual(['a.mov', 'video/quicktime', old.length]);
		expect(await textOf((await cleanAny(new File([old as BlobPart], 'a.mov'), 'a.mov', { metadata: 'keep' })) as File)).toContain('+00');
	});
});
