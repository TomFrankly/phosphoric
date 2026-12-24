// SegmentedControl: a bar that refits after a pick swaps it between its collapsed and full forms;
// focus follows to the new form instead of dropping on <body> (QA 2026-11-19).
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import SegmentedControl from './SegmentedControl.svelte'

afterEach(cleanup)

const options = [
	{ value: 'list', label: 'List' },
	{ value: 'table', label: 'Table' },
]

describe('SegmentedControl', () => {
	it('names an option by its label, or by its own name where it shows more (a count)', () => {
		const { container } = render(SegmentedControl, { value: 'list', label: 'Layout', options: [options[0], { ...options[1], name: 'Table, 2' }] })
		expect([...container.querySelectorAll('[role="radio"]')].map((e) => e.getAttribute('aria-label'))).toEqual(['List', 'Table, 2'])
	})
	it('shows a count after the label, in the name; null holds a placeholder and leaves the name alone', () => {
		const { container } = render(SegmentedControl, {
			value: 'inbox',
			label: 'Mail',
			kind: 'tabs',
			options: [
				{ value: 'inbox', label: 'Inbox', count: 4 },
				{ value: 'sent', label: 'Sent', count: null },
				{ value: 'drafts', label: 'Drafts' },
			],
		})
		const tabs = [...container.querySelectorAll('[role="tab"]')]
		expect(tabs.map((e) => e.getAttribute('aria-label'))).toEqual(['Inbox, 4', 'Sent', 'Drafts'])
		expect(tabs.map((e) => e.querySelector('.parasol-tab-count')?.textContent ?? null)).toEqual(['4', '', null])
		expect(tabs[1].querySelector('.parasol-tab-count')!.hasAttribute('data-wait')).toBe(true)
		expect(tabs[1].querySelector('[data-slot="skeleton"]')).not.toBeNull()
	})

	it('groups a count’s figures, in the tab and in its name alike', () => {
		const { container } = render(SegmentedControl, { value: 'all', label: 'Mail', kind: 'tabs', options: [{ value: 'all', label: 'All', count: 1065 }] })
		const tab = container.querySelector('[role="tab"]')!
		const grouped = (1065).toLocaleString()
		expect(tab.querySelector('.parasol-tab-count')!.textContent).toBe(grouped)
		expect(tab.getAttribute('aria-label')).toBe(`All, ${grouped}`)
	})

	it('keeps focus when it changes form while focused', async () => {
		const { container, rerender } = render(SegmentedControl, { label: 'Layout', value: 'table', options, collapsed: true })
		container.querySelector<HTMLElement>('[data-collapsed]')!.focus()
		await rerender({ label: 'Layout', value: 'table', options, collapsed: false })
		await tick()
		expect(document.activeElement?.getAttribute('data-value')).toBe('table')
		await rerender({ label: 'Layout', value: 'table', options, collapsed: true })
		await tick()
		expect(document.activeElement?.hasAttribute('data-collapsed')).toBe(true)
	})

	it('leaves focus alone when it changes form unfocused', async () => {
		const { rerender } = render(SegmentedControl, { label: 'Layout', value: 'list', options, collapsed: true })
		await rerender({ label: 'Layout', value: 'list', options, collapsed: false })
		await tick()
		expect(document.activeElement).toBe(document.body)
	})
})
