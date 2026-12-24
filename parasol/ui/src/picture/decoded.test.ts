import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DecodedPictures } from './decoded'

describe('DecodedPictures', () => {
	let decodes: string[]
	beforeEach(() => {
		decodes = []
		vi.spyOn(HTMLImageElement.prototype, 'decode').mockImplementation(function (this: HTMLImageElement) {
			decodes.push(this.src)
			return this.src.endsWith('bad.png') ? Promise.reject(new Error('broken')) : Promise.resolve()
		})
	})
	afterEach(() => vi.restoreAllMocks())

	it('keeps no more than its size, dropping the least recently asked-for first', async () => {
		const cache = new DecodedPictures(3)
		await Promise.all(['a', 'b', 'c'].map((n) => cache.decode(`https://x.test/${n}.png`)))
		await cache.decode('https://x.test/a.png')
		await cache.decode('https://x.test/d.png')
		expect(cache.count).toBe(3)
		expect(cache.has('https://x.test/b.png')).toBe(false)
		for (const n of ['a', 'c', 'd']) expect(cache.has(`https://x.test/${n}.png`)).toBe(true)
	})

	it('counts asking whether a picture is decoded as a use', async () => {
		const cache = new DecodedPictures(2)
		await cache.decode('https://x.test/a.png')
		await cache.decode('https://x.test/b.png')
		expect(cache.has('https://x.test/a.png')).toBe(true)
		await cache.decode('https://x.test/c.png')
		expect(cache.has('https://x.test/a.png')).toBe(true)
		expect(cache.has('https://x.test/b.png')).toBe(false)
	})

	it('decodes a picture once while it is kept', async () => {
		const cache = new DecodedPictures(2)
		await cache.decode('https://x.test/a.png')
		await cache.decode('https://x.test/a.png')
		expect(decodes).toEqual(['https://x.test/a.png'])
	})

	it('keeps nothing for a picture that fails', async () => {
		const cache = new DecodedPictures(2)
		await expect(cache.decode('https://x.test/bad.png')).rejects.toThrow('broken')
		expect(cache.count).toBe(0)
		expect(cache.has('https://x.test/bad.png')).toBe(false)
	})
})
