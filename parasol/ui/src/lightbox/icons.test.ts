// The lightbox's own icons stay the kit's: each body is the base set's (assets/icons/base.json),
// and the lightbox's code never reaches for the whole set, so it loads on its own.
import { describe, expect, it } from 'vitest'
import base from '../../assets/icons/base.json'
import { LIGHTBOX_ICONS } from './icons'
import lightboxCode from './lightbox.ts?raw'
import fitCode from '../components/value/fit.ts?raw'
import reducedCode from '../motion/reduced.ts?raw'
import focusCode from '../restore-focus.ts?raw'
import tooltipCode from '../components/tooltip/tooltip.variants.ts?raw'

describe('lightbox icons', () => {
	it('are the base set’s, body for body', () => {
		for (const [name, body] of Object.entries(LIGHTBOX_ICONS)) expect(body, name).toBe((base as Record<string, { body: string }>)[name]?.body)
	})
	it('the lightbox and what it imports bring in no icon set, no Svelte and no Bits UI (@parasolui/ui/lightbox/standalone)', () => {
		for (const code of [lightboxCode, fitCode, reducedCode, focusCode, tooltipCode]) {
			// Type-only imports are gone once built.
			const imports = [...code.matchAll(/^import (?!type )[^\n]* from '([^']+)'/gm)].map((m) => m[1])
			expect(imports.filter((p) => p.endsWith('.json') || p.startsWith('svelte') || p.startsWith('bits-ui'))).toEqual([])
		}
	})
})
