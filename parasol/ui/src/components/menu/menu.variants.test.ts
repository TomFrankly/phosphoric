import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { cn } from '../../utils'
import { menuInsetClass, menuItemClass, menuLabelClass, menuPartClass, menuScrollClass, menuShortcutClass, menuSplitSurfaceClass, menuSurfaceClass } from './menu.variants'

// Rule 10: a list that scrolls inside a surface with fixed parts carries the side inset itself, so
// the thumb sits at the surface's edge and never inside the rows' padding.
describe('menu classes for a split surface', () => {
	it('moves the side inset from the surface to the scrolling list and the fixed parts', () => {
		expect(menuScrollClass).toContain('overflow-y-auto')
		expect(menuScrollClass).toContain('px-(--parasol-menu-item-inset)')
		expect(menuPartClass).toContain('px-(--parasol-menu-item-inset)')
		const surface = cn(menuSurfaceClass, menuSplitSurfaceClass)
		expect(surface.split(/\s+/).filter((c) => /^p[xlr]?-/.test(c))).toEqual(['px-0'])
	})
})

// Rule 120: rows nest in their menu. The spec (qa-components.spec.ts) measures it in a browser;
// these keep the tokens and classes it rests on.
describe('menu rows nest in their menu', () => {
	const styles = (f: string) => readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../../styles', f), 'utf8')
	const kit = styles('kit.css')
	const app = styles('app.css')

	it("derives a row's corner from the menu's corner less its inset", () => {
		expect(kit).toMatch(/--parasol-menu-item-radius:\s*max\(0px, calc\(var\(--parasol-menu-radius\) - var\(--parasol-menu-item-inset\)\)\)/)
	})

	it('starts rows at --parasol-menu-lead, set for the whole menu once a row has a leading icon, and headings at the leading edge', () => {
		expect(menuItemClass).toContain('ps-[var(--parasol-menu-lead,var(--parasol-menu-item-px))]')
		expect(menuLabelClass).toContain('px-(--parasol-menu-label-px)')
		expect(menuLabelClass).not.toContain('--parasol-menu-lead')
		expect(menuLabelClass).toContain('data-inset:ps-(--parasol-menu-text-start)')
		expect(menuInsetClass).toBe('data-inset:[--parasol-menu-lead:var(--parasol-menu-text-start)]')
		expect(app).toMatch(/\[role='menu'\]:has\([^{]*svg:first-child:not\(\[data-menu-trailing\]\)/)
	})

	it("keeps a shortcut's chips within the row's text line", () => {
		expect(menuShortcutClass).toContain('max-h-(--parasol-menu-line)')
	})
})
