/** Meter's own sizing (layout isn't drawn in jsdom, so its rule is read as written). */
import { describe, expect, it } from 'vitest'
import source from './meter.svelte?raw'

const rule = source.match(/\.parasol-meter \{([^}]*)\}/)?.[1] ?? ''

describe('Meter sizing', () => {
	it('keeps its height in a column flex container: never a bare flex: 1, whose 0 basis is its height there', () => {
		expect(rule).not.toMatch(/flex:\s*1;/)
		expect(rule).toMatch(/flex:\s*1 0 auto;/)
		expect(rule).toMatch(/max-height:\s*0\.375rem;/)
	})
})
