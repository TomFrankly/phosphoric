// A picture's Copy and Download read its bytes as showFile does: a file that isn't a picture is
// never made into an object URL that could open as a page, an SVG is cleaned first, and a picture
// that can't be read opens in a tab only when it's on another site.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { copyPicture, downloadPicture, setPictureHost } from './actions'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
let made: Blob[] = []
let opened: string[] = []

beforeEach(() => {
	made = []
	opened = []
	URL.createObjectURL = vi.fn((b: Blob) => (made.push(b), 'blob:test/1'))
	URL.revokeObjectURL = vi.fn()
	vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
	vi.spyOn(window, 'open').mockImplementation((u) => (opened.push(String(u)), null))
})
afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})
// jsdom's Blob has no text(): read it as the browser would.
const textOf = (b: Blob) => new Promise<string>((done) => {
	const r = new FileReader()
	r.onload = () => done(String(r.result))
	r.readAsText(b)
})
const serve = (body: BlobPart, type: string, ok = true) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body as BodyInit, { status: ok ? 200 : 404, headers: { 'content-type': type } })))

describe('downloadPicture', () => {
	it('saves a picture typed by its bytes', async () => {
		serve(PNG, 'application/octet-stream')
		expect(await downloadPicture({ src: 'https://example.com/cat', title: 'A cat' })).toBe(true)
		expect(made[0].type).toBe('image/png')
	})

	it('saves an HTML file sent as a picture as text, never as a page', async () => {
		serve('<!doctype html><html><script>alert(1)</script></html>', 'image/png')
		expect(await downloadPicture({ src: 'blob:http://localhost/x', title: 'evil' })).toBe(true)
		expect(made[0].type).toBe('text/plain;charset=utf-8')
	})

	it('cleans an SVG before saving it', async () => {
		serve('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="1" height="1"/></svg>', 'image/svg+xml')
		await downloadPicture({ src: 'media/a.svg', title: 'a' })
		expect(made[0].type).toBe('image/svg+xml')
		expect(await textOf(made[0])).not.toContain('<script')
	})

	it('when it can’t be read, opens only a web address on another site', async () => {
		serve('', 'text/plain', false)
		expect(await downloadPicture({ src: 'https://elsewhere.example/a.png' })).toBe(true)
		expect(await downloadPicture({ src: `${location.origin}/media/a.html` })).toBe(false)
		expect(await downloadPicture({ src: 'blob:http://localhost/x' })).toBe(false)
		expect(opened).toEqual(['https://elsewhere.example/a.png'])
	})
})

describe('copyPicture', () => {
	it('copies nothing that isn’t a picture', async () => {
		let wrote: Promise<Blob> | undefined
		vi.stubGlobal('ClipboardItem', class {
			constructor(items: Record<string, Promise<Blob>>) {
				wrote = items['image/png']
			}
		})
		Object.defineProperty(navigator, 'clipboard', { value: { write: vi.fn(async () => void (await wrote)) }, configurable: true })
		serve('<html><script>alert(1)</script></html>', 'image/png')
		expect(await copyPicture({ src: 'media/x.png' })).toBe(false)
		serve(PNG, 'image/png')
		expect(await copyPicture({ src: 'media/x.png' })).toBe(true)
	})
})

describe('setPictureHost', () => {
	afterEach(() => setPictureHost(null))

	it('gives Copy and Download to the shell, and gives them back', async () => {
		const copy = vi.fn(async (_: Blob) => true)
		const share = vi.fn(async (_: Blob, __: string) => true)
		setPictureHost({ copy, share })
		serve(PNG, 'image/png')
		expect(await copyPicture({ src: 'https://example.com/cat.png' })).toBe(true)
		expect(copy.mock.calls[0][0].type).toBe('image/png')
		expect(await downloadPicture({ src: 'https://example.com/cat.png', title: 'A cat' })).toBe(true)
		expect(share.mock.calls[0][1]).toBe('cat.png')
		expect(made).toEqual([])
		setPictureHost(null)
		await downloadPicture({ src: 'https://example.com/cat.png', title: 'A cat' })
		expect(share).toHaveBeenCalledTimes(1)
		expect(made).toHaveLength(1)
	})

	it('never hands a file that isn’t a picture to the shell’s clipboard', async () => {
		const copy = vi.fn(async (_: Blob) => true)
		setPictureHost({ copy, share: async () => true })
		serve('<!doctype html><html></html>', 'image/png')
		expect(await copyPicture({ src: 'https://example.com/cat.png' })).toBe(false)
		expect(copy).not.toHaveBeenCalled()
	})
})
