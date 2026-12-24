// The link field with the app's search (PageEditor's `linkSearch`): the field is the search box, a
// combobox over the app's suggestions, as WordPress's and Notion's link fields are.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { undo } from 'prosemirror-history'
import LinkField from '../ui/LinkField.svelte'
import FormatBar from '../ui/FormatBar.svelte'
import { barState } from '../extensions/menus'
import { writeMarkdown } from '../markdown'
import { doc, editorWith, p } from '../testing'
import { groupSuggestions, looksLikeAddress, matchFor, type LinkSearch, type LinkSuggestion } from '../extensions/link/search'

afterEach(cleanup)

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const settle = async (ms = 30) => {
	await wait(ms)
	await tick()
	await tick()
}
const field = () => document.querySelector<HTMLInputElement>('[data-testid=link-field]')!
const rows = () => [...document.querySelectorAll<HTMLElement>('[role=option]')].map((r) => r.textContent!.replace(/\s+/g, ' ').trim())
const activeText = () => document.getElementById(field().getAttribute('aria-activedescendant') ?? '')?.textContent?.replace(/\s+/g, ' ').trim()

const posts: LinkSuggestion[] = [
	{ href: '/study-tips/', title: 'Study tips', subtitle: '/study-tips/ · Published', kind: 'Post', group: 'Pages' },
	{ href: '/study-music/', title: 'Study music', subtitle: '/study-music/ · Draft', kind: 'Post', group: 'Pages' },
	{ href: '/go/anki/', title: 'Anki', subtitle: '/go/anki/', kind: 'Link', icon: 'lucide:link', group: 'Links' },
]

/** A search that answers from `posts`; a full address of /study-tips/ answers it as the match. */
function fakeSearch(ms = 0) {
	const calls: { query: string; signal: AbortSignal }[] = []
	const search: LinkSearch = (query, signal) => {
		calls.push({ query, signal })
		const q = query.toLowerCase()
		const out = q.includes('example.org/study-tips') || q === '/study-tips/' ? [{ ...posts[0], match: true }] : posts.filter((p) => p.title.toLowerCase().includes(q) || p.href.includes(q))
		return new Promise((resolve, reject) => {
			const t = setTimeout(() => resolve(out), ms)
			signal.addEventListener('abort', () => (clearTimeout(t), reject(new DOMException('Aborted', 'AbortError'))))
		})
	}
	return { search, calls }
}

function open(value = '', search?: LinkSearch) {
	const onapply = vi.fn()
	const oncancel = vi.fn()
	render(LinkField, { props: { value, search, delay: 20, onapply, oncancel } })
	return { onapply, oncancel }
}
async function type(text: string) {
	field().value = text
	await fireEvent.input(field())
}

describe('what reads as an address', () => {
	it('takes web, mail, path, anchor and query addresses, and not words', () => {
		for (const a of ['https://example.org/x', 'example.org', 'www.example.org/a?b#c', '/my-post/', '#tips', '?p=123', 'mailto:a@b.co', 'a@b.co', 'localhost:5173/x']) expect(looksLikeAddress(a), a).toBe(true)
		for (const w of ['study tips', 'notion', 'my-post', '', '  ']) expect(looksLikeAddress(w), w).toBe(false)
	})

	it('groups suggestions in the order their groups first come, and finds the one at an address', () => {
		const mixed = [posts[2], posts[0], posts[1]]
		expect(groupSuggestions(mixed, 1).map((g) => [g.name, g.rows.map((r) => r.index)])).toEqual([
			['Links', [1]],
			['Pages', [2, 3]],
		])
		expect(matchFor('/study-music/', posts)?.title).toBe('Study music')
		expect(matchFor('/x/', [...posts, { href: '/y/', title: 'Y', match: true }])?.title).toBe('Y')
		expect(matchFor('/x/', posts)).toBeNull()
	})
})

