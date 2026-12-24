/**
 * The CSS variables shadcn components read, and where each one comes from.
 * The list is the generated one (@parasolui/tokens): the shadcn aliases in
 * packages/tokens/tokens/aliases.json, the kit's text roles and fills they
 * reuse, and --radius. `tokens.test.ts` keeps it in step with the generated CSS.
 *
 * For the UI Lab customizer: override one with a tweak (src/design-system/engine/tweaks.ts) on
 * its theme's selectors (`themeTweakSelector` in engine/themeScope.ts): light is
 * `:root:not(.parasol-dark):not(.parasol-sepia), … .light-mode:not(.sepia-mode)`, so it never reaches
 * another light-scheme theme; every other theme is `:root.parasol-<theme>, .<theme>-mode,
 * .ui-lab-<theme>`. That is exactly what the lab's token tweaks write.
 */

import { aliases, tokenList } from '@parasolui/tokens'

export type ShadcnToken = {
	/** The CSS variable, e.g. `--primary`. */
	name: string
	/** What it paints in the kit. */
	use: string
	/** A color, or a length (--radius). */
	kind: 'color' | 'length'
}

/** The kit tokens shadcn reads under their own names (not aliases). */
const OWNED = ['--foreground', '--muted-foreground', '--destructive', '--ring', '--radius']

/** What each one paints in the kit. Hand-written: the token JSON doesn't say. */
const USE: Record<string, string> = {
	'--background': 'Page surface; outline button and input fill, switch thumb',
	'--foreground': 'Body text (text role); tooltip fill',
	'--card': 'Card surface',
	'--card-foreground': 'Card text',
	'--popover': 'Popover, select, menu and dialog surface',
	'--popover-foreground': 'Text in popovers and menus',
	'--primary': 'Default button, badge, checked checkbox/switch/radio, slider range',
	'--primary-foreground': 'Text and icons on --primary',
	'--secondary': 'Secondary button and badge fill',
	'--secondary-foreground': 'Text on --secondary',
	'--muted': 'Hover wash (ghost, outline, toggle), tab list, slider track',
	'--muted-foreground': 'Secondary text (text role): descriptions, placeholders, inactive tabs',
	'--accent': 'Focused menu item and select option',
	'--accent-foreground': 'Text on --accent',
	'--destructive': 'Destructive tints (fill at 10-30%) and invalid outlines',
	'--border': 'Card, separator, menu separator and outline borders',
	'--input': 'Input, select, checkbox and radio outlines; unchecked switch',
	'--input-hover': 'Text field border on hover (neutral)',
	'--input-focus': 'Text field border on focus (neutral, never the accent)',
	'--input-ring': 'Soft neutral halo around a focused text field (older name for --parasol-focus-field-ring, set by each theme)',
	'--ring': 'The shadcn ring color (the strong foreground), for drop lines and selection marks. Focus rings read --parasol-focus-ring-color, set by each theme',
	'--radius': 'Corner radius: rounded-lg on kit elements; sm/md/xl derive from it',
}

/** The shadcn aliases: :root aliases outside the older token layers. */
const BRIDGE_NAMES = Object.entries(aliases)
	.filter(([name, alias]) => alias.scope === 'root' && !/^--(color-parasol-|color-mode-|text)/.test(name))
	.map(([name]) => name)

const typeOf = new Map(tokenList.map((entry) => [entry.name, entry.type]))

export const SHADCN_TOKENS: ShadcnToken[] = Object.keys(USE)
	.filter((name) => BRIDGE_NAMES.includes(name) || OWNED.includes(name))
	.map((name) => ({
		name,
		use: USE[name],
		kind: typeOf.get(name) === 'dimension' ? 'length' : 'color',
	}))

export const SHADCN_TOKEN_NAMES = new Set(SHADCN_TOKENS.map((token) => token.name))
