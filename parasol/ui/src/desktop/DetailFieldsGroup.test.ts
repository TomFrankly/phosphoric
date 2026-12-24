/** DetailFieldsGroup: the lists sit directly in the group's grid, which is what lets them share its label column. */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import css from './DetailFields.svelte?raw'
import groupCss from './DetailFieldsGroup.svelte?raw'
import Fixture from './DetailFieldsGroupFixture.test.svelte'

afterEach(cleanup)

describe('DetailFieldsGroup', () => {
	it('puts every list directly inside its grid, inside a container', () => {
		render(Fixture)
		const grid = document.querySelector<HTMLElement>('.parasol-fields-group > .parasol-fields-group-grid')!
		expect(grid).toBeTruthy()
		expect([...grid.children].map((c) => c.className.split(' ')[0])).toEqual(['parasol-fields', 'parasol-fields'])
		expect(grid.style.rowGap).toBe('1rem')
		expect(grid.querySelectorAll('dt').length).toBe(2)
	})

	it('caps the label column at labelMax, and leaves it to the labels without one', () => {
		const { unmount } = render(Fixture)
		expect(document.querySelector<HTMLElement>('.parasol-fields-group-grid')!.style.getPropertyValue('--parasol-fields-cols')).toBe('')
		unmount()
		render(Fixture, { labelMax: '8rem' })
		expect(document.querySelector<HTMLElement>('.parasol-fields-group-grid')!.style.getPropertyValue('--parasol-fields-cols')).toBe('fit-content(8rem) minmax(0, 1fr)')
	})

	it('has the lists take the group\'s columns, and stack with it when narrow', () => {
		expect(css).toMatch(/\.parasol-fields-group-grid\) > \.parasol-fields > dl \{\s*grid-template-columns: subgrid;/)
		expect(css).toMatch(/\.parasol-fields-group-grid\) > \.parasol-fields \{[^}]*container: none;/)
	})

	// A 280px right pane (a 256px list at 14px text) stacked its values only under 18em,
	// so dates wrapped over three lines beside their labels. Lists and groups stack under 24em: a
	// 360px pane and anything narrower, and sooner still at larger text (the em grows with it).
	it('stacks a list and a group under the same 24em', () => {
		const at = (src: string) => [...src.matchAll(/@container parasol-fields \(max-width: ([\d.]+em)\)/g)].map((m) => m[1])
		expect(at(css)).toEqual(['24em'])
		expect(at(groupCss)).toEqual(['24em'])
	})
})
