import { describe, expect, it } from 'vitest'
import { clipLength, coverSizes, frameStyle, srcsetOf, infoRows, isClip, pictureOf, sameFrame, stillOf, formatBytes, typeLabel, fileName } from './picture'
import { listSource, setSources } from '@parasolui/sources'
import { browsePictures, pictureFromLink, pictureItem, pictureSources, searchPictures, toPicture } from './sources'

describe('pictureOf', () => {
	it('takes a URL or a Picture, and nothing else', () => {
		expect(pictureOf('https://x/a.jpg')).toEqual({ src: 'https://x/a.jpg' })
		expect(pictureOf({ src: 'https://x/a.jpg', zoom: 2 })).toEqual({ src: 'https://x/a.jpg', zoom: 2 })
		expect(pictureOf('')).toBeNull()
		expect(pictureOf({ src: '' })).toBeNull()
		expect(pictureOf(42)).toBeNull()
		expect(pictureOf(null)).toBeNull()
	})
})

describe('frameStyle', () => {
	it('centres by default and leaves out the zoom at 1', () => {
		expect(frameStyle(null)).toBe('object-fit: cover; object-position: 50.00% 50.00%;')
	})
	it('puts the focal point at the same place in the frame and zooms about it', () => {
		const s = frameStyle({ focus: [0.8, 0.25], zoom: 2 })
		expect(s).toContain('object-position: 80.00% 25.00%')
		expect(s).toContain('transform: scale(2.000)')
		expect(s).toContain('transform-origin: 80.00% 25.00%')
	})
	it('keeps the point and zoom in range', () => {
		const s = frameStyle({ focus: [-1, 3], zoom: 99 })
		expect(s).toContain('object-position: 0.00% 100.00%')
		expect(s).toContain('scale(5.000)')
	})
	it('compares framings with their defaults', () => {
		expect(sameFrame({}, { focus: [0.5, 0.5], zoom: 1 })).toBe(true)
		expect(sameFrame({ zoom: 1.2 }, {})).toBe(false)
	})
})

describe('infoRows', () => {
	it('lists what is known, in order, and fills the size from the loaded picture', () => {
		const rows = infoRows(
			{ src: 'https://upload.wikimedia.org/a/Lindesnes_fyr.jpg', credit: { text: 'Jane', license: 'CC BY 4.0' }, source: 'Wikimedia Commons', page: 'https://commons/p', type: 'image/jpeg', size: 2_500_000 },
			{ width: 800, height: 600 },
		)
		expect(rows.map((r) => r.label)).toEqual(['Name', 'Author', 'License', 'Source', 'Dimensions', 'Type', 'Size', 'Address'])
		expect(rows[0].value).toBe('Lindesnes_fyr.jpg')
		expect(rows.find((r) => r.label === 'Dimensions')?.value).toBe('800 × 600')
		expect(rows.find((r) => r.label === 'Size')?.value).toBe('2.5 MB')
		expect(rows.find((r) => r.label === 'Source')?.href).toBe('https://commons/p')
	})
	it('leaves out an address that is only data', () => {
		expect(infoRows({ src: 'data:image/png;base64,AAAA' })).toEqual([])
	})
	it('formats', () => {
		expect(formatBytes(2048)).toBe('2 KB')
		expect(formatBytes(15)).toBe('15 bytes')
		expect(typeLabel('image/jpeg')).toBe('JPEG')
		expect(typeLabel('image/svg+xml')).toBe('SVG')
		expect(fileName('https://x/a%20b.png?x=1')).toBe('a b.png')
	})
})

