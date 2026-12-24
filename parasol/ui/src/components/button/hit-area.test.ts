// Flourish 44: a small icon button gets an invisible 24px hit area (a ::before that reaches out
// only on a side shorter than 24px), and a bigger or text button is left alone.
import { render } from '@testing-library/svelte'
import { createRawSnippet } from 'svelte'
import { describe, expect, it } from 'vitest'
import Button from './button.svelte'
import { buttonVariants, hitArea } from './button.variants'

const HIT = hitArea.split(' ')

describe('Button hit area', () => {
	it('reaches out to 24px from the center, and never shrinks a bigger button', () => {
		expect(hitArea).toContain('before:inset-[min(0px,calc(50%_-_12px))]')
		expect(hitArea).toContain('before:absolute')
		expect(hitArea).toContain('relative')
	})

	it('is on every size that can draw under 24px', () => {
		for (const size of ['xs', 'icon', 'icon-xs', 'icon-sm', 'icon-bar'] as const) {
			const classes = buttonVariants({ size, variant: 'ghost' })!.split(' ')
			for (const c of HIT) expect(classes, size).toContain(c)
		}
	})

	it('leaves text buttons of a 28px or taller size as they were', () => {
		for (const size of ['default', 'sm', 'lg'] as const) expect(buttonVariants({ size })!.split(' ')).not.toContain('before:absolute')
	})

	it("gives way to a caller's own position", () => {
		const classes = buttonVariants({ size: 'icon-xs', class: 'absolute end-1' })!.split(' ')
		expect(classes).toContain('absolute')
		expect(classes).not.toContain('relative')
	})

	it('renders on the kit Button', () => {
		const children = createRawSnippet(() => ({ render: () => '<span>x</span>' }))
		const { getByRole } = render(Button, { props: { size: 'icon-xs', variant: 'ghost', 'aria-label': 'Remove', children } })
		const button = getByRole('button', { name: 'Remove' })
		for (const c of HIT) expect(button.classList.contains(c), c).toBe(true)
	})
})
