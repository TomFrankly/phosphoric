// PageHeader's actions and ListToolbar fit themselves with fitBar and hand their step to
// the kit parts inside (barStep / provideBarStep): BarButton and SegmentedControl step down on
// their own, and the snippets get the step for parts of an app's own.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import Fixture from './BarStepFixture.test.svelte'
import { BAR_STEP, BAR_STEPS } from './barStep'

beforeAll(() => {
	// jsdom has no layout: the bars report no width, so fitBar keeps the step each test passes in.
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		},
	)
})
afterEach(cleanup)

const button = (c: HTMLElement, name: string) =>
	[...c.querySelectorAll<HTMLButtonElement>('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === name)

describe.each(['header', 'toolbar'] as const)('a fitting bar (%s)', (where) => {
	it('shows everything in full at step 0, and hands the step to its snippet', () => {
		const { container, getByTestId } = render(Fixture, { where, step: BAR_STEP.full })
		expect(getByTestId('seen').textContent).toBe('0')
		expect(button(container, 'Download invoices')?.hasAttribute('aria-label')).toBe(false)
		expect(container.querySelector('.parasol-seg')?.getAttribute('data-labels')).toBe('show')
		expect(container.querySelector('.parasol-seg-label')?.textContent).toBe('Table view')
	})
	it('uses short labels at step 1', () => {
		const { container } = render(Fixture, { where, step: BAR_STEP.short })
		expect(button(container, 'Download')).toBeTruthy()
		expect(container.querySelector('.parasol-seg-label')?.textContent).toBe('Table')
	})
	it('goes icon-only at step 2, the label becoming the name; a primary button keeps its label', () => {
		const { container } = render(Fixture, { where, step: BAR_STEP.icons })
		const download = button(container, 'Download invoices')!
		expect(download.getAttribute('aria-label')).toBe('Download invoices')
		expect(download.textContent?.trim()).toBe('')
		expect(button(container, 'New invoice')?.hasAttribute('aria-label')).toBe(false)
		expect(container.querySelector('.parasol-seg')?.getAttribute('data-labels')).toBe('hide')
	})
	it('turns the switcher into a menu and the primary button icon-only at the last step', () => {
		const { container } = render(Fixture, { where, step: BAR_STEPS })
		expect(container.querySelector('[data-collapsed]')).toBeTruthy()
		expect(button(container, 'New invoice')?.getAttribute('aria-label')).toBe('New invoice')
	})
})

it('outside a bar, BarButton and SegmentedControl stay in full', () => {
	const { container } = render(Fixture, { where: 'none' })
	expect(button(container, 'Download invoices')?.hasAttribute('aria-label')).toBe(false)
	expect(container.querySelector('.parasol-seg')?.getAttribute('data-labels')).toBe('show')
})
