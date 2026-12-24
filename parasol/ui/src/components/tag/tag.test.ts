import { afterEach, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { shellTipOf } from '../../desktop/shellTooltip.svelte'
import Tag from './tag.svelte'

afterEach(cleanup)

it('a cut label shows whole in a tooltip, as words for a slug', () => {
	const { container } = render(Tag, { label: 'special_attack', slug: true })
	expect(shellTipOf(container.querySelector('.parasol-tag')!)).toEqual({ text: 'Special Attack', truncated: true })
})
