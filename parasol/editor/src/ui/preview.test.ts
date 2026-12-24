// A page drawn small and still for a card (preview.ts): its first blocks as the editor's HTML,
// numbered rows numbered, links that don't follow, an embed as its address; and the page's first picture.
import { describe, expect, it } from 'vitest'
import { firstImage, hasContent, previewFragment, previewText } from './preview'

const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
const li = (text: string, kind = 'ordered') => ({ type: 'flat_list_item', attrs: { kind, depth: 0, checked: false }, content: [{ type: 'text', text }] })
const PAGE = {
	type: 'doc',
	content: [
		p('Intro'),
		li('One'),
		li('Two'),
		{ type: 'paragraph', content: [{ type: 'text', text: 'a link', marks: [{ type: 'link', attrs: { href: 'https://example.com' } }] }] },
		{ type: 'image', attrs: { src: 'https://pictures.test/a.png', alt: '' } },
		{ type: 'embed', attrs: { href: 'https://www.youtube.com/watch?v=abc' } },
	],
}
const html = (frag: DocumentFragment) => {
	const box = document.createElement('div')
	box.append(frag)
	return box
}

describe('page preview', () => {
	it('draws the first blocks, or all of them', () => {
		expect(html(previewFragment(PAGE, 2)).children).toHaveLength(2)
		expect(html(previewFragment(PAGE)).children).toHaveLength(6)
		expect(html(previewFragment(PAGE, 99)).children).toHaveLength(6)
	})

	it('draws a nested block in, as the editor does', () => {
		const nested = { type: 'doc', content: [p('Parent'), { ...p('Child'), attrs: { depth: 1 } }] }
		const child = html(previewFragment(nested)).children[1] as HTMLElement
		expect(child.classList.contains('pm-nested')).toBe(true)
		expect(child.style.marginLeft).toBe('1.5rem')
	})

	it('numbers numbered rows as the editor does', () => {
		const rows = html(previewFragment(PAGE)).querySelectorAll('[data-kind="ordered"]')
		expect([...rows].map((r) => r.getAttribute('data-ordinal'))).toEqual(['1', '2'])
	})

	it('keeps links from following and plays nothing', () => {
		const box = html(previewFragment(PAGE))
		expect(box.querySelector('a')!.hasAttribute('href')).toBe(false)
		expect(box.querySelector('iframe')).toBeNull()
		expect(box.querySelector('.pm-preview-embed')!.textContent).toBe('youtube.com/watch?v=abc')
	})

	it('finds the first picture, and whether a page has anything in it', () => {
		expect(firstImage(PAGE)).toBe('https://pictures.test/a.png')
		expect(firstImage({ type: 'doc', content: [p('No pictures')] })).toBeNull()
		expect(firstImage(null)).toBeNull()
		expect(hasContent(PAGE)).toBe(true)
		expect(hasContent({ type: 'doc', content: [{ type: 'paragraph' }] })).toBe(false)
		expect(hasContent(null)).toBe(false)
	})
})

describe('previewText', () => {
	it('is the page’s opening words as one line, blocks joined by a space', () => {
		expect(previewText({ type: 'doc', content: [p('Thanks for the review.'), p('  Three things   came up.')] })).toBe('Thanks for the review. Three things came up.')
	})
	it('reads a line break as a space', () => {
		expect(previewText({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Intro:' }, { type: 'hard_break' }, { type: 'text', text: 'https://example.com/' }] }] })).toBe('Intro: https://example.com/')
	})
	it('stops at max', () => {
		expect(previewText({ type: 'doc', content: [p('a'.repeat(500))] }, 20)).toHaveLength(20)
	})
	it('is empty for no page', () => {
		expect(previewText(null)).toBe('')
	})
})
