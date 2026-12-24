// The first tab's label lines up with the panel's text below it, in both list variants (polish
// audit 17): the list has no side padding, every tab's side padding is the Tabs' one inset
// (--parasol-tabs-inset) with no border to push its label further, and a horizontal panel is
// inset by the same variable. jsdom has no layout, so this checks the classes that place them.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import Fixture from './tabs-inset.fixture.test.svelte'

vi.mock('../../flourish/flag.svelte', () => ({ flourishOn: () => false }))
afterEach(cleanup)

const classes = (selector: string) => document.querySelector(selector)!.className.split(/\s+/)
/** Classes that set a side's padding, other than a vertical-tabs-only one. */
const sidePadding = (list: string[]) => list.filter((c) => /(^|:)(p|px|ps|pe|pl|pr)-/.test(c) && !c.includes('vertical'))

describe.each(['default', 'line'] as const)('Tabs %s: label and panel share one inset', (variant) => {
	it('sets the inset once, on the root', () => {
		render(Fixture, { variant })
		expect(classes('[data-slot=tabs]')).toContain('[--parasol-tabs-inset:--spacing(2)]')
	})

	it('gives the list no side padding', () => {
		render(Fixture, { variant })
		const pad = sidePadding(classes('[data-slot=tabs-list]'))
		// A whole-box padding (p-[3px]) is fine only when a px-0 after it clears the sides.
		const sides = pad.filter((c) => !/^p(y|t|b)-/.test(c))
		expect(sides.filter((c) => c !== 'px-0' && !(c.startsWith('p-') && sides.includes('px-0')))).toEqual([])
	})

	it('pads every tab by the inset, with no border', () => {
		render(Fixture, { variant })
		for (const tab of document.querySelectorAll('[data-slot=tabs-trigger]')) {
			const list = tab.className.split(/\s+/)
			expect(sidePadding(list).filter((c) => !c.includes('data-[icon='))).toEqual(['px-(--parasol-tabs-inset)'])
			expect(list).not.toContain('border')
		}
	})

	it('insets a horizontal panel by the same variable', () => {
		render(Fixture, { variant })
		expect(classes('[data-slot=tabs-content]')).toContain('group-data-horizontal/tabs:px-(--parasol-tabs-inset)')
	})
})
