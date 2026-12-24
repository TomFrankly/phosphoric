// RichText: paragraphs of runs drawn with their marks. One line by default (paragraphs joined by a
// space), every paragraph its own line with `wrap`; a link shows only when the link guard passes it.
// The jest-dom matchers' types (the setup file loads them at run time).
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { RichText, type RichParas } from './index'

afterEach(cleanup)

const notes: RichParas = [
	[{ text: 'Ships ' }, { text: 'Friday', bold: true }, { text: ', ' }, { text: 'maybe', italic: true, strike: true }],
	[{ text: 'See ' }, { text: 'the plan', link: 'https://example.com/plan' }],
]

describe('RichText', () => {
	it('draws each run with its marks', () => {
		const { container } = render(RichText, { value: notes })
		expect(screen.getByText('Friday')).toHaveClass('b')
		const maybe = screen.getByText('maybe')
		expect(maybe).toHaveClass('i', 's')
		expect(maybe).not.toHaveClass('b')
		// Unmarked runs are bare text, not wrapped in a span.
		expect(container.querySelectorAll('.parasol-rich span:not(.parasol-rich-p)')).toHaveLength(2)
	})

	it('on one line, joins the paragraphs with a space', () => {
		const { container } = render(RichText, { value: notes })
		const box = container.querySelector('.parasol-rich')!
		expect(box).not.toHaveClass('wrap')
		expect(box.textContent).toBe('Ships Friday, maybe See the plan')
		expect(container.querySelector('.parasol-rich-p')).toBeNull()
	})

	it('with wrap, gives every paragraph its own line, empty ones too', () => {
		const { container } = render(RichText, { value: [...notes, [], [{ text: 'End' }]], wrap: true })
		const paras = [...container.querySelectorAll('.parasol-rich-p')].map((p) => p.textContent)
		expect(paras).toEqual(['Ships Friday, maybe', 'See the plan', '', 'End'])
	})

	it('a web link opens in a new tab, safely', () => {
		render(RichText, { value: notes })
		const link = screen.getByRole('link', { name: 'the plan' })
		expect(link).toHaveAttribute('href', 'https://example.com/plan')
		expect(link).toHaveAttribute('target', '_blank')
		expect(link).toHaveAttribute('rel', 'noopener noreferrer')
	})

	it('a link the guard refuses shows as its text', () => {
		render(RichText, { value: [[{ text: 'click', link: 'javascript:alert(1)', underline: true }]] })
		expect(screen.queryByRole('link')).toBeNull()
		expect(screen.getByText('click')).toHaveClass('u')
	})

	it('can be muted, and draws nothing for no paragraphs', () => {
		const { container } = render(RichText, { value: [], muted: true })
		const box = container.querySelector('.parasol-rich')!
		expect(box).toHaveClass('muted')
		expect(box.textContent).toBe('')
	})
})
