// The editor toolbars' `parasol` look (parasolButtonVariants in button.variants.ts) and the button
// size tokens (packages/ui/styles/kit.css, `[data-parasol-button]`). These keep the tokens equal to
// the old hand-written CSS at the Design knobs' defaults, and check that the knobs move them.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parasolButtonVariants } from './button.variants'

const css = readFileSync(resolve(__dirname, '../../../styles/kit.css'), 'utf8')

/** The declarations of the `[data-parasol-button]` block. */
function tokens(): Record<string, string> {
	const start = css.indexOf('[data-slot][data-parasol-button] {')
	const block = css.slice(start, css.indexOf('}', start))
	return Object.fromEntries([...block.matchAll(/\n\s*(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}

/** Resolves a token to px, with `knobs` as the inherited variables (16px rem). */
function px(name: string, knobs: Record<string, string> = {}): number {
	const own = tokens()
	const inherited: Record<string, string> = { '--radius': '0.5rem', '--parasol-type-caption': '0.75rem', '--parasol-type-label': '0.8125rem', ...knobs }
	const resolveVar = (value: string, depth = 0): string => {
		if (depth > 20) throw new Error(`loop in ${value}`)
		return value.replace(/var\((--[\w-]+)(?:,\s*([^()]*))?\)/g, (_, n: string, fallback?: string) => {
			const v = own[n] ?? inherited[n] ?? fallback
			if (v === undefined) throw new Error(`${n} is not set`)
			return `(${resolveVar(v, depth + 1)})`
		})
	}
	let expr = resolveVar(`var(${name})`)
	// Resolving inner vars can leave new var() text only if a value contained one; repeat.
	while (expr.includes('var(')) expr = resolveVar(expr)
	expr = expr
		.replace(/calc/g, '')
		.replace(/\bmin\(/g, 'Math.min(')
		.replace(/([\d.]+)rem/g, '($1*16)')
		.replace(/([\d.]+)px/g, '$1')
	return Math.round(Function(`return (${expr})`)() * 1000) / 1000
}

describe('editor toolbar button tokens', () => {
	it('are the control heights at the knobs’ defaults: 20 / 28 / 32 / 36', () => {
		// --parasol-control-h-* (semantic/space.json): sm is the 28px icon button's height, so a button
		// and the icon buttons beside it line up (until 2026-12-13 these were 20 / 24 / 36 / 40).
		expect(px('--parasol-button-h-xs')).toBe(20)
		expect(px('--parasol-button-h-sm')).toBe(28)
		expect(px('--parasol-button-h-md')).toBe(32)
		expect(px('--parasol-button-h-lg')).toBe(36)
		expect(px('--spacing')).toBe(4)
		expect(px('--text-xs')).toBe(12)
		expect(px('--text-sm')).toBe(13)
		expect(px('--parasol-button-border-width')).toBe(1)
	})

	it('follow the Design knobs’ variables', () => {
		expect(px('--parasol-button-h-sm', { '--parasol-density': '1.25' })).toBe(35)
		expect(px('--parasol-button-h-sm', { '--parasol-control-steps': '9' })).toBe(32)
		expect(px('--parasol-button-h-md', { '--parasol-control-steps': '7' })).toBe(28)
		expect(px('--parasol-button-h-lg', { '--parasol-control-steps': '9' })).toBe(40)
		// One step scales with density: lg at 125% density = (9 + 1) × 5px.
		expect(px('--parasol-button-h-lg', { '--parasol-control-steps': '9', '--parasol-density': '1.25' })).toBe(50)
		expect(px('--text-xs', { '--parasol-font-scale': '1.5' })).toBe(18)
		expect(px('--parasol-button-border-width', { '--parasol-border-width': '2px' })).toBe(2)
	})

	it('keep the icon-button size on screen below 100% popup scale (28px)', () => {
		// The card is painted at --parasol-ui-scale, so 28px on screen at 90% is 28 / 0.9 layout px.
		expect(px('--parasol-button-h-sm', { '--parasol-ui-scale': '0.9' })).toBe(31.111)
		expect(px('--parasol-button-h-sm', { '--parasol-ui-scale': '0.8' })).toBe(35)
		// At 100% and above it scales up with the card as before.
		expect(px('--parasol-button-h-sm', { '--parasol-ui-scale': '1.25' })).toBe(28)
		expect(px('--parasol-button-h-sm', { '--parasol-ui-scale': '0.9', '--parasol-control-steps': '9' })).toBe(35.556)
	})
})

describe('"parasol" look (editor toolbars)', () => {
	it('sizes come from the height tokens', () => {
		expect(parasolButtonVariants({ size: 'xsm', content: 'label' })).toContain('h-(--parasol-button-h-xs) px-2 text-label')
		expect(parasolButtonVariants({ size: 'md', content: 'icon' })).toContain('h-(--parasol-button-h-md) w-(--parasol-button-h-md)')
	})
})

// A toggle button (aria-pressed) changes state; it is never pushed down like a button.
describe('toggle buttons do not move on press', () => {
	it('the Button nudge skips aria-pressed', async () => {
		const { buttonVariants } = await import('./button.variants')
		expect(buttonVariants()).toContain('active:not-aria-[haspopup]:not-[[aria-pressed]]:not-[[data-parasol-row-button]]:translate-y-px')
	})
	it('the theme and tactility presses skip aria-pressed', () => {
		for (const f of ['../../../styles/shape.css', '../../../styles/tact.css', '../../../flourishes/press-scale.css']) {
			const css = readFileSync(resolve(__dirname, f), 'utf8')
			for (const rule of css.match(/[^{}]*:active[^{]*\{[^}]*(translate|scale):(?!\s*none)[^}]*\}/g) ?? []) {
				const sel = rule.slice(0, rule.indexOf('{'))
				if (/motion='reduced'|row|menu-item|select-item/.test(sel)) continue
				expect(sel, `${f}: ${sel.trim()}`).toContain('aria-pressed')
			}
		}
	})
})

// A button that opens a menu or popover (aria-haspopup: a dropdown, a ⋯, a picker) opens on the
// press, so no press shrinks, sinks or nudges it while its menu opens.
describe('menu triggers do not move on press', () => {
	it('every theme and tactility press skips aria-haspopup', () => {
		for (const f of ['../../../styles/tact.css', '../../../flourishes/press-scale.css']) {
			const css = readFileSync(resolve(__dirname, f), 'utf8')
			for (const rule of css.match(/[^{}]*:active[^{]*\{[^}]*(translate|scale):(?!\s*none)[^}]*\}/g) ?? []) {
				const sel = rule.slice(0, rule.indexOf('{'))
				if (/motion='reduced'|row|menu-item|select-item/.test(sel)) continue
				expect(sel, `${f}: ${sel.trim()}`).toContain('aria-haspopup')
			}
		}
	})
})

// A row or heading drawn as a button (a group's heading, a full-width New row,
// data-parasol-row-button) isn't button-shaped, so no press shrinks, sinks or nudges it.
describe('full-width rows do not move on press', () => {
	it('every theme and tactility press skips data-parasol-row-button', () => {
		for (const f of ['../../../styles/tact.css', '../../../flourishes/press-scale.css']) {
			const css = readFileSync(resolve(__dirname, f), 'utf8')
			for (const rule of css.match(/[^{}]*:active[^{]*\{[^}]*(translate|scale):(?!\s*none)[^}]*\}/g) ?? []) {
				const sel = rule.slice(0, rule.indexOf('{'))
				if (/motion='reduced'|row|menu-item|select-item/.test(sel)) continue
				expect(sel, `${f}: ${sel.trim()}`).toContain('data-parasol-row-button')
			}
		}
	})
})
