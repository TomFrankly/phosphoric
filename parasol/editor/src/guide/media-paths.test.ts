// The guide's `mediaPaths`: only pictures from other sites go through the app's route, and each comes back as it was.
import { describe, expect, it } from 'vitest';
import { mediaPaths } from './media-paths';

const REMOTE = ['https://example.com/a.png', 'http://example.com/a.png', 'https://example.com/a%20b.png?x=1&y=a+b%20c#top', 'https://example.com/%C3%A9.png?url=https%3A%2F%2Fa.test%2F', 'https://example.com:8443/'];
const OWN = [`${location.origin}/a.png`, '/api/media/a.png', 'attachments/a.png', 'data:image/png;base64,AA==', 'blob:https://example.com/1', 'https://', ''];

describe('mediaPaths, as the guide has it', () => {
	it('loads a picture from another site through the route, and stores it by its own address', () => {
		for (const src of REMOTE) {
			const url = mediaPaths.url(src);
			expect(url).toBe(`/api/picture?url=${encodeURIComponent(src)}`);
			expect(mediaPaths.path(url)).toBe(src);
			// A copied picture carries the whole address.
			expect(mediaPaths.path(new URL(url, location.href).href)).toBe(src);
		}
	});
	it('knows a web address however it’s written', () => {
		for (const [src, stored] of [
			['//example.com/a.png', `${location.protocol}//example.com/a.png`],
			[' HTTPS://Example.com/a b.png', 'https://example.com/a%20b.png'],
			['/\\example.com/a.png', `${location.protocol}//example.com/a.png`],
		]) {
			expect(mediaPaths.url(src)).toBe(`/api/picture?url=${encodeURIComponent(stored)}`);
			expect(mediaPaths.path(mediaPaths.url(src))).toBe(stored);
		}
	});
	it('leaves the app’s own files, data and blob addresses and clips alone, both ways', () => {
		for (const src of [...OWN, 'https://example.com/a.mp4']) {
			expect(mediaPaths.url(src)).toBe(src);
			expect(mediaPaths.path(src)).toBe(src);
		}
	});
	it('takes only a web address back out of the route', () => {
		expect(mediaPaths.path('/api/picture?url=javascript:x()')).toBe('/api/picture?url=javascript:x()');
		expect(mediaPaths.path('https://example.com/api/picture?url=https://a.test/')).toBe('https://example.com/api/picture?url=https://a.test/');
	});
});
