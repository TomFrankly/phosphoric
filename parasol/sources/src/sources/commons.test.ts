import { describe, expect, it, vi } from 'vitest'
import { commons, commonsFileTitle, commonsItems, commonsUrl, thumbAt } from './commons'
import { textQuery } from '../core'

const reply = {
	query: {
		pages: [
			{ title: 'File:B.svg', index: 1, imageinfo: [{ url: 'https://u/B.svg', width: 10, height: 10, mime: 'image/svg+xml' }] },
			{
				title: 'File:Lindesnes_fyr.jpg',
				index: 0,
				imageinfo: [
					{
						url: 'https://upload/full.jpg',
						thumburl: 'https://upload/thumb/a/ab/Lindesnes_fyr.jpg/1920px-Lindesnes_fyr.jpg',
						descriptionurl: 'https://commons.wikimedia.org/wiki/File:Lindesnes_fyr.jpg',
						width: 4000,
						height: 3000,
						size: 123456,
						mime: 'image/jpeg',
						extmetadata: { Artist: { value: '<a href="x">Jane &amp; Joe</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' }, LicenseUrl: { value: 'https://cc/by-sa' } },
					},
				],
			},
		],
	},
}

describe('Commons', () => {
	it('turns a reply into items with credits, in search order, skipping what a browser can’t show', () => {
		const [p, ...rest] = commonsItems(reply)
		expect(rest).toEqual([])
		expect(p.key).toBe('File:Lindesnes_fyr.jpg')
		expect(p.title).toBe('Lindesnes fyr')
		expect(p.thumb).toBe('https://upload/thumb/a/ab/Lindesnes_fyr.jpg/500px-Lindesnes_fyr.jpg')
		expect(p.credit).toEqual({ text: 'Jane & Joe', url: 'https://commons.wikimedia.org/wiki/File:Lindesnes_fyr.jpg', license: 'CC BY-SA 4.0', licenseUrl: 'https://cc/by-sa' })
		expect(p.file).toEqual({ width: 4000, height: 3000, type: 'image/jpeg', size: 123456 })
	})
	it('builds search and featured addresses', () => {
		expect(commonsUrl('light house')).toContain('gsrsearch=light%20house%20filetype%3Abitmap')
		expect(commonsUrl('')).toContain('Featured_pictures_on_Wikimedia_Commons')
		expect(commonsUrl('x')).toContain('origin=*')
	})
	it('reads a file page address', () => {
		expect(commonsFileTitle('https://commons.wikimedia.org/wiki/File:Lindesnes%20fyr.jpg#x')).toBe('File:Lindesnes_fyr.jpg')
		expect(commonsFileTitle('https://example.com/File:x.jpg')).toBeNull()
		expect(commonsFileTitle('https://commons.wikimedia.org/wiki/File:100%.jpg')).toBeNull()
	})
	it('keeps thumbnails it can’t resize', () => {
		expect(thumbAt('https://u/plain.jpg', 500)).toBe('https://u/plain.jpg')
	})
	it('searches through the core: its own host, no cookies, results cleaned', async () => {
		const f = vi.fn(async () => new Response(JSON.stringify(reply)))
		vi.stubGlobal('fetch', f)
		const page = await commons.search(textQuery('lighthouse'), 0)
		vi.unstubAllGlobals()
		expect(page.items.map((i) => i.title)).toEqual(['Lindesnes fyr'])
		const [u, init] = f.mock.calls[0] as unknown as [URL, RequestInit]
		expect(u.hostname).toBe('commons.wikimedia.org')
		expect(init.credentials).toBe('omit')
	})
	it('pages a search by offset while Commons says there is more', async () => {
		const f = vi.fn(async () => new Response(JSON.stringify({ ...reply, continue: { gsroffset: 80 } })))
		vi.stubGlobal('fetch', f)
		const page = await commons.search(textQuery('lighthouse'), 1)
		vi.unstubAllGlobals()
		expect(page.more).toBe(true)
		expect(String((f.mock.calls[0] as unknown as [URL])[0])).toContain('gsroffset=40')
		expect(commonsUrl('', 0)).not.toContain('gsroffset')
	})
})
