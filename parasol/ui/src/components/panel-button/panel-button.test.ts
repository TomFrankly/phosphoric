// PanelButton: a toolbar button that opens a panel. Its count shows only above zero, and its
// accessible name is the label whether or not the label is drawn.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import PanelButton from './panel-button.svelte'

afterEach(cleanup)

const children = createRawSnippet(() => ({ render: () => '<p>The panel</p>' }))
const base = { icon: 'lucide:list-filter', label: 'Filter', children } as const

describe('PanelButton', () => {
	it('shows no count at zero', () => {
		render(PanelButton, { ...base, count: 0 })
		expect(screen.getByRole('button', { name: 'Filter' }).querySelector('.parasol-panel-button-count')).toBeNull()
	})

	it('shows the count above zero, in the primary color', () => {
		render(PanelButton, { ...base, count: 3 })
		const button = screen.getByRole('button', { name: 'Filter' })
		expect(button.querySelector('.parasol-panel-button-count')?.textContent).toBe('3')
		expect(button.className).toContain('text-primary')
	})

	it('is named by its label, with the label hidden too', () => {
		render(PanelButton, { ...base, count: 2, labels: 'hide' })
		const button = screen.getByRole('button', { name: 'Filter' })
		// The label is there for the name but visually hidden, never an aria-label.
		expect(button.getAttribute('aria-label')).toBeNull()
		expect(button.querySelector('.sr-only')?.textContent).toBe('Filter')
		expect(button.querySelector('.parasol-panel-button-count')?.textContent).toBe('2')
	})

	it('keeps the count out of the name and gives it as the description', () => {
		render(PanelButton, { ...base, count: 3 })
		const button = screen.getByRole('button', { name: 'Filter' })
		expect(button.getAttribute('aria-label')).toBeNull()
		expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe('3 active')
		expect(button.querySelector('.parasol-panel-button-count')?.getAttribute('aria-hidden')).toBe('true')
	})

	it('words the count as the caller asks', () => {
		render(PanelButton, { ...base, count: 2, countText: (n: number) => `${n} hidden` })
		expect(screen.getByRole('button', { name: 'Filter', description: '2 hidden' })).toBeTruthy()
	})

	it('shows an on-or-off panel as active without a number (a view\'s Group)', () => {
		render(PanelButton, { ...base, label: 'Group', active: true })
		const button = screen.getByRole('button', { name: 'Group', description: 'On' })
		expect(button.className).toContain('text-primary')
		expect(button.querySelector('.parasol-panel-button-count')).toBeNull()
	})

	it('passes a testid through to the button', () => {
		render(PanelButton, { ...base, 'data-testid': 'panel-filter' })
		expect(screen.getByTestId('panel-filter')).toBe(screen.getByRole('button', { name: 'Filter' }))
	})

	it('draws the panel when open', () => {
		render(PanelButton, { ...base, open: true, 'data-testid': 'panel-filter' })
		expect(screen.getByTestId('panel-filter-content').textContent).toContain('The panel')
	})
})