// Commons and listSource are tested in @parasolui/sources; here, only how their items become pictures.
describe('pictures from sources', () => {
	const svg = 'data:image/svg+xml,%3Csvg%3E%3C/svg%3E'
	const samples = listSource({ id: 'x', name: 'Samples', icon: 'lucide:image', items: [pictureItem({ src: svg, title: 'Dunes', width: 10, height: 5, type: 'image/svg+xml' }), pictureItem({ src: 'https://x/h.jpg', title: 'Harbor', credit: { text: 'Ann' } })] })
	it('turns items into pictures, naming the source', async () => {
		const [dunes, harbour] = await searchPictures(samples, '')
		expect(dunes).toMatchObject({ src: svg, title: 'Dunes', source: 'Samples', width: 10, height: 5, type: 'image/svg+xml' })
		expect(harbour.credit).toEqual({ text: 'Ann' })
		expect((await searchPictures(samples, 'ann')).map((p) => p.title)).toEqual(['Harbor'])
	})
	it('skips items with no picture', () => {
		expect(toPicture({ key: 'a', title: 'A' })).toBeNull()
	})
	it('takes the app’s picture sources, else Gradients and Commons', () => {
		expect(pictureSources().map((s) => s.id)).toEqual(['gradients', 'commons'])
		setSources([samples])
		expect(pictureSources().map((s) => s.id)).toEqual(['x'])
		setSources([])
	})
	it('reads a pasted address, refusing anything that isn’t https', async () => {
		expect(await pictureFromLink(' https://x/a.jpg ')).toEqual({ src: 'https://x/a.jpg' })
		await expect(pictureFromLink('http://x/a.jpg')).rejects.toThrow('https://')
		await expect(pictureFromLink('javascript:alert(1)')).rejects.toThrow('https://')
		await expect(pictureFromLink('https://user:pw@x/a.jpg')).rejects.toThrow('https://')
	})
})

describe('browsePictures', () => {
	it('pages a source for SourceBrowser, leaving out a picture already shown for this search', async () => {
		const items = ['a', 'b', 'a', 'c'].map((k, i) => ({ key: `${k}${i}`, title: k, image: `https://x/${k}.jpg` }))
		const src = listSource({ id: 'mine', name: 'Mine', icon: 'lucide:image', gives: ['pictures'], items })
		const b = browsePictures(src)
		expect(browsePictures(src)).toBe(b)
		expect(b).toMatchObject({ id: 'mine', name: 'Mine', from: src })
		const page = await b.search('', 0, new AbortController().signal)
		expect(page.groups[0].items.map((p) => p.src)).toEqual(['https://x/a.jpg', 'https://x/b.jpg', 'https://x/c.jpg'])
	})
})

describe('a clip as a picture value', () => {
	it('is a clip by its type, or else by its file', () => {
		expect(isClip({ src: 'a.jpg', type: 'video/mp4' })).toBe(true)
		expect(isClip({ src: 'https://x/a.mp4?v=1' })).toBe(true)
		expect(isClip({ src: 'a.webm' })).toBe(true)
		expect(isClip({ src: 'a.mp4', type: 'image/jpeg' })).toBe(false)
		expect(isClip({ src: 'a.jpg' })).toBe(false)
		expect(isClip(null)).toBe(false)
	})

	it('shows a thumbnail in small places, and never the clip itself', () => {
		expect(stillOf({ src: 'a.jpg', thumb: 'a-small.jpg' })).toBe('a-small.jpg')
		expect(stillOf({ src: 'a.jpg' })).toBe('a.jpg')
		expect(stillOf({ src: 'a.mp4', thumb: 't.jpg', poster: 'p.jpg' })).toBe('t.jpg')
		expect(stillOf({ src: 'a.mp4', poster: 'p.jpg' })).toBe('p.jpg')
		expect(stillOf({ src: 'a.mp4' })).toBeNull()
		expect(stillOf(null)).toBeNull()
	})

	it('writes a length as players do', () => {
		expect(clipLength(5)).toBe('0:05')
		expect(clipLength(4.6)).toBe('0:05')
		expect(clipLength(760)).toBe('12:40')
		expect(clipLength(3723)).toBe('1:02:03')
	})
})

describe('srcsetOf and coverSizes', () => {
	it('lists the copies by width, and none for a clip or a picture without them', () => {
		expect(srcsetOf({ src: 'l.webp', srcset: [{ src: 't.webp', width: 400 }, { src: 'my card,1.webp', width: 1000 }] })).toBe('t.webp 400w, my%20card%2C1.webp 1000w')
		expect(srcsetOf({ src: 'l.webp' })).toBeUndefined()
		expect(srcsetOf({ src: 'c.mp4', srcset: [{ src: 't.webp', width: 400 }] })).toBeUndefined()
	})
	it('asks for the width a 16:10 cover crop shows: the box’s for a tall picture, more for a wide or zoomed one', () => {
		expect(coverSizes({ width: 1600, height: 3600 }, 336)).toBe('336px')
		expect(coverSizes({ width: 3200, height: 1000 }, 300)).toBe('600px')
		expect(coverSizes({ width: 1600, height: 1000, zoom: 2 }, 300)).toBe('600px')
		expect(coverSizes({ width: 3200, height: 1000 }, 300, { fit: 'contain' })).toBe('300px')
		expect(coverSizes(null, 250.2)).toBe('251px')
	})
})
