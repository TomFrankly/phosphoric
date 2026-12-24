// Flourish 88: inside Large density (data-parasol-density="large") a BarButton keeps its label as a
// primary one does, until the bar's last step; an app's labels="hide" shows its label too.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import Fixture from './BarStepFixture.test.svelte'
import { BAR_STEP, BAR_STEPS } from './barStep'

beforeAll(() => {
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		},
	)
})
afterEach(() => {
	cleanup()
	document.body.removeAttribute('data-parasol-density')
})

// At the icons step a labelled BarButton shows its short label ("Download"), the full one in its tooltip.
const download = (c: HTMLElement) => [...c.querySelectorAll<HTMLButtonElement>('button')].find((b) => ['Download invoices', 'Download'].includes(b.getAttribute('aria-label') ?? b.textContent?.trim() ?? ''))

describe('Large density', () => {
	it('keeps a BarButton labeled at the icons step', () => {
		document.body.setAttribute('data-parasol-density', 'large')
		const { container } = render(Fixture, { where: 'toolbar', step: BAR_STEP.icons })
		expect(download(container)?.hasAttribute('aria-label')).toBe(false)
		expect(download(container)?.textContent?.trim()).toBe('Download')
	})

	it('still goes icon-only at the last step', () => {
		document.body.setAttribute('data-parasol-density', 'large')
		const { container } = render(Fixture, { where: 'toolbar', step: BAR_STEPS })
		expect(download(container)?.getAttribute('aria-label')).toBe('Download invoices')
	})

	it('follows the attribute when it changes', async () => {
		const { container } = render(Fixture, { where: 'toolbar', step: BAR_STEP.icons })
		expect(download(container)?.getAttribute('aria-label')).toBe('Download invoices')
		document.body.setAttribute('data-parasol-density', 'large')
		await new Promise((r) => setTimeout(r))
		flushSync()
		expect(download(container)?.hasAttribute('aria-label')).toBe(false)
		document.body.setAttribute('data-parasol-density', 'desktop')
		await new Promise((r) => setTimeout(r))
		flushSync()
		expect(download(container)?.getAttribute('aria-label')).toBe('Download invoices')
	})
})
