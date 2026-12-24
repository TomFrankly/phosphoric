import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { aliases } from '@parasolui/tokens'
import { SHADCN_TOKENS } from './tokens'

const repo = resolve(__dirname, '../../..')
const read = (path: string) => readFileSync(resolve(repo, path), 'utf8')
const generated = (name: string) => read(`packages/tokens/generated/${name}`)

describe('shadcn token bridge', () => {
	const kit = read('packages/ui/styles/kit.css')
	const bridge = kit
	const tokensCss = generated('tokens.css')
	const aliasesCss = generated('aliases.css')
	const shadcnAliases = Object.entries(aliases)
		.filter(([name, alias]) => alias.scope === 'root' && !/^--(color-parasol-|color-mode-|text)/.test(name))
		.map(([name]) => name)

	it('declares every listed token in the generated CSS', () => {
		for (const token of SHADCN_TOKENS) {
			expect(tokensCss + aliasesCss, token.name).toMatch(new RegExp(`\\n\\s*${token.name}:`))
		}
	})

	it('lists every shadcn alias the generator writes', () => {
		const listed = new Set(SHADCN_TOKENS.map((token) => token.name))
		expect(shadcnAliases.length).toBeGreaterThan(10)
		for (const name of shadcnAliases) expect(listed.has(name), name).toBe(true)
		for (const token of SHADCN_TOKENS) expect(token.use, token.name).not.toBe('')
	})

	it('does not alias the text roles and fills the tokens own', () => {
		for (const name of ['--foreground', '--muted-foreground', '--destructive', '--ring']) {
			expect(Object.keys(aliases)).not.toContain(name)
			expect(bridge).not.toMatch(new RegExp(`\\n\\s*${name}:`))
		}
	})

	it('only aliases the kit tokens (no raw colors)', () => {
		for (const name of shadcnAliases) {
			const value = new RegExp(`\\n\\s*${name}:\\s*([^;]+);`).exec(aliasesCss)?.[1].trim()
			expect(value, name).toMatch(/^var\(--[\w-]+\)$/)
		}
	})

	it('keeps element styles scoped to kit elements', () => {
		// No universal or element selectors: the bridge must not restyle existing components.
		const rules = bridge
			.replace(/\/\*[\s\S]*?\*\//g, '')
			.matchAll(/(^|})\s*([^{}@]+)\{/g)
		for (const [, , selector] of rules) {
			// Split on top-level commas only: `:root:is(.a, .b) x` is one selector.
			for (const part of selector.split(/,(?![^(]*\))/).map((s) => s.trim())) {
				// [data-slot][data-parasol-button]: the parasol-look buttons (editor toolbars, 24px icon buttons).
				// [data-slot][data-parasol-menu]: kit menu and list surfaces (menu tokens).
				// [data-slot][data-parasol-tabs]: the data picker's source tabs (kit Tabs with look="parasol").
				// [data-slot][data-parasol-input]: TextInput (kit Input / Textarea, look="parasol") and Number.
				// [data-slot][data-parasol-tooltip]: every tooltip (kit Tooltip content, the app's tooltip).
				// [data-slot][data-parasol-dialog(='modal'|'confirm')]: kit Dialog with look="parasol".
				// [data-slot][data-parasol-toolbar]: ActionToolbar (card action bar, selection bars).
				// [data-slot][data-parasol-date]: the date picker's kit Calendar (look="parasol"), and its
				// dark hover inside .dark / .dark-mode (the app's `dark:` variant).
				// :root:is(.parasol-side-panel, …) [data-slot][data-parasol-dialog]: full-window pages.
				// :where(.parasol-desktop, …) [data-slot][data-parasol-button]: the desktop density scope.
				// [data-slot][data-parasol-hold(='holding'|'done')]: a Button's hold-to-confirm fill.
				// html.parasol-ui-scaled / html.parasol-viewport-cover: the popup's scale and cover (extension sheet).
				// input:not([type=…]): every text-like input ends a long value in "…" (rule 77), kit or not.
				if (/^input:not\((\[type='[a-z]+'\](, )?)+\)$/.test(part)) continue
				expect(part, part).toMatch(/^(:root|\.ui-lab-dark|(:root:is\([^)]*\) |:where\(\.parasol-desktop, \[data-parasol-density='desktop'\]\) |(\.dark|\.dark-mode) )?\[data-slot(='[\w-]+')?\](\[data-parasol-(button|menu|tabs|input|tooltip|toolbar|date)\]|\[data-parasol-dialog(='(modal|confirm)')?\]|\[data-parasol-hold(='(holding|done)')?\])?|html\.parasol-ui-scaled .*|html\.parasol-viewport-cover:not\(\.parasol-writer\) \.parasol-card-dialog-box\[data-slot='dialog-card-box'\])$/)
			}
		}
	})

	it("keeps the package's sheet free of one host's rules", () => {
		// Popup, side panel and window classes, and the popup's stacking, live in the app's sheet.
		const rules = kit.replace(/\/\*[\s\S]*?\*\//g, '')
		expect(rules).not.toMatch(/\bhtml\.|:root:is\(|\.parasol-(side-panel|dev-window|writer|ui-scaled|viewport-cover|popup)/)
		expect(rules).not.toMatch(/--parasol-z-[\w-]+:/)
	})
})
