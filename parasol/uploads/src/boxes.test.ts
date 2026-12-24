// @vitest-environment node
// Clips and photos built here box by box, each with a place in one of the spots phones and cameras
// keep it. The place is always `PLACE`, and the picture data is never `PLACE`.
import { describe, expect, it } from 'vitest';
import { stripBoxes, stripBoxesIn } from './boxes';
import { stripFile, stripMetadata } from './metadata';
import { sniffType } from './sniff';
import { cleanFile } from './take';

const str = (s: string) => [...s].map((c) => c.charCodeAt(0));
const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
const be64 = (n: number) => [...be32(Math.floor(n / 2 ** 32)), ...be32(n >>> 0)];
const box = (type: string, ...parts: number[][]) => {
	const body = parts.flat();
	return [...be32(body.length + 8), ...str(type), ...body];
};
const full = (type: string, version: number, flags: number, ...parts: number[][]) => box(type, be32(version * 2 ** 24 + flags), ...parts);
const text = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

const PLACE = '+00.0000-000.0000/';
const PICTURE = new Array(400).fill(0).map((_, i) => 0x80 + (i % 64));
const FTYP = box('ftyp', str('isom'), be32(0), str('isommp42'));
const XYZ = box('\xa9xyz', be16(PLACE.length), be16(0x15c7), str(PLACE));
const LOCI = full('loci', 0, 0, be16(0), str(PLACE), [0]);
const XMP = `<x:xmpmeta xmlns:exif="e"><exif:GPSLatitude>${PLACE}</exif:GPSLatitude></x:xmpmeta>`;
const XMP_ID = [0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8, 0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac];
const hdlr = (type: string) => full('hdlr', 0, 0, be32(0), str(type), new Array(12).fill(0), [0]);
const mvhd = full('mvhd', 0, 0, be32(1234567), be32(7654321), be32(600), be32(600), new Array(80).fill(0));
const keysOf = (...names: string[]) => full('keys', 0, 0, be32(names.length), ...names.map((n) => [...be32(n.length + 8), ...str('mdta'), ...str(n)]));
const value = (n: number, s: string) => [...be32(s.length + 24), ...be32(n), ...be32(s.length + 16), ...str('data'), ...be32(1), ...be32(0), ...str(s)];
/** QuickTime's `meta` has no version; MP4's has one. */
const named = (quicktime: boolean) => {
	const inside = [...hdlr('mdta'), ...keysOf('com.apple.quicktime.make', 'com.apple.quicktime.location.ISO6709', 'com.apple.quicktime.location.name'), ...box('ilst', value(1, 'Maker'), value(2, PLACE), value(3, PLACE))];
	return quicktime ? box('meta', inside) : full('meta', 0, 0, inside);
};
type Track = { id?: number; handler?: string; format?: number[]; sizes: number[]; at: number; extra?: number[]; wide?: boolean };
const trak = (t: Track) =>
	box(
		'trak',
		full('tkhd', 0, 3, be32(1), be32(2), be32(t.id ?? 1), be32(0), new Array(64).fill(0)),
		t.extra ?? [],
		box(
			'mdia',
			full('mdhd', 0, 0, be32(1), be32(2), be32(600), be32(600), be32(0)),
			hdlr(t.handler ?? 'vide'),
			box(
				'minf',
				box(
					'stbl',
					full('stsd', 0, 0, be32(1), t.format ?? box('avc1', new Array(78).fill(0))),
					full('stsc', 0, 0, be32(1), be32(1), be32(t.sizes.length), be32(1)),
					full('stsz', 0, 0, be32(0), be32(t.sizes.length), ...t.sizes.map(be32)),
					t.wide ? full('co64', 0, 0, be32(1), be64(t.at)) : full('stco', 0, 0, be32(1), be32(t.at)),
				),
			),
		),
	);
/** A clip with its index after its pictures, as phones write it. */
const clip = (index: (pictures: number) => number[][], data = PICTURE, after: number[] = []) => new Uint8Array([...FTYP, ...box('mdat', data), ...box('moov', mvhd, ...index(FTYP.length + 8)), ...after]);
const movie = (extra: number[]) => clip((at) => [trak({ sizes: [100, 300], at }), extra]);

