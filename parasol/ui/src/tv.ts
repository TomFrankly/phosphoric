import { tv as tvLite, type TV } from 'tailwind-variants/lite'
import { twMerge } from './merge'

/**
 * `tv` from tailwind-variants, merged with the app's tailwind-merge. The full `tailwind-variants`
 * build carries its own copy of a class merger (about 31 KB minified) on top of the tailwind-merge
 * that `cn` already loads at popup startup; the lite build has none, so this adds the merge back
 * with the shared copy. `{ twMerge: false }` still skips merging. Import `tv` from here, not
 * from the package root (tv.test.ts checks).
 */
export const tv = ((options: any, config?: any) => {
	const variants = (tvLite as any)(options, config)
	if (config?.twMerge === false) return variants
	const merged = (props?: any) => {
		const classes = variants(props)
		return typeof classes === 'string' ? twMerge(classes) || undefined : classes
	}
	return Object.assign(merged, variants)
}) as TV
