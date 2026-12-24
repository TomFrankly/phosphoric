// RecordCard: a record as a card. It draws the title, the cover and the states; everything else
// (role, data attributes, handlers) lands on its root for the owner.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import RecordCard from './record-card.svelte'
import CoverFixture from './CoverFixture.test.svelte'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
})

const card = (container: HTMLElement) => container.querySelector<HTMLElement>('.parasol-record-card')!

describe('RecordCard', () => {
	it('shows its title, as text or as a snippet', () => {
		const { container } = render(RecordCard, { title: 'Quarterly report' })
		expect(container.querySelector('.parasol-record-card-title')!.textContent).toContain('Quarterly report')
		cleanup()
		const title = createRawSnippet(() => ({ render: () => '<b data-title>Typed in place</b>' }))
		const drawn = render(RecordCard, { title })
		expect(drawn.container.querySelector('.parasol-record-card-title [data-title]')!.textContent).toBe('Typed in place')
	})

	it('offers the picture at other widths for the browser to pick by the drawn width and the screen', () => {
		const { container, rerender } = render(RecordCard, { title: 'A', image: 't.webp', imageSrcset: 't.webp 400w, c.webp 1000w', imageSizes: '336px' })
		const img = () => container.querySelector('.parasol-record-card-cover img')!
		expect(img().getAttribute('srcset')).toBe('t.webp 400w, c.webp 1000w')
		expect(img().getAttribute('sizes')).toBe('336px')
		rerender({ title: 'A', image: 't.webp', imageSrcset: 't.webp 400w, c.webp 1000w', imageSizes: undefined })
		expect(img().getAttribute('sizes')).toBe('auto, 300px')
		rerender({ title: 'A', image: 't.webp', imageSrcset: undefined, imageSizes: undefined })
		expect(img().hasAttribute('srcset')).toBe(false)
		expect(img().hasAttribute('sizes')).toBe(false)
	})

	it('a picture that fails to load (offline, gone) shows the image-off placeholder; a new one tries again', async () => {
		const { container, rerender } = render(RecordCard, { title: 'A', image: 'https://example.invalid/a.jpg' })
		await fireEvent.error(container.querySelector('.parasol-record-card-cover img')!)
		expect(container.querySelector('.parasol-record-card-cover img')).toBeNull()
		expect(container.querySelector('[data-testid="record-card-failed"]')).not.toBeNull()
		await rerender({ image: 'https://example.invalid/b.jpg' })
		expect(container.querySelector('.parasol-record-card-cover img')).not.toBeNull()
		expect(container.querySelector('[data-testid="record-card-failed"]')).toBeNull()
	})

	it('a sharper copy that fails to load falls back to the picture itself before the placeholder', async () => {
		const { container } = render(RecordCard, { title: 'A', image: 't.webp', imageSrcset: 't.webp 400w, c.webp 1000w' })
		const img = () => container.querySelector('.parasol-record-card-cover img')
		await fireEvent.error(img()!)
		expect(img()!.getAttribute('src')).toBe('t.webp')
		expect(img()!.hasAttribute('srcset')).toBe(false)
		expect(img()!.hasAttribute('sizes')).toBe(false)
		expect(container.querySelector('[data-testid="record-card-failed"]')).toBeNull()
		await fireEvent.error(img()!)
		expect(img()).toBeNull()
		expect(container.querySelector('[data-testid="record-card-failed"]')).not.toBeNull()
	})

	it('fills the cover with the placeholder color until the picture is decoded, and again for a new picture', async () => {
		let decoded = () => {}
		vi.spyOn(HTMLImageElement.prototype, 'decode').mockImplementation(() => new Promise<void>((done) => (decoded = done)))
		const { container, rerender } = render(RecordCard, { title: 'A', image: 'a.jpg', placeholder: '#8a7560' })
		const cover = () => container.querySelector<HTMLElement>('.parasol-record-card-cover')!
		expect(cover().style.backgroundColor).toBe('rgb(138, 117, 96)')
		await fireEvent.load(cover().querySelector('img')!)
		expect(cover().style.backgroundColor).toBe('rgb(138, 117, 96)')
		decoded()
		await vi.waitFor(() => expect(cover().style.backgroundColor).toBe(''))
		await rerender({ image: 'b.jpg', placeholder: '#203040' })
		expect(cover().style.backgroundColor).toBe('rgb(32, 48, 64)')
	})

	it('fills the cover only while it draws the picture: not under a cover that draws something else, and again when the picture comes back', async () => {
		const shown = render(CoverFixture, { video: true, placeholder: '#8a7560' })
		const cover = () => shown.container.querySelector<HTMLElement>('.parasol-record-card-cover')!
		expect(cover().querySelector('img')).toBeNull()
		expect(cover().style.backgroundColor).toBe('')
		expect(cover().hasAttribute('data-placeholder')).toBe(false)
		await shown.rerender({ video: false })
		expect(cover().style.backgroundColor).toBe('rgb(138, 117, 96)')
		await fireEvent.load(cover().querySelector('img')!)
		await vi.waitFor(() => expect(cover().style.backgroundColor).toBe(''))
		await shown.rerender({ video: true })
		await shown.rerender({ video: false })
		expect(cover().style.backgroundColor).toBe('rgb(138, 117, 96)')
	})

	it('marks the selected, the current and the dimmed card', async () => {
		const { container, rerender } = render(RecordCard, { title: 'A', role: 'gridcell' })
		expect(card(container).getAttribute('aria-selected')).toBe('false')
		expect(card(container).hasAttribute('data-selected')).toBe(false)
		await rerender({ selected: true, current: true, dimmed: true })
		expect(card(container).getAttribute('aria-selected')).toBe('true')
		expect(card(container).hasAttribute('data-selected')).toBe(true)
		expect(card(container).hasAttribute('data-current')).toBe(true)
		expect(card(container).hasAttribute('data-dimmed')).toBe(true)
	})

	// The views draw the open card as opened (not selected) while it is still selected
	// for the keys, so the owner's aria-selected wins over the drawn state.
	it("takes the owner's aria-selected over the drawn selection", () => {
		const { container } = render(RecordCard, { title: 'A', role: 'gridcell', selected: false, current: true, 'aria-selected': true })
		expect(card(container).getAttribute('aria-selected')).toBe('true')
		expect(card(container).hasAttribute('data-selected')).toBe(false)
		expect(card(container).hasAttribute('data-current')).toBe(true)
	})

	it("gives the open card the open row's calm tint, and the selected card the stronger one", () => {
		const css = readFileSync(join(import.meta.dirname, 'record-card.svelte'), 'utf8')
		expect(css).toMatch(/\.parasol-record-card\[data-current\] \{[^}]*background: color-mix\(in oklab, var\(--primary\) var\(--parasol-opened-mix, 5%\)/)
		expect(css).toMatch(/\.parasol-record-card\[data-selected\] \{[^}]*background: color-mix\(in oklab, var\(--parasol-selected-hue, var\(--primary\)\) var\(--parasol-selected-mix, 9%\)/)
		// Selected comes later, so a card both selected and open takes the selected tint.
		expect(css.indexOf('.parasol-record-card[data-selected] {')).toBeGreaterThan(css.indexOf('.parasol-record-card[data-current] {'))
	})

	it('leaves aria-selected off a card with no role', () => {
		const { container } = render(RecordCard, { title: 'A', selected: true })
		expect(card(container).hasAttribute('aria-selected')).toBe(false)
		expect(card(container).hasAttribute('data-selected')).toBe(true)
	})

	it('puts rest props on the root', async () => {
		const onpointerdown = vi.fn()
		const { container } = render(RecordCard, { title: 'A', role: 'gridcell', tabindex: -1, 'data-row-id': 'r1', 'data-testid': 'card', class: 'mine', onpointerdown })
		const el = card(container)
		expect(el.getAttribute('role')).toBe('gridcell')
		expect(el.getAttribute('tabindex')).toBe('-1')
		expect(el.dataset.rowId).toBe('r1')
		expect(el.dataset.testid).toBe('card')
		expect(el.classList.contains('mine')).toBe(true)
		await fireEvent.pointerDown(el)
		expect(onpointerdown).toHaveBeenCalledOnce()
	})

	it('draws a cover only when asked: the picture, or the box with an icon when there is none', () => {
		const none = render(RecordCard, { title: 'A' })
		expect(none.container.querySelector('.parasol-record-card-cover')).toBeNull()
		cleanup()
		const pic = render(RecordCard, { title: 'A', image: 'x.png', fit: 'contain' })
		const img = pic.container.querySelector<HTMLImageElement>('.parasol-record-card-cover img')!
		expect(img.getAttribute('src')).toBe('x.png')
		expect(img.style.objectFit).toBe('contain')
		cleanup()
		const empty = render(RecordCard, { title: 'A', image: null })
		expect(empty.container.querySelector('.parasol-record-card-cover')).not.toBeNull()
		expect(empty.container.querySelector('.parasol-record-card-cover img')).toBeNull()
	})

	it('sizes the cover box: 16:10 by default, its content’s own height, or a set height', () => {
		const fixed = render(RecordCard, { title: 'A', image: 'x.png' })
		expect(fixed.container.querySelector('.parasol-record-card-cover')!.hasAttribute('data-height')).toBe(false)
		cleanup()
		const own = render(RecordCard, { title: 'A', image: 'x.png', coverHeight: 'auto' })
		expect(own.container.querySelector('.parasol-record-card-cover')!.getAttribute('data-height')).toBe('auto')
		cleanup()
		const set = render(RecordCard, { title: 'A', image: 'x.png', coverHeight: 120 })
		const box = set.container.querySelector<HTMLElement>('.parasol-record-card-cover')!
		expect(box.dataset.height).toBe('set')
		expect(box.style.height).toBe('120px')
	})

	it('is its cover alone with no title and no body', () => {
		const { container } = render(RecordCard, { image: 'x.png', 'aria-label': 'A picture' })
		expect(container.querySelector('.parasol-record-card-body')).toBeNull()
		expect(container.querySelector('.parasol-record-card-cover img')).not.toBeNull()
	})

	it('loads its picture lazily and holds its shape when the size is known', () => {
		const { container } = render(RecordCard, { title: 'A', image: 'x.png', imageWidth: 800, imageHeight: 600 })
		const img = container.querySelector<HTMLImageElement>('.parasol-record-card-cover img')!
		expect(img.getAttribute('loading')).toBe('lazy')
		expect(img.getAttribute('width')).toBe('800')
		expect(img.getAttribute('height')).toBe('600')
		cleanup()
		const eager = render(RecordCard, { title: 'A', image: 'x.png', loading: 'eager' })
		const plain = eager.container.querySelector<HTMLImageElement>('.parasol-record-card-cover img')!
		expect(plain.getAttribute('loading')).toBe('eager')
		expect(plain.hasAttribute('width')).toBe(false)
	})

	it('hands its own picture to a cover snippet, which draws it or something else', () => {
		const player = createRawSnippet(() => ({ render: () => '<video data-player></video>' }))
		const own = render(RecordCard, { title: 'A', image: 'x.png', cover: player })
		expect(own.container.querySelector('.parasol-record-card-cover [data-player]')).not.toBeNull()
		expect(own.container.querySelector('.parasol-record-card-cover img')).toBeNull()
		cleanup()
		const video = render(CoverFixture, { video: true })
		expect(video.container.querySelector('.parasol-record-card-cover video')).not.toBeNull()
		expect(video.container.querySelector('.parasol-record-card-cover img')).toBeNull()
		cleanup()
		const picture = render(CoverFixture, { video: false })
		const img = picture.container.querySelector<HTMLImageElement>('.parasol-record-card-cover img')!
		expect(img.getAttribute('src')).toBe('x.png')
		expect(img.getAttribute('width')).toBe('4')
	})
})
