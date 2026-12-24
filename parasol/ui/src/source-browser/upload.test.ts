import { describe, expect, it, vi } from 'vitest'
import { INLINE_PICTURE_MAX_BYTES, rejectionMessage, takeFiles } from '@parasolui/uploads'
import { INLINE_PICTURE_RULE, PICTURES_ABOUT, pictureUpload } from './upload'

const bytes = (...xs: (number | string)[]) => new Uint8Array(xs.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])))
const PNG = bytes(0x89, 'PNG\r\n', 0x1a, '\n', 0, 0, 0, 0x0d, 'IHDR', 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0)
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4"/></svg>'
const PAGE = '<!doctype html><script>parent.ran = 1</script>'

describe('a picker’s Upload', () => {
	it('with onupload: the file goes to the app, SVG included', () => {
		const onupload = vi.fn()
		const up = pictureUpload(onupload, () => {})
		expect(up.about).toBe(PICTURES_ABOUT)
		expect(up.rule).toBeUndefined()
		const file = new File([SVG], 'logo.svg', { type: 'image/svg+xml' })
		up.onfile(file)
		expect(onupload).toHaveBeenCalledWith(file)
	})

	it('without one: a raster picture is kept as a data URL that outlives a reload, not an object URL', async () => {
		const keep = vi.fn()
		const up = pictureUpload(undefined, keep)
		expect(up.about).toBe('Supported formats: JPG, PNG, WebP, GIF, up to 1 MB')
		expect(up.rule).toBe(INLINE_PICTURE_RULE)
		const { files } = await takeFiles([new File([PNG], 'cover.png', { type: 'image/png' })], up.rule!)
		await up.onfile(files[0])
		expect(keep).toHaveBeenCalledOnce()
		expect(keep.mock.calls[0][0]).toMatch(/^data:image\/png;base64,/)
	})

	it('keeps a photo’s location when asked, wherever the picture goes', () => {
		expect(pictureUpload(() => {}, () => {}, 'keep').rule).toMatchObject({ kinds: ['image', 'svg'], metadata: 'keep' })
		expect(pictureUpload(undefined, () => {}, 'keep').rule).toEqual({ ...INLINE_PICTURE_RULE, metadata: 'keep' })
	})

	it('without one, an SVG, a page named .png and a picture over 1 MB are turned away with the usual messages', async () => {
		const svg = await takeFiles([new File([SVG], 'logo.svg', { type: 'image/svg+xml' })], INLINE_PICTURE_RULE)
		expect(svg.files).toEqual([])
		expect(svg.rejected[0].reason).toBe('type')
		const fake = await takeFiles([new File([PAGE], 'photo.png', { type: 'image/png' })], INLINE_PICTURE_RULE)
		expect(fake.files).toEqual([])
		expect(rejectionMessage(fake.rejected)).toMatch(/“photo.png” can’t be added here/)
		const big = new Uint8Array(INLINE_PICTURE_MAX_BYTES + 1)
		big.set(PNG)
		const large = await takeFiles([new File([big], 'big.png', { type: 'image/png' })], INLINE_PICTURE_RULE)
		expect(large.files).toEqual([])
		expect(rejectionMessage(large.rejected)).toMatch(/over 1 MB/)
	})

	it('without one, keeps nothing that isn’t a raster picture even if it gets past the rule', async () => {
		const keep = vi.fn()
		const up = pictureUpload(undefined, keep)
		await up.onfile(new File([SVG], 'logo.png', { type: 'image/png' }))
		await up.onfile(new File([PAGE], 'photo.jpg', { type: 'image/jpeg' }))
		expect(keep).not.toHaveBeenCalled()
	})
})