/** Cleans both ways, which must agree; then again, which must change nothing. */
async function clean(b: Uint8Array, type = 'video/mp4', level: 'location' | 'all' = 'location'): Promise<Uint8Array> {
	const out = stripMetadata(b, type, level);
	const blob = new Blob([b as BlobPart], { type });
	const file = await stripFile(blob, type, level);
	expect(text(new Uint8Array(await file.arrayBuffer()))).toBe(text(out));
	expect(file === blob).toBe(out === b);
	expect(out.length).toBe(b.length);
	expect(stripMetadata(out, type, level)).toBe(out);
	return out;
}
const pictures = (b: Uint8Array) => [...b.subarray(FTYP.length + 8, FTYP.length + 8 + PICTURE.length)];

describe('where a clip was made', () => {
	const uuid = box('uuid', XMP_ID, str(XMP));
	const spots: Record<string, Uint8Array> = {
		'©xyz': movie(box('udta', XYZ)),
		loci: movie(box('udta', LOCI)),
		'a named value, as QuickTime writes it': movie(named(true)),
		'a named value, as MP4 does': movie(named(false)),
		'a named value inside udta': movie(box('udta', named(false))),
		'on a track': clip((at) => [trak({ sizes: [400], at, extra: [...box('udta', XYZ), ...named(true)] })]),
		'XMP in the index': movie(uuid),
		'XMP in udta': movie(box('udta', box('XMP_', str(XMP)))),
		'XMP beside the index': clip((at) => [trak({ sizes: [400], at })], PICTURE, uuid),
		'under a name of its own': movie(box('udta', full('meta', 0, 0, hdlr('mdir'), box('ilst', box('----', full('mean', 0, 0, str('com.example')), full('name', 0, 0, str('gps-position')), box('data', be32(1), be32(0), str(PLACE))))))),
		'the index first': new Uint8Array([...FTYP, ...box('moov', mvhd, box('udta', XYZ)), ...box('mdat', PICTURE)]),
		'a 64-bit length': new Uint8Array([...FTYP, ...be32(1), ...str('moov'), ...be64(16 + box('udta', XYZ).length), ...box('udta', XYZ)]),
	};
	for (const [where, b] of Object.entries(spots))
		it(`${where} is blanked`, async () => {
			expect(text(b)).toContain(PLACE);
			for (const level of ['location', 'all'] as const) {
				const out = await clean(b, 'video/mp4', level);
				expect(text(out)).not.toContain(PLACE);
				if (where !== 'the index first' && where !== 'a 64-bit length') expect(pictures(out)).toEqual(PICTURE);
			}
			expect(stripMetadata(b, 'video/mp4', 'keep')).toBe(b);
		});

	it('keeps what else a clip says with location, and drops it with all', async () => {
		const b = movie([...box('udta', XYZ, box('\xa9nam', str('A title'))), ...named(true)]);
		const out = await clean(b);
		expect(text(out)).toContain('A title');
		expect(text(out)).toContain('Maker');
		expect(text(out)).toContain(text(new Uint8Array(mvhd)));
		const bare = await clean(b, 'video/mp4', 'all');
		expect(text(bare)).not.toContain('A title');
		expect(text(bare)).not.toContain('Maker');
		// Its dates are gone; its length in time isn't.
		const at = text(bare).indexOf('mvhd') + 8;
		expect([...bare.subarray(at, at + 16)]).toEqual([...new Array(8).fill(0), ...be32(600), ...be32(600)]);
	});

	it('gives back the same file when there is no place in it', async () => {
		const b = movie(box('udta', box('\xa9nam', str('A title'))));
		expect(await clean(b)).toBe(b);
	});

	it('a track that records the place goes with its samples, and the others stay', async () => {
		const where = str(PLACE.repeat(3));
		for (const [handler, format] of [
			['meta', box('mebx', new Array(8).fill(0), box('keys', box('\0\0\0\x01', box('keyd', str('mdtacom.apple.quicktime.location.ISO6709')))))],
			['meta', box('gpmd', new Array(8).fill(0))],
			['camm', box('camm', new Array(8).fill(0))],
		] as const)
			for (const wide of [false, true]) {
				const b = clip((at) => [trak({ sizes: [100, 300], at }), trak({ id: 2, handler, format, sizes: [18, 36], at: at + PICTURE.length, wide })], [...PICTURE, ...where]);
				expect(text(b)).toContain(PLACE);
				const out = await clean(b);
				expect(text(out)).not.toContain(PLACE);
				expect(text(out).split('trak')).toHaveLength(2);
				expect(pictures(out)).toEqual(PICTURE);
			}
	});

	it('a track of something else stays with location', async () => {
		const b = clip((at) => [trak({ id: 2, handler: 'meta', format: box('mebx', str('mdtacom.apple.quicktime.video-orientation')), sizes: [400], at })]);
		expect(await clean(b)).toBe(b);
		expect(text(await clean(b, 'video/mp4', 'all'))).not.toContain('trak');
	});

	it('a clip in fragments: each one’s own, and a place track’s samples', async () => {
		const trex = (id: number, size: number) => full('trex', 0, 0, be32(id), be32(1), be32(0), be32(size), be32(0));
		const empty = (t: Partial<Track>) => trak({ sizes: [], at: 0, ...t });
		const moov = box('moov', mvhd, empty({}), empty({ id: 2, handler: 'meta', format: box('gpmd', new Array(8).fill(0)) }), box('mvex', trex(1, 0), trex(2, PLACE.length)));
		const index = (offset: number) => box('moof', full('mfhd', 0, 0, be32(1)), box('traf', full('tfhd', 0, 0x20000, be32(1)), full('trun', 0, 0x201, be32(2), be32(offset), be32(150), be32(250)), box('udta', XYZ)), box('traf', full('tfhd', 0, 0x20000, be32(2)), full('trun', 0, 1, be32(2), be32(offset + 400))));
		const one = [...index(index(0).length + 8), ...box('mdat', PICTURE, str(PLACE), str(PLACE))];
		const b = new Uint8Array([...FTYP, ...moov, ...one, ...one]);
		expect(text(b).split(PLACE)).toHaveLength(7);
		const out = await clean(b);
		expect(text(out)).not.toContain(PLACE);
		expect(text(out).split(text(new Uint8Array(PICTURE)))).toHaveLength(3);
	});

	it('an earlier index left among the pictures is cleaned, and the pictures round it stay', async () => {
		const old = box('hoov', mvhd, trak({ sizes: [100], at: FTYP.length + 8 }), box('udta', XYZ));
		const next = PICTURE.map((v) => v ^ 1);
		const b = clip((at) => [trak({ sizes: [400], at }), trak({ id: 2, sizes: [400], at: at + 400 + old.length })], [...PICTURE, ...old, ...next]);
		const out = await clean(b);
		expect(text(out)).not.toContain(PLACE);
		expect(pictures(out)).toEqual(PICTURE);
		expect(text(out)).toContain(text(new Uint8Array(next)));
	});

	it('nothing a picture uses is written over, whatever points at it', async () => {
		// The place track claims the pictures' own bytes, and XMP says it's longer than it is.
		const b = clip((at) => [trak({ sizes: [100, 300], at }), trak({ id: 2, handler: 'meta', format: box('gpmd', new Array(8).fill(0)), sizes: [600], at })]);
		expect(pictures(await clean(b))).toEqual(PICTURE);
		const at = FTYP.length + 24 + 8;
		const long = new Uint8Array([...FTYP, ...box('uuid', XMP_ID, new Array(8).fill(0x20), PICTURE), ...box('moov', mvhd, trak({ sizes: [400], at }))]);
		expect(text(await clean(long))).toContain(text(new Uint8Array(PICTURE)));
	});

	it('a clip of any size: its pictures are never read', async () => {
		const size = 5 * 2 ** 30;
		const head = new Uint8Array([...FTYP, ...be32(1), ...str('mdat'), ...be64(size)]);
		const tail = new Uint8Array(box('moov', mvhd, box('udta', XYZ), trak({ sizes: [400], at: head.length })));
		let read = 0;
		type Part = { from: number; to: number };
		const made: Part[] = [];
		const total = FTYP.length + size + tail.length;
		// Stands in for a file on disk: slices say where they are, and only what's read exists.
		const disk = {
			size: total,
			type: 'video/mp4',
			slice(from = 0, to = total) {
				const part = { from, to: Math.min(to, total) };
				made.push(part);
				return {
					size: part.to - part.from,
					arrayBuffer: async () => {
						const out = new Uint8Array(part.to - part.from);
						read += out.length;
						const copy = (b: Uint8Array, at: number) => {
							for (let i = Math.max(at, part.from); i < Math.min(at + b.length, part.to); i++) out[i - part.from] = b[i - at];
						};
						copy(head, 0);
						copy(tail, FTYP.length + size);
						return out.buffer;
					},
				} as unknown as Blob;
			},
		} as unknown as Blob;
		await stripBoxesIn(disk, 'location');
		expect(read).toBeLessThan(200_000);
		// What comes back is made of the file's own slices, the last from after the place to the end.
		expect(made.some((p) => p.from === 0 && p.to > size)).toBe(true);
		expect(made.at(-1)!.to).toBe(total);
	});
});

