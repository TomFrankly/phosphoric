import { describe, expect, it } from 'vitest'
import { PAPER_DESK_COLORS, addPaperBackgrounds, paperBackgrounds, paperUploader, setPaperUploader } from './backgrounds.svelte'
import { chosenOf, deskOf, hasPaperUploads, paperColors, paperPaintings, paperUploads, swatch } from './paper-sources'

const painting = paperBackgrounds()[0].backgrounds[0]
const pic = (src: string) => ({ src }) as Parameters<typeof deskOf>[0]

describe('paper desks in the picture picker', () => {
	it('turns a color swatch back into that color, with no picture', () => {
		const hex = PAPER_DESK_COLORS.dark[0].value
		expect(deskOf(pic(swatch(hex)), '#ffffff')).toEqual({ color: hex, image: null })
	})
	it('keeps a painting as its id and a web picture as its address, over the same color', () => {
		expect(deskOf(pic(painting.src), '#123456')).toEqual({ color: '#123456', image: painting.id })
		expect(deskOf(pic('https://example.com/a.jpg'), '#123456')).toEqual({ color: '#123456', image: 'https://example.com/a.jpg' })
	})
	it('marks what the desk shows now as chosen', () => {
		expect(chosenOf({ color: '#a8bcd4', image: null })).toBe(swatch('#a8bcd4'))
		expect(chosenOf({ color: '#a8bcd4', image: painting.id })).toBe(painting.src)
		expect(chosenOf({ color: '#a8bcd4', image: 'https://example.com/a.jpg' })).toBe('https://example.com/a.jpg')
	})
	it('lists every desk color and painting, and searches them', async () => {
		const colors = await paperColors.search({ text: '' } as never, 0)
		expect(colors.items).toHaveLength(PAPER_DESK_COLORS.light.length + PAPER_DESK_COLORS.dark.length)
		const all = await paperPaintings.search({ text: '' } as never, 0)
		expect(all.items.length).toBe(paperBackgrounds().flatMap((g) => g.backgrounds).length)
		const found = await paperPaintings.search({ text: painting.label.toLowerCase() } as never, 0)
		expect(found.items.map((i) => i.key)).toContain(painting.id)
	})
})

describe('uploaded backgrounds', () => {
	it('are listed under Uploads, not Paintings', async () => {
		expect(hasPaperUploads()).toBe(false)
		const remove = addPaperBackgrounds([{ id: 'up-1', label: 'My photo', group: 'Uploads', src: 'blob:x', thumb: 'blob:x', uploaded: true }])
		expect(hasPaperUploads()).toBe(true)
		expect((await paperUploads.search({ text: '' } as never, 0)).items.map((i) => i.key)).toEqual(['up-1'])
		expect((await paperPaintings.search({ text: '' } as never, 0)).items.map((i) => i.key)).not.toContain('up-1')
		remove()
		expect(hasPaperUploads()).toBe(false)
	})
})

describe('setPaperUploader', () => {
	it('is null until an app sets one, and clears', () => {
		expect(paperUploader()).toBeNull()
		const fn = async (): Promise<null> => null
		setPaperUploader(fn)
		expect(paperUploader()).toBe(fn)
		setPaperUploader(null)
		expect(paperUploader()).toBeNull()
	})
})
