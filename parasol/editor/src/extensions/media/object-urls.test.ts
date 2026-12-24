// Shared, counted object URLs for pictures kept as files.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { holdObjectUrl, objectUrlCount, releaseObjectUrl, RELEASE_GRACE_MS } from './object-urls';

describe('object URLs', () => {
	let made = 0;
	const revoked: string[] = [];
	beforeEach(() => {
		// Not setImmediate: jsdom's FileReader, which reads the file's bytes, runs on it.
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
		made = 0;
		revoked.length = 0;
		URL.createObjectURL = () => `blob:test/${++made}`;
		URL.revokeObjectURL = (url: string) => void revoked.push(url);
	});
	afterEach(() => vi.useRealTimers());
	const blob = () => Promise.resolve(new Blob(['x']));

	it('one URL for every view of the same picture', async () => {
		const a = await holdObjectUrl('p1', blob);
		const b = await holdObjectUrl('p1', blob);
		expect(a).toBe(b);
		expect(made).toBe(1);
		expect(objectUrlCount('p1')).toBe(2);
		releaseObjectUrl('p1');
		releaseObjectUrl('p1');
		await vi.advanceTimersByTimeAsync(RELEASE_GRACE_MS + 1);
	});

	it('revoked only after the last view lets go and the grace period passes', async () => {
		const url = await holdObjectUrl('p2', blob);
		releaseObjectUrl('p2');
		await vi.advanceTimersByTimeAsync(RELEASE_GRACE_MS - 1);
		expect(revoked).toEqual([]);
		await vi.advanceTimersByTimeAsync(2);
		expect(revoked).toEqual([url]);
	});

	it('a view that comes back within the grace period reuses the URL', async () => {
		const url = await holdObjectUrl('p3', blob);
		releaseObjectUrl('p3');
		await vi.advanceTimersByTimeAsync(RELEASE_GRACE_MS / 2);
		expect(await holdObjectUrl('p3', blob)).toBe(url);
		await vi.advanceTimersByTimeAsync(RELEASE_GRACE_MS * 2);
		expect(revoked).toEqual([]);
		expect(made).toBe(1);
		releaseObjectUrl('p3');
		await vi.advanceTimersByTimeAsync(RELEASE_GRACE_MS + 1);
		expect(revoked).toEqual([url]);
	});
});

describe('object URLs of an app’s files', () => {
	const given: Blob[] = [];
	beforeEach(() => {
		given.length = 0;
		URL.createObjectURL = (b: Blob | MediaSource) => {
			given.push(b as Blob);
			return `blob:test/shown-${given.length}`;
		};
	});
	/** A blob's text; jsdom's Blob has no `text()`. */
	const textOf = (blob: Blob) =>
		new Promise<string>((resolve) => {
			const r = new FileReader();
			r.onload = () => resolve(r.result as string);
			r.readAsText(blob);
		});

	it('makes a page named as a picture text, never a page, even opened on its own', async () => {
		await holdObjectUrl('attachments/photo.png', () => Promise.resolve(new Blob(['<!doctype html><script>parent.ran = 1</script>'], { type: 'text/html' })));
		expect(given[0].type).toBe('text/plain;charset=utf-8');
		releaseObjectUrl('attachments/photo.png', 0);
	});

	it('cleans an SVG before it has a URL', async () => {
		await holdObjectUrl('attachments/d.svg', () => Promise.resolve(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" onload="parent.ran=1"><script>parent.ran=1</script><rect/></svg>'], { type: 'image/svg+xml' })));
		expect(given[0].type).toBe('image/svg+xml');
		expect(await textOf(given[0])).not.toMatch(/script|onload/);
		releaseObjectUrl('attachments/d.svg', 0);
	});

	it('keeps a picture its real type, whatever it was given as', async () => {
		const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
		await holdObjectUrl('attachments/a.png', () => Promise.resolve(new Blob([png], { type: 'text/html' })));
		expect(given[0].type).toBe('image/png');
		releaseObjectUrl('attachments/a.png', 0);
	});
});