/** An Exif item: where its TIFF part starts, orientation 6, and a GPS IFD with a latitude. */
const LATITUDE = str('LATITUDE'.repeat(3));
const EXIF = [...be32(6), ...str('Exif\0\0MM'), 0, 42, ...be32(8), ...be16(2), ...be16(0x0112), ...be16(3), ...be32(1), ...be16(6), 0, 0, ...be16(0x8825), ...be16(4), ...be32(1), ...be32(38), ...be32(0), ...be16(1), ...be16(2), ...be16(5), ...be32(3), ...be32(56), ...be32(0), ...LATITUDE];
type Piece = [from: number, size: number];
type Placed = { id: number; type: string; mime?: string; how?: number; base?: number; pieces: Piece[] };
type Shape = { iloc?: 0 | 1 | 2; infe?: 2 | 3; brand?: string };
/** A photo: its index, then `data`. `items` is told where `data` starts. */
function photo(items: (data: number) => Placed[], data: number[], own: number[] = [], shape: Shape = {}): Uint8Array {
	const v = shape.iloc ?? 1;
	const id = (n: number, wide: boolean) => (wide ? be32(n) : be16(n));
	const build = (start: number) => {
		const list = items(start);
		const infe = (i: Placed) => full('infe', shape.infe ?? 2, 0, id(i.id, shape.infe === 3), be16(0), str(i.type), [0], str(i.mime ? `${i.mime}\0` : ''));
		const iloc = full('iloc', v, 0, [0x44, 0x40], id(list.length, v === 2), ...list.map((i) => [...id(i.id, v === 2), ...(v ? be16(i.how ?? 0) : []), ...be16(0), ...be32(i.base ?? 0), ...be16(i.pieces.length), ...i.pieces.flatMap(([a, n]) => [...be32(a), ...be32(n)])]));
		return [...box('ftyp', str(shape.brand ?? 'heic'), be32(0), str('mif1'), str(shape.brand ?? 'heic')), ...full('meta', 0, 0, hdlr('pict'), full('iinf', 0, 0, be16(list.length), ...list.map(infe)), iloc, own.length ? box('idat', own) : [])];
	};
	const start = build(0).length + 8;
	return new Uint8Array([...build(start), ...box('mdat', data)]);
}

