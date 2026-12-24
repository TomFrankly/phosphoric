// ListRow: the title is plain text unless `titleContent` draws it; the second line wraps on request.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ListRow from './ListRow.svelte'

afterEach(cleanup)

describe('ListRow', () => {
	it('shows the title as text, a slug as words', () => {
		const { container } = render(ListRow, { title: 'mr-mime', slug: true })
		const title = container.querySelector('.parasol-list-item-title')!
		expect(title.textContent).toBe('Mr Mime')
		expect(title.hasAttribute('data-content')).toBe(false)
	})

	it('draws the title with titleContent in place of the text', () => {
		const titleContent = createRawSnippet(() => ({ render: () => '<input aria-label="Name" value="Roadmap" />' }))
		const { container } = render(ListRow, { title: 'Roadmap', titleContent })
		const title = container.querySelector('.parasol-list-item-title[data-content]')!
		expect(title.querySelector('input')).not.toBeNull()
		expect(title.textContent).toBe('')
	})

	it('lets the second line wrap only when asked', () => {
		const sub = createRawSnippet(() => ({ render: () => '<span>Work</span>' }))
		const one = render(ListRow, { title: 'A', sub })
		expect(one.container.querySelector('.parasol-list-item-sub')!.hasAttribute('data-wrap')).toBe(false)
		cleanup()
		const many = render(ListRow, { title: 'A', sub, wrap: true })
		expect(many.container.querySelector('.parasol-list-item-sub')!.hasAttribute('data-wrap')).toBe(true)
	})

	it('marks a row of a set number of lines, so it never wraps its title when narrow', () => {
		const loose = render(ListRow, { title: 'A', meta: 'Nov 16' })
		expect(loose.container.querySelector('.parasol-list-item')!.hasAttribute('data-fixed')).toBe(false)
		cleanup()
		const set = render(ListRow, { title: 'A', meta: 'Nov 16', fixed: true })
		expect(set.container.querySelector('.parasol-list-item')!.hasAttribute('data-fixed')).toBe(true)
	})

	it('leaves room before the second line, so a pill hung past its start keeps its round end', () => {
		const source = readFileSync(resolve(__dirname, 'ListRow.svelte'), 'utf8')
		expect(source).toMatch(/\.parasol-list-item-sub \{[^}]*overflow: hidden;\s*padding-inline-start: var\(--parasol-space-1\);\s*margin-inline-start: calc\(-1 \* var\(--parasol-space-1\)\);/)
	})
})
