// A picture's bar in the page editor: Caption, Expand, Add link, Copy image and Download, and a
// ⋯ menu listing them with Alt text, Open link, Duplicate and Delete; off by default.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, cleanup, fireEvent, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import PageEditor from './PageEditor.svelte'
import type { PageEditorHandle } from './history.svelte'
import { fromMarkdown, toMarkdown } from '../markdown'
import { schema } from '../presets/page'
import { undo } from '../extensions/history'
import { pictureBarCode } from './picture-bar.svelte'

const PAGE = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hi' }] }, { type: 'image', attrs: { src: 'https://pictures.test/a.png', alt: '' } }] }

// jsdom lays nothing out: Duplicate and Delete scroll to the selection, which measures a range.
Range.prototype.getClientRects ??= (): DOMRectList => Object.assign([], { item: (): DOMRect | null => null }) as unknown as DOMRectList
Range.prototype.getBoundingClientRect ??= () => new DOMRect()
// Bits UI (through tabbable) takes a box-less trigger for hidden. A box for each, as a browser gives a shown one.
// The bar loads with the first picture; here it's in before any.
beforeAll(async () => {
	await pictureBarCode.load()
})
beforeEach(() => {
	vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList)
})
afterEach(() => {
	cleanup()
	vi.restoreAllMocks()
})

/** Opens the bar's ⋯ menu and gives its row for `id`. */
async function menuRow(id: string): Promise<HTMLElement> {
	const more = screen.getByTestId('picture-bar-more')
	more.focus()
	await fireEvent.keyDown(more, { key: 'Enter' })
	return screen.findByTestId(`picture-bar-${id}`)
}
const menuNames = () => [...screen.getByTestId('picture-bar-menu').querySelectorAll('[role="menuitem"]')].map((r) => r.textContent?.trim())

function open(props: Record<string, unknown> = {}) {
	let handle: PageEditorHandle | undefined
	const r = render(PageEditor, { props: { doc: PAGE, onchange: vi.fn(), onready: (h: PageEditorHandle) => (handle = h), ...props } })
	flushSync()
	const picture = () => handle!.view.state.doc.child(1)
	return { ...r, handle: handle!, picture }
}

