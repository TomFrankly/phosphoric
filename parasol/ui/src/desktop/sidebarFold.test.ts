// SidebarSection's `collapsible`: the label is a button that folds the section's rows away and back;
// its `actions` sit at the heading's end.
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import Fixture from './SidebarFoldFixture.test.svelte'

afterEach(cleanup)

describe('a collapsible sidebar section', () => {
	it('folds its rows away and back from its label, and says which it is', async () => {
		render(Fixture)
		const fold = screen.getByTestId('sidebar-fold')
		expect(fold).toHaveTextContent('Folders')
		expect(fold).toHaveAttribute('aria-expanded', 'true')
		expect(screen.getByText('Work')).toBeInTheDocument()
		await fireEvent.click(fold)
		expect(fold).toHaveAttribute('aria-expanded', 'false')
		expect(screen.queryByText('Work')).toBeNull()
		expect(screen.getByText('Ideas')).toBeInTheDocument()
		await fireEvent.click(fold)
		expect(screen.getByText('Work')).toBeInTheDocument()
	})

	it('starts folded when bound closed, and leaves a plain section a heading', () => {
		render(Fixture, { open: false })
		expect(screen.queryByText('Home')).toBeNull()
		expect(screen.getAllByTestId('sidebar-fold')).toHaveLength(1)
		expect(screen.getByText('Tags').tagName).toBe('DIV')
	})

	it('puts its actions at the heading’s end, beside a plain or a folding label, and none in a rail', async () => {
		const { rerender } = render(Fixture)
		const fold = screen.getByTestId('sidebar-fold')
		const folder = screen.getByRole('button', { name: 'Folder options' })
		expect(fold.parentElement).toBe(folder.parentElement?.parentElement)
		expect(folder.parentElement).toHaveClass('parasol-sidebar-section-actions')
		expect(screen.getByRole('button', { name: 'Tag options' }).closest('.parasol-sidebar-section-head')).toContainElement(screen.getByText('Tags'))
		await fireEvent.click(fold)
		expect(screen.getByRole('button', { name: 'Folder options' })).toBeInTheDocument()
		await rerender({ mode: 'rail' })
		expect(screen.queryByRole('button', { name: 'Folder options' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Tag options' })).toBeNull()
	})
})
