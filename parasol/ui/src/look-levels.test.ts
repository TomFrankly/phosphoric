// The look's backdrop levels per theme: for every theme and panel level, the strongest
// backdrop strength that keeps every text in the sidebar and the main area at its floor, over the
// theme's own backdrop colours. Writes look-levels.ts when run with UPDATE_LOOK_LEVELS=1.
import { describe, expect, it } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { themes, tokens, type Theme } from '@parasolui/tokens'
import { OPEN, PANELS, STRENGTHS, STRENGTH_ORDER, TONES, contrast, parseColor, oklch, relight, solveTone, toneFill, worstShare, type PanelLevel, type Rgb, type Strength, type Tone, type ToneText } from './look-contrast'
import { lookStrengthCap, lookStrengthCapOpenSidebar, lookToneCap } from './look-levels'

const tok = (path: string, t: Theme) => parseColor((tokens as Record<string, { values: Record<Theme, string> }>)[path].values[t])

/** The backdrop's hues, as the theme's hues.css draws them: --parasol-hue-<name> in OKLCH. */
const BACKDROP_HUES = ['pink', 'sky'] as const
const huesCss = readFileSync(resolve(__dirname, '../../tokens/generated/hues.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
function hueVars(t: Theme): Record<string, string> {
	const vars: Record<string, string> = {}
	for (const block of huesCss.split('}')) {
		const [sel, body] = block.split('{')
		if (!body) continue
		const sels = sel.split(',').map((s) => s.trim())
		if (!sels.includes(':root') && !sels.includes(`.ui-lab-${t}`)) continue
		for (const m of body.matchAll(/(--parasol-hue-[\w-]+):\s*([^;]+);/g)) vars[m[1]] = m[2].trim()
	}
	return vars
}
function hue(t: Theme, name: string): Rgb {
	const v = hueVars(t)
	return oklch(Number(v['--parasol-hue-l-solid']), Number(v[`--parasol-hue-${name}-c`]), Number(v[`--parasol-hue-${name}-h`]))
}

function caps(t: Theme) {
	const window = tok('sidebar.bg', t)
	const colors = [tok('accent.primary', t), ...BACKDROP_HUES.map((h) => hue(t, h))]
	const panels = [
		{ bg: tok('sidebar.bg', t), texts: [{ fg: tok('sidebar.foreground', t), floor: 7 }, { fg: tok('text.muted-foreground', t), floor: 4.5 }] },
	]
	// The main area is always solid, so only the sidebar's text sits on a see-through panel.
	const out = {} as Record<PanelLevel, string>
	for (const p of Object.keys(PANELS) as PanelLevel[]) {
		const ok = STRENGTH_ORDER.filter((s) => worstShare(window, colors, panels, p, s) >= 0.999)
		out[p] = ok.at(-1) ?? 'none'
	}
	// Sidebar: Window — the sidebar's text straight on the backdrop.
	const open = STRENGTH_ORDER.filter((s) => worstShare(window, colors, [panels[0]], OPEN, s) >= 0.999)
	return { panels: out, open: open.at(-1) ?? 'none' }
}

/** Each tone in a theme: its text, worked out at the strongest backdrop it allows (so the same
 *  colours hold at every weaker one), or null when the tone can't keep its text readable. */
function tones(t: Theme) {
	const bg = tok('surface.bg-0', t)
	const floor = (fg: Rgb, most: number, least = 0) => Math.max(least, Math.min(most, contrast(fg, bg)))
	const floors = { text: floor(tok('text.foreground', t), 7), muted: floor(tok('text.muted-foreground', t), 4.5), subtle: floor(tok('text.subtle-foreground', t), 4.5, 3) }
	const accent = tok('accent.primary', t)
	const backdrop = [accent, ...BACKDROP_HUES.map((h) => hue(t, h))]
	const texts = [tok('text.foreground-strong', t), bg]
	const out = {} as Record<Tone, { cap: Strength | 'none'; text: ToneText; colors: Rgb[] } | null>
	for (const tone of Object.keys(TONES) as Tone[]) {
		const fill = toneFill(tone, accent, tok('sidebar.bg', t))
		let best: { cap: Strength | 'none'; text: ToneText; colors: Rgb[] } | null = null
		const colors = backdrop.map((c) => relight(c, fill))
		for (const s of [null, ...STRENGTH_ORDER] as (Strength | null)[]) {
			const text = solveTone(fill, texts, backdrop.map((c) => relight(c, fill)), s, floors)
			if (!text) break
			best = { cap: s ?? 'none', text, colors }
		}
		out[tone] = best
	}
	return out
}

const hex = (c: Rgb) => '#' + c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
const pct = (n: number) => `${Math.round(n * 100)}%`

describe('look levels', () => {
	const toneTable = Object.fromEntries(themes.map((t) => [t, tones(t)])) as Record<Theme, ReturnType<typeof tones>>
	const toneCaps = Object.fromEntries(themes.map((t) => [t, Object.fromEntries(Object.entries(toneTable[t]).map(([k, v]) => [k, v ? v.cap : null]))]))

	const all = Object.fromEntries(themes.map((t) => [t, caps(t)]))
	const table = Object.fromEntries(themes.map((t) => [t, all[t].panels])) as Record<Theme, Record<PanelLevel, string>>
	const open = Object.fromEntries(themes.map((t) => [t, all[t].open])) as Record<Theme, string>

	it('solid panels allow every strength in every theme', () => {
		for (const t of themes) expect(table[t].solid, t).toBe('bold')
	})

	it('match look-levels.ts (UPDATE_LOOK_LEVELS=1 npx vitest run packages/ui/src/look-levels.test.ts writes it)', () => {
		if (process.env.UPDATE_LOOK_LEVELS) {
			const rows = themes.map((t) => `\t${t}: { ${Object.entries(table[t]).map(([k, v]) => `${k}: '${v}'`).join(', ')} },`)
			writeFileSync(
				resolve(__dirname, 'look-levels.ts'),
				`// Generated by look-levels.test.ts (UPDATE_LOOK_LEVELS=1). Do not edit.\n// The strongest backdrop each panel level allows in each theme, so every text keeps its floor\n// (look-contrast.ts). 'none': no backdrop with those panels.\nimport type { Theme } from '@parasolui/tokens/themes'\nimport type { PanelLevel, Strength } from './look-contrast'\n\nexport const lookStrengthCap: Record<Theme, Record<PanelLevel, Strength | 'none'>> = {\n${rows.join('\n')}\n}\n\n// With Sidebar: Window, the sidebar's text sits straight on the backdrop: the strongest each theme allows.\nexport const lookStrengthCapOpenSidebar: Record<Theme, Strength | 'none'> = {\n${themes.map((t) => `\t${t}: '${open[t]}',`).join('\n')}\n}\n\n// Each tone (look-contrast.ts TONES) per theme: the strongest backdrop it allows ('none': no backdrop),\n// or null when the theme can't keep text readable on it, so the tone is off.\nexport const lookToneCap: Record<Theme, Record<Tone, Strength | 'none' | null>> = {\n${themes.map((t) => `\t${t}: { ${Object.entries(toneCaps[t]).map(([k, v]) => `${k}: ${v === null ? 'null' : `'${v}'`}`).join(', ')} },`).join('\n')}\n}\n`.replace("import type { PanelLevel, Strength } from './look-contrast'", "import type { PanelLevel, Strength, Tone } from './look-contrast'"),
			)
			const blocks = themes.map((t) => {
				const sel = t === 'light' ? ':root' : `:root.parasol-${t}`
				const vars = Object.entries(toneTable[t]).flatMap(([k, v]) =>
					v ? [`\t--parasol-tone-${k}-bg: ${hex(v.text.fill)};`, `\t--parasol-tone-${k}-fg: ${hex(v.text.text)};`, `\t--parasol-tone-${k}-muted: ${pct(v.text.muted)};`, `\t--parasol-tone-${k}-subtle: ${pct(v.text.subtle)};`, ...v.colors.map((c, i) => `\t--parasol-tone-${k}-c${i + 1}: ${hex(c)};`)] : [],
				)
				return `${sel} {\n${vars.join('\n')}\n}`
			})
			writeFileSync(
				resolve(__dirname, '../styles/look-tones.css'),
				`/* Generated by packages/ui/src/look-levels.test.ts (UPDATE_LOOK_LEVELS=1). Do not edit.\n * Each theme's tones (look-contrast.ts): the fill, its text (the theme's strongest text or its page\n * colour), and how far muted and subtle text sit from the fill toward that text. look.css maps\n * them onto a surface's tokens. A tone a theme can't keep readable is left out (lookToneCap: null). */\n\n${blocks.join('\n\n')}\n`,
			)
			return
		}
		expect(lookStrengthCap).toEqual(table)
		expect(lookStrengthCapOpenSidebar).toEqual(open)
		expect(lookToneCap).toEqual(toneCaps)
	})

	it('uses the CSS’s numbers', () => {
		const css = readFileSync(resolve(__dirname, '../styles/look.css'), 'utf8')
		for (const [s, a] of Object.entries(STRENGTHS)) expect(css, s).toMatch(new RegExp(`data-parasol-backdrop-strength='${s}'\\][^}]*--parasol-look-strength: ${a * 100}%`))
		for (const [p, { keep, saturate }] of Object.entries(PANELS)) {
			if (p === 'solid') continue
			expect(css, p).toMatch(new RegExp(`data-parasol-panels='${p}'\\][^}]*--parasol-look-panel-keep: ${Math.round(keep * 100)}%`))
			if (saturate !== 1) expect(css, p).toMatch(new RegExp(`data-parasol-panels='${p}'\\][^}]*saturate\\(${saturate}\\)`))
		}
		for (const h of BACKDROP_HUES) expect(css).toContain(`var(--parasol-hue-${h})`)
	})
})