describe('where a photo of boxes was taken', () => {
	const shot = (at: number): Placed => ({ id: 1, type: 'hvc1', pieces: [[at, PICTURE.length]] });
	for (const [name, shape] of Object.entries({ HEIC: {}, 'an older index': { iloc: 0 }, 'a wider index': { iloc: 2, infe: 3 }, AVIF: { brand: 'avif' } } as Record<string, Shape>))
		it(`${name}: GPS in Exif and XMP go, the rest of Exif and the picture stay`, async () => {
			const xmp = str(XMP);
			const b = photo((at) => [shot(at), { id: 2, type: 'Exif', pieces: [[at + 400, EXIF.length]] }, { id: 3, type: 'mime', mime: 'application/rdf+xml', pieces: [[at + 400 + EXIF.length, xmp.length]] }], [...PICTURE, ...EXIF, ...xmp], [], shape);
			const type = sniffType(b)!;
			expect(type).toBe(name === 'AVIF' ? 'image/avif' : 'image/heic');
			const out = await clean(b, type);
			expect(text(out)).not.toContain('LATITUDE');
			expect(text(out)).not.toContain(PLACE);
			expect(text(out)).toContain(text(new Uint8Array(PICTURE)));
			expect(text(out)).toContain(text(new Uint8Array([...be16(0x0112), ...be16(3), ...be32(1), ...be16(6)])));
			const bare = await clean(b, type, 'all');
			expect(text(bare)).toContain(text(new Uint8Array([...str('MM'), 0, 42, ...be32(8), ...be16(1), ...be16(0x0112), ...be16(3), ...be32(1), ...be16(6)])));
			expect(text(bare)).not.toContain(text(new Uint8Array(be16(0x8825))));
		});

	it('Exif in several pieces, in the index, or counted from a base', async () => {
		const cut = 60;
		const split = photo((at) => [{ id: 2, type: 'Exif', pieces: [[at + 400, cut], [at + 400 + cut + 50, EXIF.length - cut]] }, { id: 1, type: 'hvc1', pieces: [[at, 400], [at + 400 + cut, 50]] }], [...PICTURE, ...EXIF.slice(0, cut), ...new Array(50).fill(0xee), ...EXIF.slice(cut)]);
		const out = await clean(split, 'image/heic');
		expect(text(out)).not.toContain('LATI');
		expect(text(out)).toContain(text(new Uint8Array(new Array(50).fill(0xee))));
		const inside = photo((at) => [shot(at), { id: 2, type: 'Exif', how: 1, pieces: [[0, EXIF.length]] }], PICTURE, EXIF);
		expect(text(await clean(inside, 'image/heic'))).not.toContain('LATI');
		const based = photo((at) => [{ id: 2, type: 'Exif', base: at, pieces: [[400, EXIF.length]] }, shot(at)], [...PICTURE, ...EXIF]);
		expect(text(await clean(based, 'image/heic'))).not.toContain('LATI');
	});

	it('XMP that only says how to draw the photo stays, and with a place in it goes', async () => {
		const one = (inside: string) => photo((at) => [{ id: 2, type: 'mime', mime: 'application/rdf+xml', pieces: [[at, inside.length]] }], str(inside));
		const map = one('<x:xmpmeta><HDRGainMap:HDRGainMapVersion>65536</HDRGainMap:HDRGainMapVersion></x:xmpmeta>');
		expect(await clean(map, 'image/heic')).toBe(map);
		expect(text(await clean(one(`<x:xmpmeta><HDRGainMap:V/><exif:GPSLatitude>${PLACE}</exif:GPSLatitude></x:xmpmeta>`), 'image/heic'))).not.toContain(PLACE);
	});

	it('Exif that says it is where the picture is leaves the picture alone', async () => {
		const mixed = [...EXIF, ...PICTURE];
		const b = photo((at) => [{ id: 1, type: 'hvc1', pieces: [[at, mixed.length]] }, { id: 2, type: 'Exif', pieces: [[at, mixed.length]] }], mixed);
		expect(await clean(b, 'image/heic')).toBe(b);
		// Nor the index, which every other part hangs from.
		const index = photo(() => [{ id: 2, type: 'mime', mime: 'application/rdf+xml', pieces: [[0, 0]] }], PICTURE);
		expect(sniffType(await clean(index, 'image/heic'))).toBe('image/heic');
		expect(text(await clean(index, 'image/heic'))).toContain('iloc');
	});

	it('the clip a moving photo holds is cleaned too', async () => {
		const still = photo((at) => [shot(at)], PICTURE);
		const b = new Uint8Array([...still, ...box('mpvd', [...movie(box('udta', XYZ))])]);
		const out = await clean(b, 'image/heic');
		expect(text(out)).not.toContain(PLACE);
		expect(text(out).split(text(new Uint8Array(PICTURE)))).toHaveLength(3);
	});
});

