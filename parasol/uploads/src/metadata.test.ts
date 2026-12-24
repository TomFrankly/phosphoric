// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { stripMetadata } from './metadata';

const str = (s: string) => [...s].map((c) => c.charCodeAt(0));
const be16 = (n: number) => [n >> 8, n & 0xff];
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const le32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
const seg = (marker: number, payload: number[]) => [0xff, marker, ...be16(payload.length + 2), ...payload];

/** A big-endian EXIF block: orientation 6, and a GPS IFD with a latitude. */
function exif(): number[] {
	const ifd0 = [...be16(2), ...be16(0x0112), ...be16(3), ...be32(1), ...be16(6), 0, 0, ...be16(0x8825), ...be16(4), ...be32(1), ...be32(38), ...be32(0)];
	const gps = [...be16(1), ...be16(0x0002), ...be16(5), ...be32(3), ...be32(56), ...be32(0)];
	const lat = new Array(24).fill(0x11);
	return [...str('Exif\0\0'), ...str('MM'), 0, 42, ...be32(8), ...ifd0, ...gps, ...lat];
}

const SCAN = [0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9];
const jpeg = () =>
	new Uint8Array([0xff, 0xd8, ...seg(0xe0, str('JFIF\0\x01\x01')), ...seg(0xe1, exif()), ...seg(0xe1, str('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>')), ...seg(0xe2, str('ICC_PROFILE\0')), ...seg(0xed, str('Photoshop 3.0\0')), ...seg(0xfe, str('a comment')), ...SCAN]);

const has = (b: Uint8Array, s: string) => new TextDecoder('latin1').decode(b).includes(s);

describe('stripMetadata: JPEG', () => {
	it('location: blanks GPS and drops XMP, IPTC and comments, keeping EXIF and the picture', () => {
		const out = stripMetadata(jpeg(), 'image/jpeg', 'location');
		expect(has(out, 'Exif')).toBe(true);
		expect(out.includes(0x11)).toBe(false);
		expect(has(out, 'xap')).toBe(false);
		expect(has(out, 'Photoshop')).toBe(false);
		expect(has(out, 'a comment')).toBe(false);
		expect(has(out, 'ICC_PROFILE')).toBe(true);
		expect([...out.slice(-SCAN.length)]).toEqual(SCAN);
	});

	it('all: keeps only JFIF, ICC and a minimal orientation block', () => {
		const out = stripMetadata(jpeg(), 'image/jpeg', 'all');
		expect(has(out, 'JFIF')).toBe(true);
		expect(has(out, 'ICC_PROFILE')).toBe(true);
		expect(has(out, 'xap')).toBe(false);
		// JFIF first, then the orientation-only EXIF.
		expect([out[2], out[3]]).toEqual([0xff, 0xe0]);
		const exifAt = out.findIndex((v, i) => v === 0xff && out[i + 1] === 0xe1);
		expect(exifAt).toBeGreaterThan(2);
		expect(out.includes(0x11)).toBe(false);
		expect(out.length).toBeLessThan(jpeg().length);
	});

	it('leaves a file it cannot follow alone', () => {
		const broken = new Uint8Array([0xff, 0xd8, 0x00, 0x01, 0x02, 0x03]);
		expect(stripMetadata(broken, 'image/jpeg', 'all')).toBe(broken);
	});
});

describe('stripMetadata: PNG and WebP', () => {
	const chunk = (type: string, data: number[]) => [...be32(data.length), ...str(type), ...data, 0, 0, 0, 0];
	it('drops PNG text and EXIF chunks', () => {
		const png = new Uint8Array([0x89, ...str('PNG\r\n\x1a\n'), ...chunk('IHDR', new Array(13).fill(1)), ...chunk('tEXt', str('Author\0me')), ...chunk('eXIf', [1, 2]), ...chunk('IDAT', [9]), ...chunk('IEND', [])]);
		const out = stripMetadata(png, 'image/png', 'location');
		expect(has(out, 'tEXt')).toBe(false);
		expect(has(out, 'eXIf')).toBe(false);
		expect(has(out, 'IDAT')).toBe(true);
		expect(stripMetadata(out, 'image/png', 'all')).toBe(out);
	});

	it('drops WebP EXIF and XMP and clears their flags', () => {
		const vp8x = [...str('VP8X'), ...le32(10), 0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0];
		const exifChunk = [...str('EXIF'), ...le32(3), 1, 2, 3, 0];
		const img = [...str('VP8 '), ...le32(2), 7, 7];
		const body = [...str('WEBP'), ...vp8x, ...exifChunk, ...img];
		const webp = new Uint8Array([...str('RIFF'), ...le32(body.length), ...body]);
		const out = stripMetadata(webp, 'image/webp', 'location');
		expect(has(out, 'EXIF')).toBe(false);
		expect(out[20]).toBe(0);
		expect(out[4] | (out[5] << 8)).toBe(out.length - 8);
	});
});

// A photo whose copy or download stopped partway: what's there is all the person has, so taking the metadata out
// never takes any of the picture with it.
describe('stripMetadata: a file cut off partway', () => {
	const chunk = (type: string, data: number[]) => [...be32(data.length), ...str(type), ...data, 0, 0, 0, 0];
	const png = new Uint8Array([0x89, ...str('PNG\r\n\x1a\n'), ...chunk('IHDR', new Array(13).fill(1)), ...chunk('tEXt', str('Author\0me')), ...chunk('IDAT', new Array(20).fill(0xab)), ...chunk('IEND', [])]);
	const body = [...str('WEBP'), ...str('VP8X'), ...le32(10), 0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...str('EXIF'), ...le32(3), 1, 2, 3, 0, ...str('VP8 '), ...le32(20), ...new Array(20).fill(0xab)];
	const webp = new Uint8Array([...str('RIFF'), ...le32(body.length), ...body]);
	const jpg = new Uint8Array([...jpeg().slice(0, -2), ...new Array(20).fill(0xab), 0xff, 0xd9]);
	const picture = (b: Uint8Array) => b.filter((v) => v === 0xab).length;
	for (const [type, file] of [['image/jpeg', jpg], ['image/png', png], ['image/webp', webp]] as const)
		for (const level of ['location', 'all'] as const)
			it(`${type}, ${level}: every byte of the picture that arrived is kept, wherever it stopped`, () => {
				expect(picture(file)).toBe(20);
				for (let n = 0; n <= file.length; n++) {
					const got = file.slice(0, n);
					expect(picture(stripMetadata(got, type, level)), `${n} of ${file.length} bytes`).toBe(picture(got));
				}
			});
});
