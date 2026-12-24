// PaneTabs with `icons="only"`: each tab shows its icon alone, named by its label for a screen
// reader, with no text of its own.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import PaneTabs, { type PaneTab } from './pane-tabs.svelte'

afterEach(cleanup)

const items: PaneTab[] = [
	{ id: 'outline', label: 'Headings', icon: 'lucide:list' },
	{ id: 'props', label: 'Properties', icon: 'lucide:tags' },
]

describe('PaneTabs icons', () => {
	it('shows only the icon with icons="only", the label as the tab\'s name', () => {
		const { container } = render(PaneTabs, { items, value: 'outline', label: 'Side pane', icons: 'only' })
		flushSync()
		const tabs = [...container.querySelectorAll<HTMLElement>('.parasol-ptabs-list [role="tab"]')]
		expect(tabs.map((t) => t.getAttribute('aria-label'))).toEqual(['Headings', 'Properties'])
		expect(tabs.map((t) => t.textContent?.trim())).toEqual(['', ''])
		expect(container.querySelectorAll('.parasol-ptabs-list [data-icon-only]').length).toBe(2)
	})

	it('keeps the names beside the icons with icons on', () => {
		const { container } = render(PaneTabs, { items, value: 'outline', label: 'Side pane', icons: true })
		flushSync()
		const tabs = [...container.querySelectorAll<HTMLElement>('.parasol-ptabs-list [role="tab"]')]
		expect(tabs.map((t) => t.getAttribute('aria-label'))).toEqual([null, null])
		expect(tabs.map((t) => t.textContent?.trim())).toEqual(['Headings', 'Properties'])
	})
})