describe('damaged and hostile files', () => {
	const all = [movie([...box('udta', XYZ, LOCI), ...named(true)]), photo((at) => [{ id: 1, type: 'hvc1', pieces: [[at, 400]] }, { id: 2, type: 'Exif', pieces: [[at + 400, EXIF.length]] }], [...PICTURE, ...EXIF])];

	it('a file cut short anywhere is still read, and keeps its length', () => {
		for (const b of all) for (let n = 0; n < b.length; n += 3) for (const level of ['location', 'all'] as const) expect(stripBoxes(b.subarray(0, n), level)).toHaveLength(n);
	});

	it('a cut-short place still goes', () => {
		const b = movie(box('udta', XYZ));
		const out = stripBoxes(b.subarray(0, b.length - 4), 'location');
		expect(text(out)).not.toContain(PLACE.slice(0, 8));
	});

	it('any bytes changed: it ends, soon, and never makes a file longer or shorter', () => {
		let seed = 7;
		const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		const started = performance.now();
		for (let round = 0; round < 3000; round++) {
			const b = all[round % 2].slice();
			for (let k = 0; k < 1 + random(6); k++) {
				const at = random(b.length);
				if (random(3)) b[at] = random(256);
				else b.set([0xff, 0xff, 0xff, 0xff].slice(0, b.length - at), at);
			}
			expect(stripBoxes(b, round % 3 ? 'location' : 'all')).toHaveLength(b.length);
		}
		expect(performance.now() - started).toBeLessThan(8000);
	});

	it('tables and lists that claim billions of entries, and boxes inside boxes, cost no more than the file’s size', () => {
		const huge = 0xffffffff;
		const claims = [
			box('moov', trak({ sizes: [], at: 0, handler: 'meta', format: box('gpmd', []) }), box('udta', full('meta', 0, 0, full('keys', 0, 0, be32(huge), be32(9), str('mdtax')), box('ilst')))),
			full('meta', 0, 0, hdlr('pict'), full('iinf', 0, 0, be16(0xffff), full('infe', 2, 0, be16(1), be16(0), str('Exif'), [0])), full('iloc', 2, 0, [0, 0], be32(huge), new Array(4000).fill(0xff))),
			new Array(4000).fill(0).reduce<number[]>((inside) => (inside.length < 40000 ? box('moov', inside) : inside), []),
			new Array(20000).fill(0).flatMap(() => box('moov', [])),
			// Every item is the whole file.
			full('meta', 0, 0, hdlr('pict'), full('iinf', 0, 0, be16(3000), ...Array.from({ length: 3000 }, (_, i) => full('infe', 2, 0, be16(i), be16(0), str('Exif'), [0]))), full('iloc', 0, 0, [0x44, 0], be16(3000), ...Array.from({ length: 3000 }, (_, i) => [...be16(i), ...be16(0), ...be16(1), ...be32(0), ...be32(0)]))),
		];
		const started = performance.now();
		for (const c of claims) {
			const b = new Uint8Array([...FTYP, ...c, ...new Array(200_000).fill(0x55)]);
			expect(stripBoxes(b, 'location')).toHaveLength(b.length);
		}
		expect(performance.now() - started).toBeLessThan(4000);
	});

	it('pieces that all overlap, over a picture in as many pieces, cost no more than one of them', async () => {
		const n = 20_000;
		const xmp = 0x20;
		// Every other byte is the picture's, and each piece of the XMP says it is all of them.
		const b = photo((at) => [{ id: 1, type: 'hvc1', pieces: Array.from({ length: n }, (_, i): Piece => [at + 2 * i, 1]) }, { id: 2, type: 'mime', mime: 'application/rdf+xml', pieces: Array.from({ length: n }, (): Piece => [at, 2 * n]) }], new Array(2 * n).fill(0x41));
		const started = performance.now();
		const out = await clean(b, 'image/heic');
		expect(performance.now() - started).toBeLessThan(4000);
		const data = out.subarray(out.length - 2 * n);
		expect(data.every((v, i) => v === (i % 2 ? xmp : 0x41))).toBe(true);
	});
});

