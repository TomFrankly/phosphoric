// Opening an image large asks for it as the image on the page does: with its referrer policy.
import { expect, it, vi } from 'vitest'
import { openLightbox } from './lightbox'

it('keeps the image’s referrer policy', async () => {
	const asked: string[] = []
	vi.stubGlobal('Image', class {
		decoding = ''
		referrerPolicy = ''
		set src(_: string) {
			asked.push(this.referrerPolicy)
		}
	})
	const img = document.body.appendChild(document.createElement('img'))
	img.referrerPolicy = 'no-referrer'
	img.src = 'https://pictures.test/a.png'
	openLightbox(img)
	expect(asked).toEqual(['no-referrer'])
	vi.unstubAllGlobals()
})
