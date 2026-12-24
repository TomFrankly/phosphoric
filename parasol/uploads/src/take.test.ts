// jsdom (the default): sanitizeSvg cleans SVGs in its window.
import { describe, expect, it } from 'vitest';
import { acceptOf, formatBytes, KINDS, type UploadKind } from './kinds';
import { cleanFile, OTHERS_MAX_BYTES, rejectionMessage, safeName, takeFiles } from './take';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0]);
const file = (parts: BlobPart[], name: string, type = '') => new File(parts, name, { type });
/** A file's text; jsdom's File has no `text()`. */
const textOf = (blob: Blob) =>
	new Promise<string>((resolve) => {
		const r = new FileReader();
		r.onload = () => resolve(r.result as string);
		r.readAsText(blob);
	});
const SKETCH: UploadKind = { id: 'sketch', label: 'Sketch files', types: ['application/zip'], extensions: ['sketch'], maxBytes: 1024 };

describe('takeFiles', () => {
	it('takes files whose bytes match a wanted kind, whatever they claim', async () => {
		const { files, rejected } = await takeFiles([file([PNG], 'a.png', 'image/png'), file(['MZ\x90\0'], 'b.png', 'image/png'), file([PNG], 'c.txt', 'text/plain')], { kinds: ['image'] });
		expect(files.map((f) => [f.name, f.type])).toEqual([
			['a.png', 'image/png'],
			['c.png', 'image/png']
		]);
		expect(rejected).toEqual([{ name: 'b.png', reason: 'type', message: '“b.png” can’t be added here (Images only)' }]);
	});

	it('keeps to the count and size limits', async () => {
		const many = [1, 2, 3].map((n) => file([PNG], `${n}.png`));
		const { files, rejected } = await takeFiles(many, { kinds: ['image'], maxFiles: 2, maxBytes: 10 });
		expect(files).toEqual([]);
		expect(rejected.map((r) => r.reason)).toEqual(['count', 'size', 'size']);
		expect(rejectionMessage(rejected)).toBe('Only 2 files at a time. 2 files couldn’t be added');
	});

	it('cleans SVGs and turns away ones that are not SVG documents', async () => {
		const { files, rejected } = await takeFiles([file(['<svg onload="x()"><script>1</script><rect/></svg>'], 'a.svg'), file(['<html></html>'], 'b.svg')], { kinds: ['svg'] });
		expect(await textOf(files[0])).toBe('<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>');
		expect(files[0].type).toBe('image/svg+xml');
		expect(rejected[0].reason).toBe('type');
	});

	it('needs the extension for kinds that share a type', async () => {
		const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]);
		const { files, rejected } = await takeFiles([file([zip], 'drawing.sketch'), file([zip], 'other.zip')], { kinds: [SKETCH] });
		expect(files.map((f) => f.name)).toEqual(['drawing.sketch']);
		expect(rejected[0].message).toBe('“other.zip” can’t be added here (Sketch files only)');
	});

	it('turns away JSON that does not parse', async () => {
		const out = await cleanFile(file(['{"a":'], 'x.json'), 'x.json', { kinds: ['json'] });
		expect(out).toMatchObject({ reason: 'unreadable' });
	});

	it('turns away empty files', async () => {
		expect(await cleanFile(file([], 'x.png'), 'x.png', { kinds: ['image'] })).toMatchObject({ reason: 'empty' });
	});
});