describe('through the way in', () => {
	it('cleans a clip and a HEIC, keeps the place when asked, and cleans a file kept as another', async () => {
		const mov = movie(box('udta', XYZ));
		const read = async (out: unknown) => text(new Uint8Array(await (out as File).arrayBuffer()));
		const rule = { kinds: ['video'] } as const;
		expect(await read(await cleanFile(new Blob([mov as BlobPart]), 'a.mp4', rule))).not.toContain(PLACE);
		expect(await read(await cleanFile(new Blob([mov as BlobPart]), 'a.mp4', { ...rule, metadata: 'keep' }))).toContain(PLACE);
		const other = { kinds: ['json'], others: 'keep' } as const;
		expect(await read(await cleanFile(new Blob([mov as BlobPart]), 'a.mp4', other))).not.toContain(PLACE);
		expect(await read(await cleanFile(new Blob([mov as BlobPart]), 'a.mp4', { ...other, metadata: 'keep' }))).toContain(PLACE);
	});

	it('a picture whose first name is only “a picture” is known by its others', () => {
		const named = (...brands: string[]) => new Uint8Array(box('ftyp', str(brands[0]), be32(0), str(brands.slice(1).join(''))));
		expect(sniffType(named('mif1', 'mif1', 'avif'))).toBe('image/avif');
		expect(sniffType(named('mif1', 'mif1', 'heic'))).toBe('image/heic');
	});
});
