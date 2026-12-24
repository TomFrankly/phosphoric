// Files made to get round the checks: styles that reach outside an SVG another way, text built to
// make a check take minutes, photo metadata hidden where a strict reader stops, and names that
// lie or break a header. jsdom's window for the SVG cleaning.
import { describe, expect, it } from 'vitest';
import { headersFor } from './headers';
import { stripMetadata } from './metadata';
import { SNIFF_BYTES } from './sniff';
import { cleanCss, sanitizeSvg } from './svg';
import { cleanFile, safeName } from './take';

const svg = (inner: string) => sanitizeSvg(`<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`);

/** Ways CSS can name another file. None of them may keep the address. */
const OUTSIDE = [
	'background:url(https://out.example/a)',
	'background:url("https://out.example/a")',
	'background:\\75rl(https://out.example/a)',
	'background:\\000075 rl("https://out.example/a")',
	'background:u\\72 l(https://out.example/a)',
	'background:U\\52L(https://out.example/a)',
	'background:url(https://out.example/a',
	'background:url("https://out.example/a',
	'background:url("https://out.\\\nexample/a")',
	'background:url(\n"https://out.example/a"\n)',
	'background:u/**/rl(https://out.example/a);x:u<rl(https://out.example/b)',
	'background:urbehavior:l(https://out.example/a)',
	'background:urexpression(l(https://out.example/a)',
	'background:image-set("https://out.example/a" 1x)',
	'background:-webkit-image-set("https://out.example/a" 1x, url(#b) 2x)',
	'background:image-se\\74("https://out.example/a" 1x)',
	'background:image("https://out.example/a")',
	'background:src("https://out.example/a")',
	'--a:"https://out.example/a";background:image-set(var(--a) 1x)',
	"content:'\\'';background:url('https://out.example/a')",
	'content:"\n;background:url(https://out.example/a)',
];
const SHEETS = [
	'@import "https://out.example/a";',
	'@import url(https://out.example/a);',
	'@\\69mport "https://out.example/a";',
	'@im@import "x";port "https://out.example/a";',
	'@im/**/port "x";@import/**/"https://out.example/a"',
	'@import "a;b" ; @import "https://out.example/a"',
	'@font-face{font-family:x;src:url(https://out.example/a)}',
	'@font-face{font-family:x;src:\\75 rl(https://out.example/a)}',
];

