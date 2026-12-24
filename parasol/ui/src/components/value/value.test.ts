// The value parts (@parasolui/ui/value): TagList, CheckMark, RefChip, LinkValue. jsdom lays nothing
// out, so what a TagList shows on one line is tested through fitCount, the sum it does.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import TagList from './tag-list.svelte'
import CheckMark from './check-mark.svelte'
import RefChip from './ref-chip.svelte'
import LinkValue from './link-value.svelte'
import BreakText from './break-text.svelte'
import { breakRuns } from './breaks'
import { appHref, fitCount, linkLabel, webHref } from './fit'

afterEach(cleanup)

describe('fitCount', () => {
	it('shows everything when it all fits, with no room kept for the "+N"', () => {
		expect(fitCount([40, 40, 40], 128, 4, 20)).toBe(3)
	})
	it('shows what fits beside the "+N"', () => {
		// 40 + 4 + 40 = 84, plus 4 + 20 for the "+N" = 108.
		expect(fitCount([40, 40, 40], 110, 4, 20)).toBe(2)
		expect(fitCount([40, 40, 40], 107, 4, 20)).toBe(1)
	})
	it('always shows the first, however little room there is', () => {
		expect(fitCount([200, 40], 60, 4, 20)).toBe(1)
		expect(fitCount([200], 60, 4, 20)).toBe(1)
	})
	it('is nothing for nothing', () => {
		expect(fitCount([], 100, 4, 20)).toBe(0)
	})
})

describe('TagList', () => {
	const items = [
		{ label: 'Design', hue: 'teal' as const },
		{ label: 'Urgent', hue: 'orange' as const },
		{ label: 'Later' },
	]
	it('renders its tags in order, each in its hue', () => {
		const { container } = render(TagList, { items })
		const tags = [...container.querySelectorAll<HTMLElement>('.parasol-tag')]
		expect(tags.map((t) => t.textContent?.trim())).toEqual(['Design', 'Urgent', 'Later'])
		expect(tags[1].style.getPropertyValue('--tag-tint')).toBe('var(--parasol-hue-orange-tint)')
		expect(tags[2].style.getPropertyValue('--tag-tint')).toBe('var(--parasol-hue-gray-tint)')
	})
	it('has no "+N" when it wraps', () => {
		const { container } = render(TagList, { items, wrap: true })
		expect(container.querySelector('.parasol-tag-list.wrap')).toBeTruthy()
		expect(container.querySelector('.parasol-tag-list-more')).toBeNull()
	})
	it('keeps its "+N" out of the way until tags are left out', () => {
		const { container } = render(TagList, { items })
		expect(container.querySelector('.parasol-tag-list-more')?.hasAttribute('data-over')).toBe(true)
		expect(container.querySelectorAll('.parasol-tag-list-item[data-over]')).toHaveLength(0)
	})
})

describe('CheckMark', () => {
	it('only shows the value without ontoggle', () => {
		render(CheckMark, { checked: true, label: 'Tested' })
		const box = screen.getByRole('checkbox', { name: 'Tested' })
		expect(box.tagName).toBe('SPAN')
		expect(box.getAttribute('aria-checked')).toBe('true')
		expect(box.querySelector('svg')).toBeTruthy()
	})
	it('is a button that toggles with ontoggle', async () => {
		const ontoggle = vi.fn()
		render(CheckMark, { checked: false, label: 'Tested', ontoggle })
		const box = screen.getByRole('checkbox', { name: 'Tested' })
		expect(box.tagName).toBe('BUTTON')
		expect(box.getAttribute('aria-checked')).toBe('false')
		await fireEvent.click(box)
		expect(ontoggle).toHaveBeenCalledOnce()
	})
})

describe('RefChip', () => {
	it('is a button only with onopen', async () => {
		const onopen = vi.fn()
		render(RefChip, { label: 'Board', onopen })
		await fireEvent.click(screen.getByRole('button', { name: 'Board' }))
		expect(onopen).toHaveBeenCalledOnce()
		cleanup()
		const { container } = render(RefChip, { label: 'Board' })
		expect(screen.queryByRole('button')).toBeNull()
		expect(container.querySelector('span.parasol-ref-chip')?.textContent).toBe('Board')
	})
	it('draws the thing’s own icon before its name', () => {
		render(RefChip, { label: 'Launch plan', icon: { type: 'emoji', emoji: '🚀' } })
		expect(screen.getByTestId('ref-chip-icon').textContent).toContain('🚀')
		expect(screen.getByText('Launch plan', { exact: false })).toBeTruthy()
		cleanup()
		render(RefChip, { label: 'Plain' })
		expect(screen.queryByTestId('ref-chip-icon')).toBeNull()
	})
	it('is struck through when gone, and never a button', () => {
		const { container } = render(RefChip, { label: 'part:old-grid', gone: true, onopen: () => {} })
		expect(screen.queryByRole('button')).toBeNull()
		expect(container.querySelector('.parasol-ref-chip.gone')?.textContent).toBe('part:old-grid')
	})
})

