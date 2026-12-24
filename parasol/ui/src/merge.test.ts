import { describe, expect, it } from 'vitest'
import { cn } from './utils'
import { buttonVariants } from './components/button/button.variants'

describe('type-scale classes in tailwind-merge (design rule 62)', () => {
	it('keeps a size step next to a text color', () => {
		expect(cn('text-label', 'text-foreground')).toBe('text-label text-foreground')
		expect(cn('text-body text-muted-foreground')).toBe('text-body text-muted-foreground')
	})

	it('lets a later size step replace an earlier one', () => {
		expect(cn('text-label', 'text-body')).toBe('text-body')
		expect(cn('text-sm', 'text-caption')).toBe('text-caption')
	})

	it("keeps the kit Button's size when a caller passes a color", () => {
		const cls = buttonVariants({ variant: 'ghost', size: 'sm', class: 'text-foreground' })
		expect(cls).toContain('text-label')
		expect(cls).toContain('text-foreground')
	})
})

// A ghost Button's tint is a variable its states set and one plain bg class paints, so a
// caller's own bg classes win. Before, `hover:bg-transparent` lost to the variant's longer
// `hover:not-aria-expanded:not-aria-pressed:bg-…` chain, and a table header's tint stacked on its cell's.
describe("a ghost Button's tint gives way to the caller's", () => {
	it('paints the tint through one plain class, the states only set the variable', () => {
		const cls = buttonVariants({ variant: 'ghost' }).split(' ')
		expect(cls).toContain('bg-(--parasol-ghost-bg)')
		expect(cls.filter((c) => /:bg-/.test(c))).toEqual([])
	})

	it("drops the tint for a caller's bg class", () => {
		const cls = buttonVariants({ variant: 'ghost', class: 'bg-transparent' }).split(' ')
		expect(cls).not.toContain('bg-(--parasol-ghost-bg)')
		expect(cls).toContain('bg-transparent')
	})
})
