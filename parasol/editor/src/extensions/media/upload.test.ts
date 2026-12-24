// Files dropped or pasted into a page: pictures and clips always; any other file (a PDF) only with
// `Uploads.files`, kept with its own type and put in as a line linking to it, named after it.
import { describe, expect, it, vi } from 'vitest';
import type { EditorView } from 'prosemirror-view';
import { doc, editorWith, p } from '../../testing';
import { toMarkdown } from '../../markdown';
import { insertFiles, upload } from './upload';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const pdf = () => new File(['%PDF-1.7'], 'Lease.pdf', { type: 'application/pdf' });
/** Every file has landed, or been turned away. */
const settle = (view: EditorView) => vi.waitFor(() => expect(view.dom.querySelector('.ref-uploading')).toBeNull());
const textOf = (file: File) =>
	new Promise<string>((done) => {
		const r = new FileReader();
		r.onload = () => done(String(r.result));
		r.readAsText(file, 'latin1');
	});

describe('a file that is not a picture or a clip', () => {
	it('is refused unless the app keeps any file', async () => {
		const kept = vi.fn(async () => 'kept');
		await expect(upload(pdf(), { upload: kept })).rejects.toThrow(/isn't an image or a clip/);
		expect(kept).not.toHaveBeenCalled();
		const errors: string[] = [];
		const view = editorWith(doc(p('Intro<a>')), { editor: { services: { uploads: { upload: kept } } } });
		insertFiles(view, [pdf()], null, (m) => errors.push(m));
		await settle(view);
		expect(errors).toEqual(["Lease.pdf isn't an image or a clip this can keep"]);
	});

	it('with Uploads.files, is kept with its own type and linked by its name', async () => {
		const kept = vi.fn(async (_file: File, type: string) => `attachments/Lease.pdf#${type}`);
		const view = editorWith(doc(p('Intro<a>')), { editor: { services: { uploads: { upload: kept, files: true } } } });
		const errors: string[] = [];
		insertFiles(view, [pdf()], null, (m) => errors.push(m));
		await settle(view);
		expect(errors).toEqual([]);
		expect(kept).toHaveBeenCalledWith(expect.any(File), 'application/pdf');
		expect(toMarkdown(view.state.doc)).toContain('[Lease.pdf](attachments/Lease.pdf#application/pdf)');
		// A file with no type is kept as bytes.
		await upload(new File([new Uint8Array([1, 0, 2])], 'notes.bin'), { upload: kept, files: true });
		expect(kept).toHaveBeenLastCalledWith(expect.any(File), 'application/octet-stream');
	});

	it('goes in as the app’s own block when Uploads.fileNode gives one, else as the link', async () => {
		const kept = vi.fn(async () => 'attachments/Lease.pdf');
		const fileNode = vi.fn((file: File, src: string, schema: import('prosemirror-model').Schema) =>
			file.type === 'application/pdf' ? schema.nodes.code_block.create(null, schema.text(`pdf ${src}`)) : null,
		);
		const view = editorWith(doc(p('Intro<a>')), { editor: { services: { uploads: { upload: kept, files: true, fileNode } } } });
		insertFiles(view, [pdf(), new File(['x'], 'notes.txt', { type: 'text/plain' })], null, () => {});
		await settle(view);
		expect(fileNode).toHaveBeenCalledWith(expect.any(File), 'attachments/Lease.pdf', view.state.schema);
		const md = toMarkdown(view.state.doc);
		expect(md).toContain('pdf attachments/Lease.pdf');
		expect(md).toContain('[notes.txt](attachments/Lease.pdf)');
	});
});

describe('several pictures at once', () => {
	const png = (name: string) => new File([PNG], name, { type: 'image/png' });
	const upload = async (file: File) => {
		// The first takes longest: they land in the order they were picked all the same.
		await new Promise((r) => setTimeout(r, file.name === 'a.png' ? 20 : 0));
		return `m/${file.name}`;
	};
	it.each([['an empty line', doc(p('Intro'), p('<a>'))], ['the end of a line', doc(p('Intro<a>'))]])('all land, in order, from %s', async (_, page) => {
		const view = editorWith(page, { editor: { services: { uploads: { upload } } } });
		insertFiles(view, [png('a.png'), png('b.png'), png('c.png')], null, () => {});
		await vi.waitFor(() => expect(view.dom.querySelector('.ref-uploading')).toBeNull());
		expect(toMarkdown(view.state.doc).match(/m\/\w/g)).toEqual(['m/a', 'm/b', 'm/c']);
		expect(view.dom.querySelector('.ref-uploading')).toBeNull();
	});
});

describe('with no uploader of the app’s own', () => {
	const kept = async (file: File) => decodeURIComponent(escape(atob((await upload(file)).split(',')[1])));
	it('a file is cleaned before it goes into the document', async () => {
		const svg = new File(['<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><script>x()</script><rect width="1" height="1"/></svg>'], 'a.svg', { type: 'image/svg+xml' });
		expect(await kept(svg)).toMatch(/<rect/);
		expect(await kept(svg)).not.toMatch(/script|onload/);
	});
	it('a page of HTML named as a picture is turned away', async () => {
		await expect(upload(new File(['<html><script>x()</script></html>'], 'cat.png', { type: 'image/png' }))).rejects.toThrow('isn’t really a PNG file');
	});
});

describe('what the app’s own uploader gets', () => {
	const SVG = '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><script>x()</script><rect width="1" height="1"/></svg>';
	const PAGE = '<html><script>x()</script></html>';
	const box = (type: string, body: number[]) => [0, 0, 0, body.length + 8, ...[...type].map((c) => c.charCodeAt(0)), ...body];
	const chars = (s: string) => [...s].map((c) => c.charCodeAt(0));
	const PLACE = '+00.0000-000.0000/';
	const clip = () => new File([new Uint8Array([...box('ftyp', chars('isom\0\0\0\0isom')), ...box('moov', box('udta', box('\xa9xyz', [0, PLACE.length, 0, 0, ...chars(PLACE)])))])], 'trip.mp4', { type: 'video/mp4' });
	const got = async (file: File, options = {}) => {
		const seen: { file: File; type: string }[] = [];
		await upload(file, { upload: async (f, type) => (seen.push({ file: f, type }), 'kept'), ...options });
		return { ...seen[0], text: await textOf(seen[0].file) };
	};

	it('is clean: no scripts in an SVG, no place in a clip', async () => {
		expect((await got(new File([SVG], 'a.svg', { type: 'image/svg+xml' }))).text).not.toMatch(/script|onload/);
		expect((await got(clip())).text).not.toContain(PLACE);
		expect((await got(clip(), { metadata: 'keep' })).text).toContain(PLACE);
	});
	it('is typed and named by its bytes', async () => {
		const out = await got(new File([PNG], 'a.jpg', { type: 'image/jpeg' }));
		expect([out.type, out.file.type, out.file.name]).toEqual(['image/png', 'image/png', 'a.png']);
	});
	it('is as it was dropped with raw', async () => {
		const file = new File([SVG], 'a.svg', { type: 'image/svg+xml' });
		expect((await got(file, { raw: true })).file).toBe(file);
	});
	it('never sees a page of HTML named as a picture, and the person is told', async () => {
		const kept = vi.fn(async () => 'kept');
		const errors: string[] = [];
		const view = editorWith(doc(p('Intro<a>')), { editor: { services: { uploads: { upload: kept } } } });
		insertFiles(view, [new File([PAGE], 'cat.png', { type: 'image/png' })], null, (m) => errors.push(m));
		await settle(view);
		expect(errors).toEqual(['“cat.png” isn’t really a PNG file']);
		expect(kept).not.toHaveBeenCalled();
	});
	it('with Uploads.files, a page or a script comes as plain text, and the app’s block gets the same file', async () => {
		const blocks: File[] = [];
		const uploads = { files: true, upload: async () => 'kept', fileNode: (f: File): null => (blocks.push(f), null) };
		const view = editorWith(doc(p('Intro<a>')), { editor: { services: { uploads } } });
		insertFiles(view, [new File([PAGE], 'Invoice.html', { type: 'text/html' })], null, () => {});
		await settle(view);
		expect([blocks[0].name, blocks[0].type]).toEqual(['Invoice.html', 'text/plain']);
	});
	it('a file cleaned already is the same file', async () => {
		const once = (await got(new File([SVG], 'a.svg', { type: 'image/svg+xml' }))).file;
		expect((await got(once)).text).toBe(await textOf(once));
	});
});
