import { describe, expect, it } from 'vitest';
import { INLINE_PICTURE_MAX_BYTES, pictureDataUrl } from './inline';

const bytes = (...xs: (number | string)[]) => new Uint8Array(xs.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])));
const PNG = bytes(0x89, 'PNG\r\n', 0x1a, '\n', 0, 0, 0, 0x0d, 'IHDR');
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 'JFIF', 0);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" onload="parent.ran=1"><script>parent.ran=1</script></svg>';
const PAGE = '<!doctype html><title>Invoice</title><script>parent.ran = 1</script>';

describe('pictureDataUrl', () => {
	it('makes a data URL of a raster picture, typed by its bytes', async () => {
		const url = await pictureDataUrl(new Blob([PNG], { type: 'image/png' }));
		expect(url).toBe(`data:image/png;base64,${btoa(String.fromCharCode(...PNG))}`);
		// A JPEG that came typed as a PNG is a JPEG.
		expect(await pictureDataUrl(new File([JPEG], 'photo.png', { type: 'image/png' }))).toMatch(/^data:image\/jpeg;base64,/);
	});

	it('never of an SVG, however it is named or typed', async () => {
		for (const [name, type] of [['logo.svg', 'image/svg+xml'], ['logo.png', 'image/png'], ['logo', '']]) expect(await pictureDataUrl(new File([SVG], name, { type })), name).toBeNull();
	});

	it('never of a file that claims to be a picture but isn’t (a page named .png)', async () => {
		expect(await pictureDataUrl(new File([PAGE], 'photo.png', { type: 'image/png' }))).toBeNull();
		expect(await pictureDataUrl(new File([bytes('PK', 3, 4, 0, 0)], 'photo.jpg', { type: 'image/jpeg' }))).toBeNull();
		expect(await pictureDataUrl(new Blob([]))).toBeNull();
	});

	it('only up to the cap: 1 MB by default, or the one given', async () => {
		const big = new Uint8Array(INLINE_PICTURE_MAX_BYTES + 1);
		big.set(PNG);
		expect(await pictureDataUrl(new Blob([big]))).toBeNull();
		expect(await pictureDataUrl(new Blob([big]), big.length)).toMatch(/^data:image\/png;base64,/);
		expect(await pictureDataUrl(new Blob([PNG]), PNG.length - 1)).toBeNull();
	});
});