describe('LinkValue', () => {
	it('shows the address without its scheme and www, and opens in a new tab', () => {
		render(LinkValue, { href: 'https://www.example.com/spec' })
		const a = screen.getByRole('link', { name: 'example.com/spec' })
		expect(a.getAttribute('href')).toBe('https://www.example.com/spec')
		expect(a.getAttribute('target')).toBe('_blank')
	})
	it('strips http, mailto and tel too, and leaves anything else alone', () => {
		expect(linkLabel('http://parasol.dev')).toBe('parasol.dev')
		expect(linkLabel('mailto:someone@example.com')).toBe('someone@example.com')
		expect(linkLabel('tel:+15550102030')).toBe('+15550102030')
		expect(linkLabel('ftp://example.com')).toBe('ftp://example.com')
	})
	it('shows its label in place of the address when given one', () => {
		render(LinkValue, { href: 'tel:+15550102030', label: '+1 (555) 010-2030' })
		expect(screen.getByRole('link').textContent).toBe('+1 (555) 010-2030')
		expect(screen.getByRole('link').getAttribute('href')).toBe('tel:+15550102030')
	})
})

describe('LinkValue with a value that isn’t an address', () => {
	it('shows it as text, never as a link', () => {
		render(LinkValue, { href: 'javascript:alert(1)' })
		expect(screen.queryByRole('link')).toBeNull()
		expect(screen.getByText('javascript:alert(1)').tagName).toBe('SPAN')
	})
})

describe('webHref', () => {
	it('keeps web, mail and phone addresses', () => {
		expect(webHref('tel:+15550102030')).toBe('tel:+15550102030')
		expect(webHref('https://example.com/a?b=1')).toBe('https://example.com/a?b=1')
		expect(webHref(' http://example.com ')).toBe('http://example.com/')
		expect(webHref('mailto:a@example.com')).toBe('mailto:a@example.com')
	})

	it('refuses anything that could run or isn’t an address', () => {
		for (const bad of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', 'data:text/html,<script>1</script>', 'vbscript:x', 'blob:https://example.com/1', 'file:///etc/passwd', '/relative', 'example.com', '', null, undefined]) {
			expect(webHref(bad)).toBeNull()
		}
	})
})

describe('appHref', () => {
	it('keeps addresses, paths and hashes as written', () => {
		for (const ok of ['https://example.com/a', 'mailto:a@example.com', '/docs/intro', './next', '?tab=2', '#top']) expect(appHref(ok)).toBe(ok)
	})
	it('refuses any other scheme, however it is dressed', () => {
		for (const bad of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', 'data:text/html,x', 'blob:https://example.com/1', '', null, undefined]) expect(appHref(bad)).toBeNull()
	})
})

describe('breakRuns', () => {
	it('breaks a long file name after its separators', () => {
		const parts = breakRuns('csm_01_Zamora_offices_Glass_box.jpg')
		expect(parts.join('')).toBe('csm_01_Zamora_offices_Glass_box.jpg')
		expect(parts).toEqual(['csm_', '01_', 'Zamora_', 'offices_', 'Glass_', 'box.', 'jpg'])
	})
	it('breaks camelCase and addresses, and leaves prose whole', () => {
		expect(breakRuns('someVeryLongIdentifierName')).toEqual(['some', 'Very', 'Long', 'Identifier', 'Name'])
		expect(breakRuns('Saved by David Schönen')).toEqual(['Saved by David Schönen'])
		expect(breakRuns('see https://are.na/block/123456 now').join('')).toBe('see https://are.na/block/123456 now')
		expect(breakRuns('')).toEqual([''])
	})
	it('never leaves a one-letter scrap', () => {
		expect(breakRuns('a_very_long_file_name_here').every((p) => p.length > 1)).toBe(true)
	})
})

describe('BreakText', () => {
	it('draws the text whole, with a break chance at each separator', () => {
		const { container } = render(BreakText, { text: 'csm_01_Zamora_offices_Glass_box.jpg' })
		const span = container.querySelector('.parasol-break-text')!
		expect(span.textContent).toBe('csm_01_Zamora_offices_Glass_box.jpg')
		expect(span.querySelectorAll('wbr')).toHaveLength(6)
	})
})

describe('LinkValue with wrap', () => {
	it('breaks a long address after its slashes, keeping its text', () => {
		const { container } = render(LinkValue, { href: 'https://www.example.com/specs/data-views/values-in-cards', wrap: true })
		const a = container.querySelector('a')!
		expect(a.textContent).toBe('example.com/specs/data-views/values-in-cards')
		expect(a.querySelectorAll('wbr').length).toBeGreaterThan(2)
	})
})