describe('the link field with a search', () => {
	it('is a combobox; typing asks once after a pause, and a newer query aborts the older', async () => {
		const { search, calls } = fakeSearch(40)
		open('', search)
		expect(field().getAttribute('role')).toBe('combobox')
		expect(field().getAttribute('aria-expanded')).toBe('false')
		await type('s')
		await type('st')
		await type('stu')
		await settle(30)
		expect(calls.map((c) => c.query)).toEqual(['stu'])
		await type('study')
		await settle(30)
		expect(calls.map((c) => c.query)).toEqual(['stu', 'study'])
		expect(calls[0].signal.aborted).toBe(true)
		await settle(60)
		expect(field().getAttribute('aria-expanded')).toBe('true')
		expect(rows()).toEqual(['Study tips /study-tips/ · Published Post', 'Study music /study-music/ · Draft Post'])
		const groups = [...document.querySelectorAll('[role=listbox] > [role=group]')].map((g) => document.getElementById(g.getAttribute('aria-labelledby')!)?.textContent)
		expect(groups).toEqual(['Pages'])
	})

	it('moves with the arrows and picks with Enter; a press on a row picks it', async () => {
		const { search } = fakeSearch()
		const { onapply } = open('', search)
		await type('i')
		await settle(60)
		expect(activeText()).toMatch(/^Study tips/)
		await fireEvent.keyDown(field(), { key: 'ArrowDown' })
		expect(activeText()).toMatch(/^Study music/)
		await fireEvent.keyDown(field(), { key: 'ArrowDown' })
		expect(activeText()).toMatch(/^Anki/)
		await fireEvent.keyDown(field(), { key: 'ArrowDown' }) // wraps
		expect(activeText()).toMatch(/^Study tips/)
		await fireEvent.keyDown(field(), { key: 'ArrowUp' })
		await fireEvent.keyDown(field(), { key: 'Enter' })
		expect(onapply).toHaveBeenLastCalledWith('/go/anki/')
		await fireEvent.click(document.querySelectorAll<HTMLElement>('[data-testid=link-suggestion]')[1])
		expect(onapply).toHaveBeenLastCalledWith('/study-music/')
	})

	it('puts Link to <address> first for an address, and Enter on it keeps the address as typed', async () => {
		const { search } = fakeSearch()
		const { onapply } = open('', search)
		await type('https://elsewhere.net/page')
		await settle(60)
		expect(rows()).toEqual(['Link to https://elsewhere.net/page'])
		expect(document.querySelector('[data-testid=link-empty]')).toBeNull()
		await fireEvent.keyDown(field(), { key: 'Enter' })
		expect(onapply).toHaveBeenLastCalledWith('https://elsewhere.net/page')
	})

	it('asks at once on a paste, and the app’s match for the address comes next', async () => {
		const { search, calls } = fakeSearch()
		const { onapply } = open('', search)
		await fireEvent.paste(field())
		await type('https://www.example.org/study-tips/#habits')
		expect(calls.map((c) => c.query)).toEqual(['https://www.example.org/study-tips/#habits'])
		await settle()
		expect(rows()).toEqual(['Link to https://www.example.org/study-tips/#habits', 'Study tips /study-tips/ · Published Post'])
		await fireEvent.keyDown(field(), { key: 'ArrowDown' })
		await fireEvent.keyDown(field(), { key: 'Enter' })
		expect(onapply).toHaveBeenLastCalledWith('/study-tips/')
	})

	it('says Searching… only once a wait lasts, keeps the last answer meanwhile, and says No results', async () => {
		const { search } = fakeSearch(500)
		open('', search)
		await type('study')
		await settle(100)
		expect(document.querySelector('[data-testid=link-searching]')).toBeNull()
		await settle(300)
		expect(document.querySelector('[data-testid=link-searching]')?.textContent).toContain('Searching…')
		await settle(300)
		expect(rows()).toHaveLength(2)
		await type('studyzzz')
		await settle(60)
		expect(rows()).toHaveLength(2) // the last answer stays until the next one comes
		await settle(700)
		expect(rows()).toEqual([])
		expect(document.querySelector('[data-testid=link-empty]')?.textContent).toBe('No results')
	})

	it('closes with Escape, and Enter with nothing found sets what was typed', async () => {
		const { search } = fakeSearch()
		const { onapply, oncancel } = open('', search)
		await type('nothing here')
		await settle(60)
		await fireEvent.keyDown(field(), { key: 'Enter' })
		expect(onapply).toHaveBeenLastCalledWith('nothing here')
		await fireEvent.keyDown(field(), { key: 'Escape' })
		expect(oncancel).toHaveBeenCalled()
	})

	it('names what an existing link points at, under the field, until the address is changed', async () => {
		const { search, calls } = fakeSearch()
		open('/study-tips/', search)
		expect(calls.map((c) => c.query)).toEqual(['/study-tips/'])
		await settle()
		expect(document.querySelector('[data-testid=link-now]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Study tips Post')
		expect(field().getAttribute('aria-describedby')).toBeTruthy()
		expect(document.querySelector('[role=listbox]')).toBeNull()
		await type('/study-tips/x')
		await settle(60)
		expect(document.querySelector('[data-testid=link-now]')).toBeNull()
	})
})

describe('the link field without a search', () => {
	it('is a plain address field, as before', async () => {
		const { onapply } = open('')
		expect(field().getAttribute('role')).toBeNull()
		expect(field().placeholder).toBe('Paste or type a link')
		await type('example.org')
		await settle(60)
		expect(document.querySelector('[data-testid=link-search]')).toBeNull()
		await fireEvent.keyDown(field(), { key: 'Enter' })
		expect(onapply).toHaveBeenLastCalledWith('example.org')
	})
})

describe('the format bar’s link field with a search', () => {
	it('sets a picked suggestion’s address on the selected text, as one undo step', async () => {
		const view = editorWith(doc(p('Read <a>my tips<b> today')))
		view.focus()
		const { search } = fakeSearch()
		render(FormatBar, { props: { view, bar: barState(view), linkDraft: '', near: view.dom, remeasure: () => {}, linkSearch: search } })
		await tick()
		await fireEvent.paste(field())
		await type('/study-tips/')
		await settle()
		expect(rows()).toEqual(['Link to /study-tips/', 'Study tips /study-tips/ · Published Post'])
		await fireEvent.click(document.querySelectorAll<HTMLElement>('[data-testid=link-suggestion]')[0])
		expect(writeMarkdown(view.state.doc)).toBe('Read [my tips](/study-tips/) today\n')
		undo(view.state, view.dispatch)
		expect(writeMarkdown(view.state.doc)).toBe('Read my tips today\n')
	})
})
