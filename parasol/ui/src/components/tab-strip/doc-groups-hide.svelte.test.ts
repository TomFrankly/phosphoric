// DocGroups `hideSingle`: one document open is the document alone, with
// no tab bar; a second tab or a split brings the bar.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { createRawSnippet, flushSync } from 'svelte'
import DocGroups from './doc-groups.svelte'
import { DocLayout } from './doc-layout.svelte'

afterEach(cleanup)

const children = createRawSnippet((a: () => { doc: string }) => ({
	render: () => `<p class="doc">${a().doc}</p>`,
}))

function mount(hideSingle: boolean) {
	const layout = new DocLayout<string>({ open: ['a'] })
	const { container } = render(DocGroups<string>, { layout, item: (d: string) => ({ label: d }), children, hideSingle })
	flushSync()
	return { layout, bars: () => container.querySelectorAll('.parasol-dgroup-bar').length, docs: () => [...container.querySelectorAll('.doc')].map((d) => d.textContent) }
}

describe('DocGroups hideSingle', () => {
	it('shows the bar with one tab by default', () => {
		expect(mount(false).bars()).toBe(1)
	})
	it('hides it with one tab, and shows it from the second', () => {
		const m = mount(true)
		expect(m.bars()).toBe(0)
		expect(m.docs()).toEqual(['a'])
		m.layout.open('b', 'new')
		flushSync()
		expect(m.bars()).toBe(1)
		m.layout.close(m.layout.group.id, [m.layout.group.tabs.active!])
		flushSync()
		expect(m.bars()).toBe(0)
	})
	it('shows a bar on each group once split, even with one tab each', () => {
		const m = mount(true)
		m.layout.split(m.layout.group.id, 'right')
		flushSync()
		expect(m.bars()).toBe(2)
		// A lone group split in place becomes a new root: both groups render their document.
		expect(m.docs()).toEqual(['a', 'a'])
	})
})

describe('DocGroups canClose', () => {
	it('asks before a tab closes, and keeps it when the answer is no', async () => {
		const layout = new DocLayout<string>({ open: ['a', 'b'] })
		let answer = false
		const asked: string[][] = []
		const { container } = render(DocGroups<string>, { layout, item: (d: string) => ({ label: d }), children, canClose: (docs: string[]) => (asked.push(docs), answer) })
		flushSync()
		const closeB = () => container.querySelector<HTMLElement>(`[data-testid="doc-tab-close-${layout.group.tabs.tabs[1].id}"]`)!.click()
		closeB()
		await Promise.resolve()
		flushSync()
		expect([asked, layout.group.tabs.tabs.map((t) => t.doc)]).toEqual([[['b']], ['a', 'b']])
		answer = true
		closeB()
		await Promise.resolve()
		flushSync()
		expect(layout.group.tabs.tabs.map((t) => t.doc)).toEqual(['a'])
	})
})
