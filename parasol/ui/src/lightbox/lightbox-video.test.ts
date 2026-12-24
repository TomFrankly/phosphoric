// A clip in the lightbox (`video`): its poster zooms from the card, then the clip plays with the
// browser's controls; zoom and the picture's tools are off; closing stops it and lets go of the file.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMediaLightbox, openLightbox } from './lightbox'

class FakeImage {
	naturalWidth = 640
	naturalHeight = 480
	decoding = ''
	referrerPolicy = ''
	onload: (() => void) | null = null
	onerror: (() => void) | null = null
	set src(_: string) {
		queueMicrotask(() => this.onload?.())
	}
}
const flush = () => new Promise((r) => setTimeout(r, 0))

beforeEach(() => {
	vi.stubGlobal('Image', FakeImage)
	vi.spyOn(window, 'matchMedia').mockImplementation(() => ({ matches: true }) as MediaQueryList)
	vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => setTimeout(() => cb(0), 0) as unknown as number)
	vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
	vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
})
afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
	document.body.innerHTML = ''
})

describe('a clip in the lightbox', () => {
	it('plays the clip over its poster, without the picture tools', async () => {
		const host = document.body.appendChild(document.createElement('div'))
		const lb = createMediaLightbox(document, host)
		lb.open({ src: '/p.jpg', video: '/c.mp4', alt: 'Clip 1' })
		await flush()
		await flush()
		const root = host.querySelector('.media-lightbox')!
		const v = root.querySelector('video')!
		expect(v.getAttribute('src')).toBe('/c.mp4')
		expect(v.getAttribute('poster')).toBe('/p.jpg')
		expect(v.controls).toBe(true)
		expect(v.autoplay).toBe(true)
		expect(v.getAttribute('aria-label')).toBe('Clip 1')
		expect(root.classList.contains('is-video')).toBe(true)
		lb.close(true)
		expect(root.querySelector('video')).toBeNull()
		expect(root.classList.contains('is-video')).toBe(false)
		expect(v.hasAttribute('src')).toBe(false)
	})

	it('opens a picture as before', async () => {
		const host = document.body.appendChild(document.createElement('div'))
		const lb = createMediaLightbox(document, host)
		lb.open({ src: '/p.jpg' })
		await flush()
		await flush()
		expect(host.querySelector('video')).toBeNull()
		expect(host.querySelector('.media-lightbox')!.classList.contains('is-video')).toBe(false)
	})

	it('opens from a thumbnail what it names: the full picture, or the clip', async () => {
		const img = document.body.appendChild(document.createElement('img'))
		img.src = 'http://localhost/t.jpg'
		img.dataset.lightboxSrc = 'http://localhost/p.jpg'
		img.dataset.lightboxVideo = 'http://localhost/c.mp4'
		openLightbox(img)
		await flush()
		await flush()
		const v = document.querySelector('.media-lightbox video')!
		expect(v.getAttribute('src')).toBe('http://localhost/c.mp4')
		expect(v.getAttribute('poster')).toBe('http://localhost/p.jpg')
	})
})
