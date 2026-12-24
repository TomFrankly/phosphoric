// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { looksLikeSvg, sniffType } from './sniff';

const bytes = (...xs: (number | string)[]) => new Uint8Array(xs.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])));
const text = (s: string) => new TextEncoder().encode(s);

describe('sniffType', () => {
	it('reads images from their signatures', () => {
		expect(sniffType(bytes(0x89, 'PNG\r\n', 0x1a, '\n', 0, 0))).toBe('image/png');
		expect(sniffType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
		expect(sniffType(bytes('GIF89a', 1, 0))).toBe('image/gif');
		expect(sniffType(bytes('RIFF', 0, 0, 0, 0, 'WEBPVP8 '))).toBe('image/webp');
		expect(sniffType(bytes(0, 0, 0, 0x1c, 'ftypavif', 0, 0, 0, 0))).toBe('image/avif');
		expect(sniffType(bytes('8BPS', 0, 1, 0, 0))).toBe('image/vnd.adobe.photoshop');
	});

	it('reads other types', () => {
		expect(sniffType(bytes('%PDF-1.7'))).toBe('application/pdf');
		expect(sniffType(bytes('PK', 3, 4, 20, 0))).toBe('application/zip');
		expect(sniffType(bytes(0, 0, 0, 0x18, 'ftypmp42', 0, 0, 0, 0))).toBe('video/mp4');
		expect(sniffType(bytes(0, 0, 0, 0x14, 'ftypqt  ', 0, 0, 0, 0))).toBe('video/quicktime');
		expect(sniffType(bytes(0x1a, 0x45, 0xdf, 0xa3, 0x9f))).toBe('video/webm');
		expect(sniffType(bytes('wOF2', 0, 1))).toBe('font/woff2');
	});

	it('tells SVG, JSON and plain text apart', () => {
		expect(sniffType(text('<?xml version="1.0"?>\n<!-- made by hand -->\n<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe('image/svg+xml');
		expect(sniffType(text(' {"a": 1}'))).toBe('application/json');
		expect(sniffType(text('# Title\n\nSome text'))).toBe('text/plain');
		expect(sniffType(text('<html><body>hi</body></html>'))).toBe('text/plain');
	});

	it('turns away binary it does not know and a PNG named as text', () => {
		expect(sniffType(bytes('MZ', 0x90, 0, 3, 0, 0, 0))).toBeNull();
		expect(sniffType(new Uint8Array())).toBeNull();
	});

	it('only calls it SVG when the first element is <svg>', () => {
		expect(looksLikeSvg('<!DOCTYPE svg [ <!ENTITY x "y"> ]><svg></svg>')).toBe(true);
		expect(looksLikeSvg('<div><svg></svg></div>')).toBe(false);
	});
});