describe('safeName', () => {
	it('drops folders and unsafe characters and fixes the extension', () => {
		expect(safeName('../../etc/pass\u0000wd.png', 'jpg')).toBe('passwd.jpg');
		expect(safeName('photo.JPEG', 'jpg')).toBe('photo.JPEG'.replace('JPEG', 'jpeg'));
		expect(safeName('evil‮gnp.exe', 'png')).toBe('evilgnp.png');
		expect(safeName('', 'png')).toBe('file.png');
		expect(safeName('notes.md', 'txt')).toBe('notes.md');
	});

	it('keeps a recording’s extension when it is another name for what the bytes are', () => {
		expect(safeName('voice.m4a', 'mp4')).toBe('voice.m4a');
		expect(safeName('book.m4b', 'mp4')).toBe('book.m4b');
		expect(safeName('book.m4b', 'm4a')).toBe('book.m4b');
		expect(safeName('clip.m4v', 'mp4')).toBe('clip.m4v');
		expect(safeName('voice.opus', 'ogg')).toBe('voice.opus');
		expect(safeName('voice.oga', 'ogg')).toBe('voice.oga');
		expect(safeName('clip.ogv', 'ogg')).toBe('clip.ogv');
		expect(safeName('voice.weba', 'webm')).toBe('voice.weba');
		expect(safeName('film.mkv', 'webm')).toBe('film.mkv');
		// Not a name for the same thing: fixed as before.
		expect(safeName('voice.m4a', 'ogg')).toBe('voice.ogg');
		expect(safeName('film.mkv', 'mp4')).toBe('film.mp4');
		expect(safeName('setup.exe', 'm4a')).toBe('setup.m4a');
	});

	it('keeps a recording’s extension through cleanFile', async () => {
		const mp4 = new Uint8Array([0, 0, 0, 0x18, ...'ftypmp42'].map((c) => (typeof c === 'string' ? c.charCodeAt(0) : c)).concat([0, 0, 0, 0]));
		const ogg = new TextEncoder().encode('OggS\u0000\u0002');
		const out = await cleanFile(file([mp4], 'voice.m4a'), 'voice.m4a', { kinds: ['audio', 'video'] });
		expect(out).toMatchObject({ name: 'voice.m4a', type: 'video/mp4' });
		expect(await cleanFile(file([ogg], 'voice.opus'), 'voice.opus', { kinds: ['audio'] })).toMatchObject({ name: 'voice.opus', type: 'audio/ogg' });
		expect(await cleanFile(file([mp4], 'voice.m4a'), 'voice.m4a', { kinds: ['recording'] })).toMatchObject({ name: 'voice.m4a' });
	});
});

describe('more kinds', () => {
	const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]);
	it('takes zip-based documents by their extension', async () => {
		const { files, rejected } = await takeFiles([file([zip], 'Plan.docx'), file([zip], 'Book.epub'), file([zip], 'other.zip')], { kinds: ['document'] });
		expect(files.map((f) => [f.name, f.type])).toEqual([
			['Plan.docx', 'application/zip'],
			['Book.epub', 'application/zip']
		]);
		expect(rejected[0].message).toBe('“other.zip” can’t be added here (Documents only)');
	});

	it('takes HEIC and TIFF photos', async () => {
		const heic = new Uint8Array([0, 0, 0, 0x18, ...[...'ftypheic'].map((c) => c.charCodeAt(0)), 0, 0, 0, 0]);
		const tiff = new Uint8Array([0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0]);
		const { files } = await takeFiles([file([heic], 'IMG_1.HEIC'), file([tiff], 'scan.tif')], { kinds: ['photo'] });
		expect(files.map((f) => [f.name, f.type])).toEqual([
			['IMG_1.heic', 'image/heic'],
			['scan.tif', 'image/tiff']
		]);
	});

	it('takes source and log files as plain text, a page included', async () => {
		const { files } = await takeFiles([file(['<!doctype html><script>x()</script>'], 'page.html', 'text/html'), file(['print(1)'], 'run.py'), file(['ok'], 'build.log')], { kinds: ['source'] });
		expect(files.map((f) => [f.name, f.type])).toEqual([
			['page.html', 'text/plain'],
			['run.py', 'text/plain'],
			['build.log', 'text/plain']
		]);
	});
});

