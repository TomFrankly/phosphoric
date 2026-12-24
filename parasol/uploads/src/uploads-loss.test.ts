// What cleaning a file must never change: a text's bytes and a picture's own data, whatever is in the file.
import { describe, expect, it } from 'vitest';
import { bytesOf, textOf } from './read';
import { stripMetadata } from './metadata';
import { SNIFF_BYTES } from './sniff';
import { cleanFile, takeFiles, type UploadRule } from './take';

const NOTES: UploadRule = { kinds: ['text', 'svg', 'image', 'json'] };

/** The same numbers each run. */
function numbers(seed: number) {
	let a = seed;
	return (n: number) => ((a = (Math.imul(a, 1103515245) + 12345) >>> 0), Math.floor((a / 2 ** 32) * n));
}

describe('text', () => {
	for (const [what, text] of [
		['opens with a link', '[Plan](https://example.com) for the week'],
		['opens with a checkbox', '[ ] Buy milk'],
		['opens with a brace', '{draft} not JSON'],
		['opens with a drawing', '<svg viewBox="0 0 1 1"><rect width="1" height="1"/></svg>\n\n# Notes\n\nWhat I wrote under it.'],
		['has a letter across the first bytes read', 'a'.repeat(SNIFF_BYTES - 1) + 'é and more'],
		['ends in the middle of nothing', '\ufeff# Title\r\n\r\nWords '],
	] as const)
		for (const rule of [NOTES, { kinds: ['image'], others: 'keep' }] as UploadRule[])
			it(`a note that ${what} comes in as it was (${rule.others ?? 'text'})`, async () => {
				const out = await cleanFile(new Blob([text]), 'note.md', rule);
				expect(out).toBeInstanceOf(File);
				expect((out as File).name).toBe('note.md');
				expect([...(await bytesOf(out as File))]).toEqual([...new TextEncoder().encode(text)]);
			});

	it('is never opened as a page or a drawing', async () => {
		const out = (await cleanFile(new Blob(['<svg onload="alert(1)"/>']), 'note.md', NOTES)) as File;
		expect(out.type).toBe('text/markdown');
	});

	it('a drawing and data files are still checked', async () => {
		const drawing = (await cleanFile(new Blob(['<svg onload="alert(1)"><rect width="1"/></svg>']), 'a.svg', NOTES)) as File;
		expect(await textOf(drawing)).not.toContain('alert');
		expect(await cleanFile(new Blob(['{nope']), 'a.json', NOTES)).toMatchObject({ reason: 'unreadable' });
	});
});

it('every file given is either taken or named as turned away', async () => {
	const files = ['one', '', '[x', '{', 'two'].map((text, i) => new File([text], `${i}.md`));
	const { files: taken, rejected } = await takeFiles(files, { kinds: ['text'] });
	expect([...taken.map((f) => f.name), ...rejected.map((r) => r.name)].sort()).toEqual(files.map((f) => f.name));
	expect(rejected).toHaveLength(1);
	expect((await takeFiles(files, { kinds: ['text'], maxFiles: 2 })).rejected[0].reason).toBe('count');
});

describe('a picture’s own data', () => {
	const be16 = (n: number) => [n >> 8, n & 0xff];
	const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

	it('JPEG: random segments around it, and what the drawing needs stays', () => {
		for (let seed = 1; seed <= 400; seed++) {
			const next = numbers(seed);
			const bytes = (n: number) => Array.from({ length: n }, () => next(256));
			const needed: number[][] = [];
			const parts: number[] = [0xff, 0xd8];
			for (let i = next(8); i > 0; i--) {
				// Tables and frames (kept), then photo metadata, whole or damaged.
				const marker = [0xdb, 0xc4, 0xc0, 0xc2, 0xdd, 0xe0, 0xe1, 0xe1, 0xe2, 0xed, 0xee, 0xfe][next(12)];
				const payload = [...(marker === 0xe1 && next(2) ? ascii('Exif\0\0MM\0*') : []), ...bytes(next(60))];
				const segment = [0xff, marker, ...be16(payload.length + 2), ...payload];
				if (marker < 0xe0) needed.push(segment);
				parts.push(...(next(4) ? [] : [0xff]), ...segment);
			}
			const scan = [0xff, 0xda, ...be16(4), 1, 2, ...bytes(100), 0xff, 0xd9, ...bytes(next(20))];
			const file = new Uint8Array([...parts, ...scan]);
			for (const level of ['location', 'all'] as const) {
				const out = [...stripMetadata(file, 'image/jpeg', level)].join();
				expect(out.endsWith(scan.join()), `seed ${seed}`).toBe(true);
				let at = 0;
				for (const s of needed) expect((at = out.indexOf(s.join(), at)), `seed ${seed}`).toBeGreaterThan(-1);
			}
		}
	});

	it('PNG and WebP: every chunk but the metadata stays, in order; a file cut short is left alone', () => {
		for (let seed = 1; seed <= 400; seed++) {
			const next = numbers(seed);
			const png = seed % 2 === 0;
			const parts: number[][] = [];
			const kept: number[][] = [];
			for (let i = 1 + next(8); i > 0; i--) {
				const name = png ? ['IHDR', 'IDAT', 'PLTE', 'acTL', 'fdAT', 'tEXt', 'eXIf', 'tIME'][next(8)] : ['VP8 ', 'ANIM', 'ANMF', 'ALPH', 'EXIF', 'XMP '][next(6)];
				const data = Array.from({ length: next(40) }, () => next(256));
				const n = data.length;
				const chunk = png ? [0, 0, 0, n, ...ascii(name), ...data, 1, 2, 3, 4] : [...ascii(name), n, 0, 0, 0, ...data, ...(n & 1 ? [0] : [])];
				parts.push(chunk);
				if (!['tEXt', 'eXIf', 'tIME', 'EXIF', 'XMP '].includes(name)) kept.push(chunk);
			}
			const body = parts.flat();
			const head = png ? [0x89, ...ascii('PNG\r\n\x1a\n')] : [...ascii('RIFF'), (body.length + 4) & 255, (body.length + 4) >> 8, 0, 0, ...ascii('WEBP')];
			const type = png ? 'image/png' : 'image/webp';
			expect([...stripMetadata(new Uint8Array([...head, ...body]), type, 'location')].slice(head.length), `seed ${seed}`).toEqual(kept.flat());
			if (png) {
				const cut = new Uint8Array([...head, ...body.slice(0, -5)]);
				const out = stripMetadata(cut, type, 'location');
				expect(out.length === cut.length || out.length >= kept.flat().length - 5, `seed ${seed}`).toBe(true);
			}
		}
	});
});