describe('the picture bar', () => {
	it('is off by default: the lone Caption button, as before', () => {
		const { container } = open()
		expect(container.querySelector('.ref-picture-caption-button')).not.toBeNull()
		expect(screen.queryByTestId('picture-bar')).toBeNull()
	})

	it('offers Caption, Expand, Add link, Copy image and Download, then the ⋯ menu', () => {
		const { container } = open({ pictureBar: true })
		expect(container.querySelector('.ref-picture-caption-button')).toBeNull()
		const bar = screen.getByTestId('picture-bar')
		expect(bar.hasAttribute('data-picture-bar')).toBe(true)
		expect([...bar.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))).toEqual(['Caption', 'Expand', 'Add link', 'Copy image', 'Download', 'Image actions'])
	})

	it('its ⋯ menu lists every action, then Alt text, then Duplicate and Delete, as Notion’s picture menu does', async () => {
		open({ pictureBar: true })
		await menuRow('alt')
		expect(menuNames()).toEqual(['Caption', 'Expand', 'Add link', 'Copy image', 'Download', 'Add alt text', 'Duplicate', 'Delete'])
	})

	it('Caption opens the field under the picture, and leaves the bar while there is one', async () => {
		const { container, handle } = open({ pictureBar: true })
		await fireEvent.click(screen.getByTestId('picture-bar-caption'))
		const field = container.querySelector('.ref-caption') as HTMLElement
		expect(field.hidden).toBe(false)
		handle.view.dispatch(handle.view.state.tr.setNodeMarkup(4, null, { ...handle.view.state.doc.child(1).attrs, caption: 'Kept' }))
		await tick()
		expect(screen.queryByTestId('picture-bar-caption')).toBeNull()
	})

	it('Alt text is written in a flyout: Enter keeps it as one undo step, and it goes into the Markdown', async () => {
		const { handle, picture } = open({ pictureBar: true })
		;(await menuRow('alt')).click()
		const field = (await screen.findByTestId('picture-alt-field')) as HTMLTextAreaElement
		expect(field.value).toBe('')
		await fireEvent.input(field, { target: { value: '  A red [square]  ' } })
		await fireEvent.keyDown(field, { key: 'Enter' })
		expect(picture().attrs.alt).toBe('A red [square]')
		await tick()
		expect((await menuRow('alt')).textContent?.trim()).toBe('Edit alt text')
		const md = toMarkdown(handle.view.state.doc)
		expect(md).toContain('![A red \\[square\\]](https://pictures.test/a.png)')
		expect(fromMarkdown(md, schema).child(1).attrs.alt).toBe('A red [square]')
		undo(handle.view.state, handle.view.dispatch, handle.view)
		expect(picture().attrs.alt).toBe('')
	})

	it('Escape leaves the alt text as it was', async () => {
		const { picture } = open({ pictureBar: true })
		;(await menuRow('alt')).click()
		const field = (await screen.findByTestId('picture-alt-field')) as HTMLTextAreaElement
		await fireEvent.input(field, { target: { value: 'Not this' } })
		await fireEvent.keyDown(field, { key: 'Escape' })
		await tick()
		expect(picture().attrs.alt).toBe('')
	})

	it('Add link stores a web address, written around the picture, in one undo step', async () => {
		const { handle, picture } = open({ pictureBar: true })
		await fireEvent.click(screen.getByTestId('picture-bar-link'))
		const field = (await screen.findByTestId('picture-link-field')) as HTMLInputElement
		await fireEvent.input(field, { target: { value: 'example.com/cats' } })
		await fireEvent.keyDown(field, { key: 'Enter' })
		expect(picture().attrs.link).toBe('https://example.com/cats')
		await tick()
		expect(screen.getByTestId('picture-bar-link').getAttribute('aria-label')).toBe('Edit link')
		const md = toMarkdown(handle.view.state.doc)
		expect(md).toContain('[![](https://pictures.test/a.png)](https://example.com/cats)')
		expect(fromMarkdown(md, schema).child(1).attrs.link).toBe('https://example.com/cats')
		undo(handle.view.state, handle.view.dispatch, handle.view)
		expect(picture().attrs.link).toBe(null)
	})

	it('refuses a link that would run script, saying so, and keeps the flyout open', async () => {
		const { picture } = open({ pictureBar: true })
		await fireEvent.click(screen.getByTestId('picture-bar-link'))
		const field = (await screen.findByTestId('picture-link-field')) as HTMLInputElement
		await fireEvent.input(field, { target: { value: 'javascript:alert(1)' } })
		await fireEvent.keyDown(field, { key: 'Enter' })
		await tick()
		expect(picture().attrs.link).toBe(null)
		expect(field.getAttribute('aria-invalid')).toBe('true')
		expect(screen.getByTestId('picture-link-error').textContent).toMatch(/web or email address/)
		await fireEvent.click(screen.getByTestId('picture-link-done'))
		await tick()
		expect(picture().attrs.link).toBe(null)
		expect(screen.getByTestId('picture-link-field')).toBe(field)
	})

	it('Remove link takes it away; Open link is in the menu while there is one', async () => {
		const { handle, picture } = open({ pictureBar: true })
		handle.view.dispatch(handle.view.state.tr.setNodeMarkup(4, null, { ...picture().attrs, link: 'https://example.com/' }))
		await tick()
		await menuRow('open-link')
		expect(menuNames()).toContain('Open link')
		await fireEvent.keyDown(screen.getByTestId('picture-bar-menu'), { key: 'Escape' })
		await fireEvent.click(screen.getByTestId('picture-bar-link'))
		await fireEvent.click(await screen.findByTestId('picture-link-remove'))
		expect(picture().attrs.link).toBe(null)
	})

	it('Duplicate puts a copy right after it, selected; Delete takes it out, each one undo step', async () => {
		const { handle } = open({ pictureBar: true })
		;(await menuRow('duplicate')).click()
		const doc = handle.view.state.doc
		expect(doc.childCount).toBe(3)
		expect(doc.child(2).attrs.src).toBe(doc.child(1).attrs.src)
		undo(handle.view.state, handle.view.dispatch, handle.view)
		expect(handle.view.state.doc.childCount).toBe(2)
		;(await menuRow('delete')).click()
		await vi.waitFor(() => expect(handle.view.state.doc.childCount).toBe(1))
		undo(handle.view.state, handle.view.dispatch, handle.view)
		expect(handle.view.state.doc.child(1).type.name).toBe('image')
	})

	it('on a read-only page, Expand, Copy image and Download work, and nothing that changes it', async () => {
		const { container } = open({ pictureBar: true, readOnly: true })
		await fireEvent.pointerEnter(container.querySelector('.ref-picture-frame')!)
		await tick()
		expect((screen.getByTestId('picture-bar-caption') as HTMLButtonElement).disabled).toBe(true)
		expect((screen.getByTestId('picture-bar-link') as HTMLButtonElement).disabled).toBe(true)
		expect((screen.getByTestId('picture-bar-copy') as HTMLButtonElement).disabled).toBe(false)
		expect((screen.getByTestId('picture-bar-download') as HTMLButtonElement).disabled).toBe(false)
		expect((await menuRow('alt')).getAttribute('data-disabled')).not.toBeNull()
		expect(screen.getByTestId('picture-bar-delete').getAttribute('data-disabled')).not.toBeNull()
		expect(screen.getByTestId('picture-bar-duplicate').getAttribute('data-disabled')).not.toBeNull()
	})
})

describe('the video bar', () => {
	const VIDEO = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hi' }] }, { type: 'embed', attrs: { href: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' } }] }

	it('is off without pictureBar', () => {
		open({ doc: VIDEO })
		expect(screen.queryByTestId('embed-bar')).toBeNull()
	})

	it('offers Caption and Open in YouTube, and a ⋯ menu with Copy link, Duplicate and Delete', async () => {
		const { container, handle } = open({ doc: VIDEO, pictureBar: true })
		const bar = screen.getByTestId('embed-bar')
		expect([...bar.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'))).toEqual(['Caption', 'Open in YouTube', 'Video actions'])
		const more = screen.getByTestId('embed-bar-more')
		more.focus()
		await fireEvent.keyDown(more, { key: 'Enter' })
		await screen.findByTestId('embed-bar-copy-link')
		expect([...screen.getByTestId('embed-bar-menu').querySelectorAll('[role="menuitem"]')].map((r) => r.textContent?.trim())).toEqual(['Caption', 'Open in YouTube', 'Copy link', 'Duplicate', 'Delete'])
		await fireEvent.keyDown(screen.getByTestId('embed-bar-menu'), { key: 'Escape' })
		await fireEvent.click(screen.getByTestId('embed-bar-caption'))
		const field = container.querySelector('.ref-embed .ref-caption') as HTMLElement
		expect(field.hidden).toBe(false)
		field.textContent = 'The talk'
		field.dispatchEvent(new Event('input'))
		expect(handle.view.state.doc.child(1).attrs.title).toBe('The talk')
		await tick()
		expect(screen.queryByTestId('embed-bar-caption')).toBeNull()
	})
})