describe('others', () => {
	const PAGE = '<!doctype html><h1>Pay now</h1><script>x()</script>';
	it('turns away a file no kind takes by default', async () => {
		expect(await cleanFile(file(['MZ\x90\0'], 'Setup.exe'), 'Setup.exe', { kinds: ['image'] })).toMatchObject({ reason: 'type' });
	});

	it('keeps it with keep, typed so it is never opened as a page', async () => {
		const rule = { kinds: ['image'], others: 'keep' } as const;
		for (const [parts, name] of [
			[['MZ\x90\0'], 'Setup.exe'],
			[[PAGE], 'Invoice.html'],
			[[PAGE], 'feed.xml'],
			[[PAGE], 'no extension'],
			[['<svg onload="x()"/>'], 'drawing.svg']
		] as const) {
			const out = await cleanFile(file([...parts], name, 'text/html'), name, rule);
			expect(out, name).toBeInstanceOf(File);
			expect((out as File).type, name).toBe('application/octet-stream');
			expect((out as File).name, name).toBe(name);
		}
		// A wanted kind is still checked and cleaned as before.
		expect(await cleanFile(file([PNG], 'a.png'), 'a.png', rule)).toMatchObject({ type: 'image/png' });
	});

	it('still turns away a file whose name claims a kind its bytes are not', async () => {
		const rule = { kinds: ['image'], others: 'keep' } as const;
		expect(await cleanFile(file([PAGE], 'photo.png'), 'photo.png', rule)).toEqual({ name: 'photo.png', reason: 'type', message: '“photo.png” isn’t really a PNG file' });
		expect(await cleanFile(file([PAGE], 'scan.jpeg'), 'scan.jpeg', rule)).toMatchObject({ message: '“scan.jpeg” isn’t really a JPEG file' });
		expect(await cleanFile(file([PAGE], 'Report.pdf'), 'Report.pdf', rule)).toMatchObject({ message: '“Report.pdf” isn’t really a PDF file' });
		expect(await cleanFile(file([PAGE], 'voice.m4a'), 'voice.m4a', rule)).toMatchObject({ message: '“voice.m4a” isn’t really an M4A file' });
		expect(await cleanFile(file([PAGE], 'Plan.docx'), 'Plan.docx', rule)).toMatchObject({ reason: 'type' });
		// What it claims, it is: kept.
		expect(await cleanFile(file([new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0])], 'Plan.docx'), 'Plan.docx', rule)).toBeInstanceOf(File);
	});

	it('keeps to a size limit', async () => {
		expect(await cleanFile(file(['MZ\x90\0 more bytes'], 'Setup.exe'), 'Setup.exe', { kinds: ['image'], others: 'keep', maxBytes: 8 })).toMatchObject({ reason: 'size' });
	});
});

describe('acceptOf', () => {
	it('lists what a picker should offer', () => {
		expect(acceptOf(['svg', SKETCH])).toBe('image/svg+xml,.svg,application/zip,.sketch');
		expect(acceptOf(['image'])).toContain('image/webp');
		expect(KINDS.image.types).not.toContain('image/svg+xml');
	});
});

describe('formatBytes', () => {
	it('reads sizes as Finder does: bytes under 1,000, then KB, MB and GB of 1,000', () => {
		expect([0, 1, 15, 999].map(formatBytes)).toEqual(['Zero bytes', '1 byte', '15 bytes', '999 bytes']);
		expect([1000, 1499, 2048, 840_000].map(formatBytes)).toEqual(['1 KB', '1 KB', '2 KB', '840 KB']);
		expect([999_999, 2_400_000, 52_428_800].map(formatBytes)).toEqual(['1 MB', '2.4 MB', '52.4 MB']);
		expect([2_000_000_000, 2_147_483_648, 1_234_567_890_000].map(formatBytes)).toEqual(['2 GB', '2.15 GB', '1.23 TB']);
	});

	it('reads every limit as the round number it is', () => {
		const limits = [...Object.values(KINDS).map((k) => k.maxBytes), OTHERS_MAX_BYTES].map(formatBytes);
		for (const limit of limits) expect(limit).toMatch(/^\d+ (KB|MB|GB)$/);
		expect(formatBytes(KINDS.image.maxBytes)).toBe('50 MB');
		expect(formatBytes(OTHERS_MAX_BYTES)).toBe('2 GB');
	});
});

it('a file that stops being readable partway is named, and the others still come in', async () => {
	const good = new File(['{"a":1}'], 'good.json');
	const gone = new File(['{"b":2}'], 'gone.json');
	// The first bytes come, then the disk or the network drive goes.
	Object.defineProperty(gone, 'arrayBuffer', { value: () => Promise.reject(new DOMException('Gone', 'NotReadableError')) });
	const out = await takeFiles([gone, good], { kinds: ['json'] });
	expect(out.files.map((f) => f.name)).toEqual(['good.json']);
	expect(out.rejected).toEqual([{ name: 'gone.json', reason: 'unreadable', message: '“gone.json” couldn’t be read' }]);
});
