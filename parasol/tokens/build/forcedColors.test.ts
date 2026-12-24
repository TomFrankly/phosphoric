// @vitest-environment node
/** Flourish 43: under forced colours a selected or highlighted thing keeps an edge, and a shadow-edged surface an outline. */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FORCED_COLORS_SURFACES, HIGH_CONTRAST_SELECTED } from './css'

const css = readFileSync(resolve(__dirname, '../generated/tokens.css'), 'utf8')
const start = css.indexOf('@media (forced-colors: active) {\n\t:is(')
const block = css.slice(start, css.indexOf('\n}\n', start))
const rule = (decl: string) => block.split('}').find((r) => r.includes(decl)) ?? ''

describe('forced colours', () => {
	it('is in the build, outside any theme', () => {
		expect(start).toBeGreaterThan(0)
		expect(block).not.toContain('parasol-highContrast')
	})

	it('draws the selected edge in Highlight for every selected marker the kit uses', () => {
		const selected = rule('outline: 2px solid Highlight;')
		expect(selected).toContain('outline-offset: -2px;')
		for (const s of HIGH_CONTRAST_SELECTED) expect(selected).toContain(s)
		// ListRow options and table rows (aria-selected), Tabs (data-state=active), ToggleGroup and SegmentedControl
		// (aria-checked / aria-pressed), RecordCard (data-selected), SidebarItem (data-active)
		for (const s of ['[aria-selected="true"]', '[data-state="active"]', '[aria-checked="true"]', '[aria-pressed="true"]', '[data-selected=""]', '[data-active]']) expect(selected).toContain(s)
	})

	it("edges a menu's highlighted item and a hover in CanvasText", () => {
		const hover = rule('outline: 1px solid CanvasText;\n\t\toutline-offset: -1px;')
		expect(hover).toContain('[data-highlighted]')
		expect(hover).toContain('button:hover')
	})

	it('outlines shadow-edged surfaces: menus, popovers, dialogs, toasts', () => {
		const surfaces = block.split('}').find((r) => r.includes('[data-slot="popover-content"]'))!
		for (const s of FORCED_COLORS_SURFACES) expect(surfaces).toContain(s)
		expect(surfaces).toContain('outline: 1px solid CanvasText;')
	})

	it("leaves the focus ring to the theme's tokens", () => {
		expect(block).not.toContain('--parasol-focus-ring')
		expect(block).not.toMatch(/:focus-visible\s*\{/)
	})
})