/** Whether CSS still asks for a file: any address outside a string nothing reads as one. */
const reaches = (css: string) => /url\(\s*["']?(?!#)|image-set|\bimage\(|\bsrc\(|@import|\\(?:0*7[25]|0*5[25]|0*6[9c]|0*74)/i.test(css);

describe('CSS that reaches outside the file', () => {
	for (const css of OUTSIDE)
		it(JSON.stringify(css), () => {
			expect(reaches(cleanCss(css)), cleanCss(css)).toBe(false);
			// The same in a sheet, a style attribute, and as an attribute of its own.
			const value = css.replace(/^[^:]*:/, '');
			const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
			const out = svg(`<style>a{${css}}</style><rect style="${attr(css)}" fill="${attr(value)}" mask="${attr(value)}"/>`)!;
			expect(reaches(out.replace(/&quot;/g, '"')), out).toBe(false);
		});
	for (const css of SHEETS)
		it(JSON.stringify(css), () => {
			expect(reaches(cleanCss(css)), cleanCss(css)).toBe(false);
		});

	it('keeps what stays inside it, as written', () => {
		for (const css of ['.a>.b{fill:url(#g);stroke:url( "#h" )}', '@media (min-width:10px){.a{fill:red}}', 'text::before{content:"a/*b*/ (url) \\201C"}', '.a\\:b{filter:url(#f) drop-shadow(0 0 1px red)}', '.x{transform:rotate(45deg)}', '.é{fill:#abc}'])
			expect(cleanCss(css)).toBe(css);
	});

	it('leaves no tag to open or close where the styles go into a page', () => {
		expect(cleanCss('a{content:"</style><b>"}/*</style>*/ </style>')).not.toContain('<');
	});
});

describe('files built to stall a check', () => {
	const quick = (run: () => unknown) => {
		const from = performance.now();
		run();
		expect(performance.now() - from).toBeLessThan(1500);
	};
	const n = 60_000;
	for (const [what, css] of [
		['spaces after url(', 'url(' + ' '.repeat(n)],
		['quotes after url(', "url('".repeat(n)],
		['open comments', '/*'.repeat(n)],
		['open functions', 'url('.repeat(n)],
		['open image sets', 'image-set('.repeat(n)],
		['open brackets', 'a('.repeat(n)],
		['imports', '@import'.repeat(n)],
		['property names', 'behavior '.repeat(n)],
		['escapes', '\\'.repeat(n)],
		['quotes', '"\n'.repeat(n)],
	] as const)
		it(`${what} are read once`, () => quick(() => cleanCss(css)));

	/** Levels of a group that uses the one below ten times: ten to the power of `levels` drawings. */
	const nested = (levels: number) =>
		`<g id="a0"><rect width="1" height="1"/></g>${Array.from({ length: levels }, (_, i) => `<g id="a${i + 1}">${`<use href="#a${i}"/>`.repeat(10)}</g>`).join('')}<use href="#a${levels}"/>`;
	it('an SVG that draws billions of copies of itself is refused; an ordinary sprite is not', () => {
		quick(() => expect(svg(nested(9))).toBeNull());
		expect(svg(nested(2))).toContain('<use');
		expect(svg(`<symbol id="s"><path d="M0 0"/></symbol>${'<use href="#s"/>'.repeat(500)}`)).toContain('<use');
	});
	it('copies in a chain or a circle don’t stop the check', () => {
		expect(svg('<g id="a"><use href="#b"/></g><g id="b"><use href="#a"/></g><use href="#a"/>')).toContain('<use');
		// Timed against as many copies with no chain, so the time the SVG cleaner takes on a slow machine cancels out.
		const time = (to: (i: number) => number) => {
			const from = performance.now();
			svg(Array.from({ length: 1500 }, (_, i) => `<g id="c${i}"><use href="#c${to(i)}"/></g>`).join(''));
			return performance.now() - from;
		};
		time(() => 1500);
		expect(time((i) => i + 1)).toBeLessThan(time(() => 1500) * 4 + 200);
	});
	it('a huge file that isn’t an SVG isn’t read whole to find out', async () => {
		const big = new Blob([new Uint8Array(SNIFF_BYTES).fill(1), new Uint8Array(6_000_000)]);
		const slice = big.slice.bind(big);
		let whole = false;
		Object.defineProperty(big, 'slice', { value: (...a: [number, number]) => slice(...a) });
		Object.defineProperty(big, 'arrayBuffer', { value: () => ((whole = true), slice().arrayBuffer()) });
		await cleanFile(big, 'data.bin', { kinds: ['svg'], others: 'keep' });
		expect(whole).toBe(false);
	});
});

describe('where a photo was taken', () => {
	const str = (s: string) => [...s].map((c) => c.charCodeAt(0));
	const be16 = (v: number) => [v >> 8, v & 0xff];
	const be32 = (v: number) => [(v >>> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff];
	const seg = (marker: number, payload: number[]) => [0xff, marker, ...be16(payload.length + 2), ...payload];
	/** The latitude is 24 bytes of 0x77, found nowhere else. */
	const PLACE = new Array(24).fill(0x77);
	const exif = (entries = 1) => [...str('Exif\0\0MM'), 0, 42, ...be32(8), ...be16(2), ...be16(0x0112), ...be16(3), ...be32(1), ...be16(6), 0, 0, ...be16(0x8825), ...be16(4), ...be32(1), ...be32(38), ...be32(0), ...be16(entries), ...be16(2), ...be16(5), ...be32(3), ...be32(56), ...be32(0), ...PLACE];
	const xmp = [...str('http://ns.adobe.com/xap/1.0/\0<GPSLatitude>'), ...PLACE];
	const scan = [0xff, 0xda, ...be16(4), 1, 2, 9, 9, 0xff, 0, 9, 9];
	const EOI = [0xff, 0xd9];
	const place = (b: Uint8Array) => b.includes(0x77);
	const chunk = (type: string, data: number[]) => [...be32(data.length), ...str(type), ...data, 0, 0, 0, 0];
	const PNG = [0x89, ...str('PNG\r\n\x1a\n')];

	for (const [what, bytes] of [
		['stray bytes between its parts', [0xff, 0xd8, ...seg(0xe0, str('JFIF\0')), 0, 0, 5, ...seg(0xe1, exif()), ...scan, ...EOI]],
		['a GPS block that says it runs past the end', [0xff, 0xd8, ...seg(0xe1, exif(9)), ...scan, ...EOI]],
		['its metadata between two scans', [0xff, 0xd8, ...scan, ...seg(0xe1, xmp), ...seg(0xe1, exif()), ...scan, ...EOI]],
		['a second photo after it, with its own', [0xff, 0xd8, ...scan, ...EOI, 0xff, 0xd8, ...seg(0xe1, exif()), ...seg(0xe1, xmp), ...scan, ...EOI]],
		['a clip after it, with its own', [0xff, 0xd8, ...scan, ...EOI, ...be32(20), ...str('ftypmp42'), 0, 0, 0, 0, ...str('mp42'), ...be32(12 + 24), 0xa9, ...str('xyz'), ...be16(24), ...be16(0x15c7), ...PLACE]],
	] as [string, number[]][])
		for (const level of ['location', 'all'] as const)
			it(`goes from a JPEG with ${what} (${level})`, () => {
				const file = new Uint8Array(bytes);
				expect(place(file)).toBe(true);
				const out = stripMetadata(file, 'image/jpeg', level);
				expect(place(out)).toBe(false);
				// The picture's own data is all there.
				expect([...out].join().split(scan.join())).toHaveLength([...file].join().split(scan.join()).length);
			});

	it('is looked for once, however many photos seem to follow', () => {
		// Each "photo" says it has thousands of entries, in the others' bytes.
		const one = [0xff, 0xe1, 0, 20, ...str('Exif\0\0MM'), 0, 42, ...be32(2)];
		const file = new Uint8Array([0xff, 0xd8, ...EOI, ...Array.from({ length: 150_000 }, () => one).flat()]);
		const from = performance.now();
		stripMetadata(file, 'image/jpeg', 'location');
		expect(performance.now() - from).toBeLessThan(3000);
	});
	it('goes from a PNG cut short after it', () => {
		const file = new Uint8Array([...PNG, ...chunk('IHDR', new Array(13).fill(1)), ...chunk('eXIf', exif().slice(6)), ...chunk('IDAT', new Array(40).fill(9)).slice(0, -20)]);
		const out = stripMetadata(file, 'image/png', 'location');
		expect(place(out)).toBe(false);
		expect(out.filter((v) => v === 9)).toHaveLength(file.filter((v) => v === 9).length);
	});
	it('goes from a PNG whose last part, cut short, is the metadata', () => {
		const file = new Uint8Array([...PNG, ...chunk('IHDR', new Array(13).fill(1)), ...chunk('IDAT', [9, 9]), ...chunk('eXIf', exif().slice(6)).slice(0, -6)]);
		expect(place(stripMetadata(file, 'image/png', 'location'))).toBe(false);
	});
});

describe('names', () => {
	it('show what they are: no marks that turn text round or can’t be seen', () => {
		for (const c of ['\u061c', '\u200b', '\u200e', '\u200f', '\u202e', '\u2066', '\u2028', '\ufeff', '\u0085', '\u0000']) {
			const name = `invoice${c}gpj.pdf`;
			expect(safeName(name, 'pdf'), escape(c)).toBe('invoicegpj.pdf');
			expect(decodeURIComponent(headersFor('application/pdf', name)['Content-Disposition']), escape(c)).toContain("UTF-8''invoicegpj.pdf");
		}
		// What letters and emoji are made of stays.
		expect(safeName('👩\u200d💻 می\u200cخواهم.png', 'png')).toBe('👩\u200d💻 می\u200cخواهم.png');
	});
	it('are never cut through a character, and can always be served', () => {
		const name = safeName(`${'a'.repeat(99)}😀.png`, 'png');
		expect(name).toBe(`${'a'.repeat(99)}.png`);
		expect(() => headersFor('image/png', 'a\ud83d.png')).not.toThrow();
		expect(headersFor('image/png', 'a\ud83d.png')['Content-Disposition']).toContain('a.png');
	});
	it('are at most 120 characters whatever the extension', () => {
		expect(safeName(`a.${'b'.repeat(5000)}`, null).length).toBeLessThanOrEqual(120);
		expect(safeName(`a.${'b'.repeat(5000)}`, 'png').length).toBeLessThanOrEqual(120);
	});
});
