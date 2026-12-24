// DocGroups `start` and `end` (a content pane's own buttons): the area's own buttons show once, at the
// start of the top-left group's bar and the end of the top-right one's, and not while hideSingle
// hides the bar.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { createRawSnippet, flushSync } from 'svelte'
import DocGroups from './doc-groups.svelte'
import { DocLayout } from './doc-layout.svelte'

afterEach(cleanup)

const children = createRawSnippet((a: () => { doc: string }) => ({ render: () => `<p class="doc">${a().doc}</p>` }))
const start = createRawSnippet(() => ({ render: () => `<button class="back">Back</button>` }))
const end = createRawSnippet(() => ({ render: () => `<button class="toggle">Toggle</button>` }))

function mount(open: string[], hideSingle = false) {
	const layout = new DocLayout<string>({ open })
	const { container } = render(DocGroups<string>, { layout, item: (d: string) => ({ label: d }), children, start, end, hideSingle })
	flushSync()
	/** Which group (1-based, in reading order) holds each slot's button; 0 when it isn't drawn. */
	const where = (sel: string) => {
		const groups = [...container.querySelectorAll('[data-dgroup]')]
		const at = groups.findIndex((g) => g.querySelector(sel))
		return { count: container.querySelectorAll(sel).length, group: at + 1 }
	}
	return { layout, container, where }
}

describe('DocGroups start and end', () => {
	it('puts start before the tabs and end after them in a lone group', () => {
		const m = mount(['a', 'b'])
		const bar = m.container.querySelector('.parasol-dgroup-bar')!
		const kids = [...bar.children].map((c) => c.className.split(' ')[0])
		expect(kids.indexOf('parasol-dgroup-start')).toBeLessThan(kids.indexOf('parasol-dtabs'))
		expect(kids.indexOf('parasol-dgroup-end')).toBeGreaterThan(kids.indexOf('parasol-dtabs'))
		expect([m.where('.back'), m.where('.toggle')]).toEqual([
			{ count: 1, group: 1 },
			{ count: 1, group: 1 },
		])
	})
	it('split right: start on the left group, end on the right one, each once', () => {
		const m = mount(['a'])
		m.layout.split(m.layout.group.id, 'right')
		flushSync()
		expect([m.where('.back'), m.where('.toggle')]).toEqual([
			{ count: 1, group: 1 },
			{ count: 1, group: 2 },
		])
	})
	it('split down: both on the top group', () => {
		const m = mount(['a'])
		m.layout.split(m.layout.group.id, 'down')
		flushSync()
		expect([m.where('.back'), m.where('.toggle')]).toEqual([
			{ count: 1, group: 1 },
			{ count: 1, group: 1 },
		])
	})
	it('stay where they are when another group becomes active', () => {
		const m = mount(['a'])
		m.layout.split(m.layout.group.id, 'right')
		m.layout.focus(m.layout.groups[0].id)
		flushSync()
		expect([m.where('.back').group, m.where('.toggle').group]).toEqual([1, 2])
	})
	it('are not drawn while hideSingle hides the bar', () => {
		const m = mount(['a'], true)
		expect([m.where('.back').count, m.where('.toggle').count]).toEqual([0, 0])
		m.layout.open('b', 'new')
		flushSync()
		expect([m.where('.back').count, m.where('.toggle').count]).toEqual([1, 1])
	})
})
