// @vitest-environment node
// Node, as a server or a Worker runs it: no DOM, no window.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { headersFor, INERT_TYPES, isInert } from './headers';
import * as sniff from './sniff';

describe('headersFor', () => {
	it('serves a picture in place, never sniffed, in a sandbox', () => {
		expect(headersFor('image/png')).toEqual({
			'Content-Type': 'image/png',
			'X-Content-Type-Options': 'nosniff',
			'Content-Disposition': 'inline',
			'Content-Security-Policy': 'sandbox',
		});
		expect(headersFor('image/svg+xml')).toMatchObject({ 'Content-Disposition': 'inline', 'Content-Security-Policy': 'sandbox' });
	});

	it('serves text as UTF-8 text in a sandbox', () => {
		expect(headersFor('text/plain')).toMatchObject({ 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': 'inline', 'Content-Security-Policy': 'sandbox' });
	});

	it('makes anything that could run as a page a sandboxed download', () => {
		for (const type of ['text/html', 'TEXT/HTML; charset=utf-8', 'application/xhtml+xml', 'text/xml', 'application/xml', 'application/javascript', 'application/json', 'image/heic', 'application/zip', 'application/x-msdownload']) {
			const h = headersFor(type);
			expect(h['Content-Disposition'], type).toBe('attachment');
			expect(h['Content-Security-Policy'], type).toBe('sandbox');
			expect(h['X-Content-Type-Options'], type).toBe('nosniff');
		}
	});

	it('makes bytes of no known type a download', () => {
		for (const type of [null, undefined, '', 'application/octet-stream']) {
			expect(headersFor(type)).toMatchObject({ 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment', 'Content-Security-Policy': 'sandbox' });
		}
	});

	it('leaves the sandbox off a PDF only, so the browser’s viewer opens it', () => {
		const h = headersFor('application/pdf');
		expect(h).toMatchObject({ 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff' });
		expect(h['Content-Security-Policy']).toBeUndefined();
	});

	it('names a download safely', () => {
		expect(headersFor('text/html', 'Invoice "final".html')['Content-Disposition']).toBe(`attachment; filename="Invoice final.html"; filename*=UTF-8''Invoice%20final.html`);
		expect(headersFor('image/png', 'a\r\nSet-Cookie: x=1/../b.png')['Content-Disposition']).not.toMatch(/[\r\n/]/);
		expect(headersFor('image/png', 'Café.png')['Content-Disposition']).toBe(`inline; filename="Caf_.png"; filename*=UTF-8''Caf%C3%A9.png`);
	});

	it('calls inert only what INERT_TYPES lists', () => {
		for (const t of INERT_TYPES) expect(isInert(t)).toBe(true);
		expect(isInert('text/plain')).toBe(true);
		expect(isInert('text/html')).toBe(false);
		expect(isInert('image/svg+xml;charset=utf-8')).toBe(true);
	});
});

describe('@parasolui/uploads/sniff', () => {
	const here = dirname(fileURLToPath(import.meta.url));

	/** Every module the file imports, statically or not, followed through the package's own files. */
	function graph(file: string, seen = new Set<string>()): Set<string> {
		if (seen.has(file)) return seen;
		seen.add(file);
		const text = readFileSync(file, 'utf8');
		for (const m of text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)) {
			const spec = m[1];
			if (spec.startsWith('.')) graph(resolve(dirname(file), `${spec.replace(/\.ts$/, '')}.ts`), seen);
			else seen.add(spec);
		}
		return seen;
	}

	it('imports no DOMPurify and no SVG cleaning, so it runs in a Worker', () => {
		const all = [...graph(resolve(here, 'sniff.ts'))];
		expect(all.some((m) => /dompurify/i.test(m))).toBe(false);
		expect(all.some((m) => m.endsWith('/svg.ts') || m.endsWith('/show.ts') || m.endsWith('/take.ts'))).toBe(false);
	});

	it('is the package export, and works with no DOM', () => {
		const pkg = JSON.parse(readFileSync(resolve(here, '../package.json'), 'utf8'));
		expect(pkg.exports['./sniff']).toBe('./src/sniff.ts');
		expect(pkg.exports['./svg']).toBe('./src/svg.ts');
		expect(typeof (globalThis as { window?: unknown }).window).toBe('undefined');
		expect(sniff.sniffType(new TextEncoder().encode('<!doctype html><script></script>'))).toBe('text/plain');
		expect(sniff.headersFor('text/html')['Content-Disposition']).toBe('attachment');
	});
});
