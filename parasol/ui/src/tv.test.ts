import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { tv as tvFull } from 'tailwind-variants'
import { tv } from './tv'
import { buttonVariants, parasolButtonVariants } from './components/button/button.variants'

const config = {
	base: 'px-4 py-2 rounded-md text-sm',
	variants: {
		size: { sm: 'px-2 h-7', lg: 'px-6 h-10 text-base' },
		tone: { plain: 'bg-muted', loud: 'bg-primary text-white' },
	},
	compoundVariants: [{ size: 'sm', tone: 'loud', class: 'rounded-none' }],
	defaultVariants: { size: 'lg' },
}

describe('tv (lite tailwind-variants + shared tailwind-merge)', () => {
	it('gives the same classes as the full tailwind-variants build', () => {
		const full: any = tvFull(config as any)
		const lite: any = tv(config as any)
		for (const size of [undefined, 'sm', 'lg'] as const)
			for (const tone of [undefined, 'plain', 'loud'] as const)
				for (const cls of [undefined, 'px-1 h-3 bg-transparent'])
					expect(lite({ size, tone, class: cls })).toBe(full({ size, tone, class: cls }))
	})

	it('{ twMerge: false } only joins', () => {
		expect(tv({ base: 'px-4 px-2' }, { twMerge: false })()).toBe('px-4 px-2')
	})

	it('keeps the variant config on the function', () => {
		expect(Object.keys(buttonVariants.variants)).toContain('variant')
		expect(typeof parasolButtonVariants).toBe('function')
	})

	// The full build carries its own class merger; app code that imports it puts that copy back
	// on the popup's startup path. Tests may import it to compare.
	it('app code imports tv from ./tv, not from tailwind-variants', () => {
		const root = join(__dirname, '../../..')
		const offenders: string[] = []
		const walk = (dir: string) => {
			for (const name of readdirSync(dir)) {
				const path = join(dir, name)
				if (statSync(path).isDirectory()) walk(path)
				else if (/\.(ts|svelte)$/.test(name) && !name.includes('.test.')) {
					if (/from ['"]tailwind-variants['"]/.test(readFileSync(path, 'utf8'))) offenders.push(relative(root, path))
				}
			}
		}
		walk(join(root, 'apps'))
		walk(join(root, 'packages/ui/src'))
		expect(offenders).toEqual([])
	})
})
