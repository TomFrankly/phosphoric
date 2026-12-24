// A page's own font size, font and width (per-document Font Size and Font Style) over the app's Writing defaults.
import { afterEach, describe, expect, it } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import { pageText, pageTextOver, pageTextValue, withPageText, writingModes, writingSetting, WRITING_PAGE_TEXT_KEY, type PageText, type PageTextStore } from './setting.svelte'
import TextMenuFixture from './TextMenuFixture.test.svelte'
import { FONT_SIZES, TEXT_DEFAULTS } from './text'

/** Sets the app's text (Settings > Writing): the defaults with `change` over them. */
const appText = (change: object) => Object.assign(writingSetting.text, TEXT_DEFAULTS, change)

afterEach(() => {
	for (const id of ['pt-a', 'pt-b']) pageText.set(id, { size: undefined, font: undefined, width: undefined })
	appText({})
})

describe('pageText', () => {
	it('offers three font sizes', () => {
		expect(FONT_SIZES.map((s) => [s.value, s.label])).toEqual([
			[14, 'Small'],
			[16, 'Medium'],
			[20, 'Large'],
		])
	})

	it('follows the app’s text for a page never set, and the app’s changes', () => {
		expect(pageText.of('pt-a')).toEqual({})
		expect(pageText.text('pt-a')).toEqual(writingSetting.text)
		appText({ size: 18, font: 'nebula' })
		expect(pageText.text('pt-a').size).toBe(18)
		expect(pageText.text('pt-a').font).toBe('nebula')
		expect(pageText.text(null)).toEqual(writingSetting.text)
	})

	it('puts a page’s own size, font and width over the app’s, for that page only, and keeps it', async () => {
		appText({ lineHeight: 1.8 })
		pageText.set('pt-a', { size: 20, font: 'im-fell-english', width: 860 })
		expect(pageText.of('pt-a')).toEqual({ size: 20, font: 'im-fell-english', width: 860 })
		expect(pageText.text('pt-a')).toMatchObject({ size: 20, font: 'im-fell-english', width: 860, lineHeight: 1.8 })
		expect(pageText.text('pt-b')).toEqual(writingSetting.text)
		await waitFor(() => expect(JSON.parse(localStorage.getItem(WRITING_PAGE_TEXT_KEY) ?? '{}')['pt-a']).toEqual({ size: 20, font: 'im-fell-english', width: 860 }))
	})

	it('goes back to the app’s for one part with undefined, and forgets an empty page', async () => {
		pageText.set('pt-a', { size: 14, font: 'nebula' })
		pageText.set('pt-a', { size: undefined })
		expect(pageText.of('pt-a')).toEqual({ font: 'nebula' })
		expect(pageText.text('pt-a').size).toBe(writingSetting.text.size)
		pageText.set('pt-a', { font: undefined })
		expect(pageText.of('pt-a')).toEqual({})
		await waitFor(() => expect(JSON.parse(localStorage.getItem(WRITING_PAGE_TEXT_KEY) ?? '{}')).not.toHaveProperty('pt-a'))
	})

	it('keeps a page’s own Standard width (null) even when the app’s is wider, and clamps sizes', () => {
		appText({ width: 'full' })
		pageText.set('pt-a', { width: null, size: 400 })
		expect(pageText.of('pt-a')).toHaveProperty('width', null)
		expect(pageText.text('pt-a').width).toBeNull()
		expect(pageText.text('pt-a').size).toBeLessThan(400)
	})

	it('is forgotten with the page’s modes', () => {
		pageText.set('pt-b', { size: 20 })
		writingModes.forget('pt-b')
		expect(pageText.of('pt-b')).toEqual({})
	})

	it('keeps what it saved until an app takes it (saved, drop)', () => {
		pageText.set('pt-a', { size: 20 })
		expect(pageText.saved()).toMatchObject({ 'pt-a': { size: 20 } })
		pageText.drop('pt-a')
		expect(pageText.of('pt-a')).toEqual({})
		expect(pageText.saved()).not.toHaveProperty('pt-a')
	})

	it('takes its key out of storage once no page has settings', async () => {
		pageText.set('pt-a', { size: 20 })
		await waitFor(() => expect(localStorage.getItem(WRITING_PAGE_TEXT_KEY)).not.toBeNull())
		pageText.drop('pt-a')
		await waitFor(() => expect(localStorage.getItem(WRITING_PAGE_TEXT_KEY)).toBeNull())
	})
})

describe('a page text store of the app’s own', () => {
	it('reads a stored value: only the three settings, each in range', () => {
		expect(pageTextValue(null)).toEqual({})
		expect(pageTextValue('20')).toEqual({})
		expect(pageTextValue([20])).toEqual({})
		expect(pageTextValue({ size: 400, font: 'georgia', width: 99999, color: 'red' })).toEqual({ size: 48, font: 'georgia', width: 1600 })
		expect(pageTextValue({ width: null, size: '20', font: 3 })).toEqual({ width: null })
	})

	it('changes one setting at a time, undefined going back to the app’s', () => {
		expect(withPageText({}, { size: 20 })).toEqual({ size: 20 })
		expect(withPageText({ size: 20, font: 'georgia' }, { size: undefined })).toEqual({ font: 'georgia' })
		expect(withPageText({ font: 'georgia' }, { font: undefined })).toEqual({})
		expect(withPageText({}, { width: 'full' })).toEqual({ width: 'full' })
	})

	it('puts a page’s settings over the app’s', () => {
		appText({ size: 18, font: 'nebula' })
		expect(pageTextOver(undefined)).toEqual(writingSetting.text)
		expect(pageTextOver({ size: 20 })).toMatchObject({ size: 20, font: 'nebula' })
	})

	it('TextMenu: Font Style stays open to compare typefaces; Font Size and Text Width close on a pick (rule 80)', async () => {
		render(TextMenuFixture, { id: 'a' })
		for (const [sub, row, live] of [
			['page-font-style', 'page-font-style-default', true],
			['page-font-size', 'page-font-size-default', false],
			['page-text-width', 'page-text-width-default', false],
		] as const) {
			const trigger = await screen.findByTestId(sub)
			trigger.focus()
			await fireEvent.keyDown(trigger, { key: 'ArrowRight' })
			expect((await screen.findByTestId(row)).hasAttribute('data-live-preview')).toBe(live)
			await fireEvent.keyDown(await screen.findByTestId(row), { key: 'ArrowLeft' })
		}
	})

	it('TextMenu shows and changes the store’s, greyed where the store says no', async () => {
		const kept: Record<string, PageText> = { a: { size: 20 } }
		let can = true
		const store: PageTextStore = {
			of: (id) => kept[id] ?? {},
			text: (id) => pageTextOver(id ? kept[id] : undefined),
			set: (id, change) => void (kept[id] = withPageText(kept[id] ?? {}, change)),
			can: () => can,
		}
		const { unmount } = render(TextMenuFixture, { id: 'a', store })
		const size = await screen.findByTestId('page-font-size')
		expect(size.textContent).toContain('Large')
		expect(size).not.toHaveAttribute('data-disabled')
		expect(pageText.of('a')).toEqual({})
		unmount()
		can = false
		render(TextMenuFixture, { id: 'a', store })
		for (const t of ['page-font-size', 'page-font-style', 'page-text-width']) expect(await screen.findByTestId(t)).toHaveAttribute('data-disabled')
	})
})
