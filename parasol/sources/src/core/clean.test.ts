// The hostile set: what a source might send to break or fool the app, and what the cleaner makes of it.
import { describe, expect, it } from 'vitest'
import { cleanItem, cleanPage, cleanRaw, ITEMS_MAX, linkHref, pictureHref, plainText, RAW_MAX, scrubbed, TEXT_MAX } from './clean'

describe('plainText', () => {
	it('strips tags, scripts and styles, and reads entities', () => {
		expect(plainText('<b>Jane</b> &amp; <i>Joe</i>')).toBe('Jane & Joe')
		expect(plainText('a<script>alert(1)</script>b<style>x{}</style>c')).toBe('a b c')
		expect(plainText('&#60;img src=x onerror=alert(1)&#62;')).toBe('‹img src=x onerror=alert(1)›')
		expect(plainText('&#x1F600; &nbsp;ok')).toBe('😀 ok')
	})
	it('reads megabytes of broken tags once', () => {
		const from = performance.now()
		for (const bit of ['<', '<script ', '<script></script', '<style>', '&', '<script></script '])
			plainText(bit.repeat(200_000))
		expect(performance.now() - from).toBeLessThan(3000)
	})
	it('removes control, zero-width and text-direction characters', () => {
		expect(plainText('invoice‮gpj.exe')).toBe('invoicegpj.exe')
		expect(plainText('a​b⁦c⁩﻿\u0007d')).toBe('abcd')
	})
	it('tidies spaces onto one line and caps the length', () => {
		expect(plainText('  a \n\t b  ')).toBe('a b')
		const long = plainText('x'.repeat(10_000))
		expect(long.length).toBe(TEXT_MAX.title)
		expect(long.endsWith('…')).toBe(true)
	})
	it('takes only text and numbers', () => {
		expect(plainText({ toString: () => '<b>x</b>' })).toBe('')
		expect(plainText(42)).toBe('42')
		expect(plainText(null)).toBe('')
	})
})

describe('links and pictures', () => {
	it.each([
		['javascript:alert(1)'],
		[' JaVaScRiPt:alert(1)'],
		['data:text/html,<script>alert(1)</script>'],
		['data:image/svg+xml,<svg onload=alert(1)>'],
		['file:///etc/passwd'],
		['vbscript:x'],
		['/relative/path'],
		['//example.com/x'],
		['https://user:pass@example.com/'],
		['https://exa‮mple.com/'],
		['https://example.com/' + 'a'.repeat(5000)],
	])('gives none for %s', (bad) => {
		expect(linkHref(bad)).toBeUndefined()
		expect(pictureHref(bad)).toBeUndefined()
	})
	it('asks http over https', () => {
		expect(linkHref('http://example.com/a?b=1')).toBe('https://example.com/a?b=1')
	})
	it('lets the app’s own pictures be data: addresses, and nobody else’s', () => {
		const svg = 'data:image/svg+xml,%3Csvg%3E%3C/svg%3E'
		expect(pictureHref(svg, { own: true })).toBe(svg)
		expect(pictureHref(svg)).toBeUndefined()
		expect(pictureHref('data:text/html,x', { own: true })).toBeUndefined()
	})
})

describe('cleanItem', () => {
	it('keeps the shape and drops everything else', () => {
		const item = cleanItem({
			key: 'k1',
			title: '<img src=x onerror=alert(1)>Lighthouse',
			subtitle: 'by <a href="javascript:alert(1)">Jane</a>',
			image: 'javascript:alert(1)',
			thumb: 'http://upload.example/t.jpg',
			page: 'javascript:alert(1)',
			credit: { text: '<b>Jane</b>', url: 'data:text/html,x', license: 'CC BY', licenseUrl: 'https://cc/by' },
			file: { width: 100, height: -5, type: 'image/jpeg"><script>', size: 'big' },
			onclick: 'alert(1)',
			html: '<script>alert(1)</script>',
		})
		expect(item).toEqual({
			key: 'k1',
			title: 'Lighthouse',
			subtitle: 'by Jane',
			thumb: 'https://upload.example/t.jpg',
			credit: { text: 'Jane', license: 'CC BY', licenseUrl: 'https://cc/by' },
			file: { width: 100 },
		})
	})
	it('drops an item with no key or title, or that isn’t an object', () => {
		expect(cleanItem({ key: 'a', title: '<script></script>' })).toBeNull()
		expect(cleanItem({ title: 'x' })).toBeNull()
		expect(cleanItem('x')).toBeNull()
		expect(cleanItem([{ key: 'a', title: 'b' }])).toBeNull()
	})
	it('refuses prototype keys anywhere', () => {
		const hostile = JSON.parse('{"key":"a","title":"b","pictures":{"__proto__":{"thumb":"https://x/t","image":"https://x/i"},"big":{"thumb":"https://x/t","image":"https://x/i"}},"raw":{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"ok":1}}')
		const item = cleanItem(hostile)!
		expect(Object.keys(item.pictures!)).toEqual(['big'])
		expect(item.raw).toEqual({ ok: 1 })
		expect(({} as Record<string, unknown>).polluted).toBeUndefined()
	})
})

describe('cleanRaw', () => {
	it('keeps plain JSON, drops what isn’t, and stops at depth 8', () => {
		expect(cleanRaw({ a: [1, 'b', true, null, NaN], f: () => 1 })).toEqual({ a: [1, 'b', true, null, null] })
		let deep: Record<string, unknown> = { end: 1 }
		for (let i = 0; i < 20; i++) deep = { d: deep }
		expect(JSON.stringify(cleanRaw(deep)).includes('end')).toBe(false)
	})
	it('drops raw data that is too big', () => {
		expect(cleanRaw({ s: 'x'.repeat(RAW_MAX) })).toBeUndefined()
	})
})

describe('cleanPage', () => {
	it('cleans each item, drops the bad ones, and caps the count', () => {
		const items = Array.from({ length: ITEMS_MAX + 50 }, (_, i) => ({ key: String(i), title: `t${i}` }))
		const page = cleanPage({ items: [{ key: 'bad' }, ...items], more: 'yes', total: -1 })
		expect(page.items.length).toBe(ITEMS_MAX - 1)
		expect(page.more).toBe(false)
		expect(page.total).toBeUndefined()
		expect(cleanPage(null)).toEqual({ items: [], more: false })
	})
})

describe('scrubbed', () => {
	it('blanks keys in an address', () => {
		expect(scrubbed('https://api.x/s?q=cat&api_key=SECRET&token=T')).toBe('https://api.x/s?q=cat&api_key=%E2%80%A6&token=%E2%80%A6')
		expect(scrubbed('https://api.x/s?k=SECRET', ['k'])).not.toContain('SECRET')
	})
})
