import { extendTailwindMerge } from 'tailwind-merge'

/**
 * The app's tailwind-merge: Tailwind's own classes plus the five type-scale steps (design rule
 * 62, twglobal.css `--text-caption` ... `--text-heading`). Without them tailwind-merge reads
 * `text-label` as a text colour, so a caller's `text-foreground` silently dropped a kit Button's
 * size and the label fell back to the inherited 14px. `cn` and `tv` both use this one.
 */
export const twMerge = extendTailwindMerge({
	extend: {
		theme: {
			text: ['caption', 'label', 'body', 'title', 'heading'],
		},
	},
})
