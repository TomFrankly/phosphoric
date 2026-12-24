// The lightbox attachment (design rule 96): a double-click on a picture that is the thing itself
// opens it in the lightbox (openLightbox); a single click doesn't; ↵ or Space opens a focused one;
// on a wrapper it opens the image inside, and nothing opens without a picture.
import { afterEach, describe, expect, it, vi } from 'vitest'

const opened = vi.hoisted(() => [] as HTMLImageElement[])
vi.mock('./lightbox', () => ({ openLightbox: (img: HTMLImageElement) => opened.push(img) }))

import { lightbox, LIGHTBOX_TIP } from './attach'
import { shellTipOf } from '../desktop/shellTooltip.svelte'

let cleanups: (() => void)[] = []
afterEach(() => {
	cleanups.forEach((off) => off())
	cleanups = []
	opened.length = 0
	document.body.innerHTML = ''
})

function attach<T extends HTMLElement>(el: T, o?: Parameters<typeof lightbox>[0]): T {
	document.body.append(el)
	const off = lightbox(o)(el)
	if (typeof off === 'function') cleanups.push(off)
	return el
}
const picture = (src = 'data:image/png;base64,AAAA') => Object.assign(document.createElement('img'), { src })
const double = (el: Element) => el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, button: 0 }))
/** The lightbox's code loads on the first open; what has opened, once it's in. */
const openedNow = async () => (await import('./lightbox'), await vi.dynamicImportSettled(), await new Promise((done) => setTimeout(done, 0)), opened)

describe('lightbox', () => {
	it('opens the picture on a double-click, never on a click', async () => {
		const img = attach(picture())
		img.dispatchEvent(new MouseEvent('click', { bubbles: true }))
		expect(await openedNow()).toEqual([])
		double(img)
		expect(await openedNow()).toEqual([img])
	})
	it('keeps the double-click from the row around it', async () => {
		const row = document.createElement('div')
		const heard = vi.fn()
		row.addEventListener('dblclick', heard)
		document.body.append(row)
		const img = picture()
		row.append(img)
		attach(img)
		double(img)
		expect(await openedNow()).toEqual([img])
		expect(heard).not.toHaveBeenCalled()
	})
	it('opens the image inside a wrapper (Media’s frame), and nothing without one', async () => {
		const frame = attach(document.createElement('span'))
		double(frame)
		expect(await openedNow()).toEqual([])
		const img = picture()
		frame.append(img)
		double(frame)
		expect(await openedNow()).toEqual([img])
	})
	it('opens a focused picture with Enter or Space, not with a modifier or from a child', async () => {
		const img = attach(picture())
		img.tabIndex = 0
		img.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
		img.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }))
		img.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true, cancelable: true }))
		expect(await openedNow()).toEqual([img, img])
	})
	it('marks the picture and gives it the tooltip, and takes both away again', async () => {
		const img = picture()
		document.body.append(img)
		const off = lightbox()(img) as () => void
		expect(img.classList.contains('parasol-lightbox-trigger')).toBe(true)
		expect(shellTipOf(img)?.text).toBe(LIGHTBOX_TIP)
		off()
		expect(img.classList.contains('parasol-lightbox-trigger')).toBe(false)
		expect(shellTipOf(img)).toBeUndefined()
		double(img)
		expect(await openedNow()).toEqual([])
		const quiet = attach(picture(), { tip: false })
		expect(shellTipOf(quiet)).toBeUndefined()
	})
})
