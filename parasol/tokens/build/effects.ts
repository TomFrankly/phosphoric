/**
 * Theme effects (t117): the extra visual layers a user can turn up, down or off on a theme that
 * offers them (glow, a CRT screen, a terminal font). Not tokens and not flourishes: a flourish is
 * our decision for everyone, compiled to its default; an effect is the user's, at runtime.
 *
 *   tokens/effects.json            the registry: each effect's levels (a few CSS values each),
 *                                  its moving parts, rule waivers and the CSS file it ships
 *   tokens/effects/<id>.css        its rule, keyed on `:root[data-parasol-fx-<id>]`
 *   resolver.json theme metadata   which effects a theme offers, its presets and default preset
 *
 * buildEffects() checks all three and writes generated/effects.ts (the metadata the app and the
 * design tools read) and generated/effects.css (every effect in `@layer effect`, screen only,
 * off under forced colours, moving parts stopped under reduced motion). Pure TS, like the rest
 * of the generator (rule R1); cli.mjs reads the files.
 */
import { HEADER_TEXT, tsLiteral } from './shared'
import { EXT, TokenError, type ResolverDoc } from './types'

/** The rules an effect may waive, on purpose and within a limit. Every other rule always holds. */
export const EFFECT_RULES = {
	'no-text-blur': 'Text is never blurred: blur costs legibility and its contrast can’t be measured.',
} as const

/**
 * Where an effect's CSS blurs (design rule 33). `text`: a `filter: blur()` anywhere, or a
 * `backdrop-filter` on the screen overlay (#parasol-fx-screen lies over every text, so blurring
 * behind it blurs the text): that needs a no-text-blur waiver. `glass`: a `backdrop-filter` on a
 * panel, which blurs what's behind the panel and leaves its own text sharp. Glass is allowed:
 * theme:check measures the panel's text over the worst backdrop. It needs its Solid fallback:
 * opaque under prefers-reduced-transparency (forced colours already turn every effect off).
 */
export function blurUses(css: string): { text: string[]; glass: string[] } {
	const src = css.replace(/\/\*[\s\S]*?\*\//g, '')
	const out = { text: [] as string[], glass: [] as string[] }
	const stack: string[] = []
	let start = 0
	for (let i = 0; i < src.length; i++) {
		const ch = src[i]
		if (ch === '{') {
			stack.push(src.slice(start, i).split(/[;}]/).pop().trim())
			start = i + 1
		} else if (ch === '}' || ch === ';') {
			const decl = src.slice(start, i).trim()
			const m = /^([\w-]+)\s*:\s*([\s\S]*)$/.exec(decl)
			if (m && /blur\(/.test(m[2])) {
				const selector = stack.filter((s) => !s.startsWith('@')).join(' ')
				const glass = m[1] === 'backdrop-filter' || m[1] === '-webkit-backdrop-filter'
				;(glass && !selector.includes('#parasol-fx-screen') ? out.glass : out.text).push(`${selector} { ${m[1]} }`)
			}
			if (ch === '}') stack.pop()
			start = i + 1
		}
	}
	return out
}
export type EffectRule = keyof typeof EFFECT_RULES

/** A property that picks a font: `font`, `font-family`, `--font-family` or a `--…-font` variable. */
const FONT_PROP = /^(font|font-family|--font-family|--[\w-]*-font)$/

/** Every declaration in `css`, with the selector it sits under (at-rules left out of the selector). */
export function declarations(css: string): { selector: string; prop: string; value: string }[] {
	const src = css.replace(/\/\*[\s\S]*?\*\//g, '')
	const out: { selector: string; prop: string; value: string }[] = []
	const stack: string[] = []
	let start = 0
	for (let i = 0; i < src.length; i++) {
		const ch = src[i]
		if (ch === '{') {
			stack.push(src.slice(start, i).split(/[;}]/).pop().trim())
			start = i + 1
		} else if (ch === '}' || ch === ';') {
			const m = /^([\w-]+)\s*:\s*([\s\S]*)$/.exec(src.slice(start, i).trim())
			if (m) out.push({ selector: stack.filter((x) => !x.startsWith('@')).join(' '), prop: m[1], value: m[2].trim() })
			if (ch === '}') stack.pop()
			start = i + 1
		}
	}
	return out
}

/**
 * The font settings an effect may preset (design rule 67). A font that can't be metric-matched to
 * the App font is never a theme's own (a monospace one can't: its widths differ from Geist's per
 * string, not by one factor). An effect may only switch a setting the user has, the App font
 * (`app`) or the Editor font (`editor`), to a choice that setting offers. The theme check then
 * renders the base theme in the same font, and holds the theme to everything else.
 */
export const EFFECT_FONTS = ['app', 'editor'] as const
export type EffectFont = (typeof EFFECT_FONTS)[number]

export interface EffectLevelDoc {
	label?: string
	/** `--parasol-fx-<effect>-<name>: <value>` while this level is on. */
	vars?: Record<string, string>
}

export interface EffectDoc {
	label: string
	what: string
	/** `toggle`: one level, `on`. `level`: two or three named steps. Off is always there. */
	kind: 'toggle' | 'level'
	levels: Record<string, EffectLevelDoc>
	/** A file under tokens/, `effects/glow.css`. */
	css?: string
	/** A JS piece the app loads on demand while the effect is on (the app maps the name to its own module). */
	script?: string
	/** The parts that move. They stop under reduced motion; an effect that animates must name them. */
	moving?: string[]
	/**
	 * What it lays over text, for the contrast check: a colour token at the alpha one of its vars
	 * holds (`{ "color": "accent.primary", "alpha": "tint" }`), and the var that caps how far it
	 * darkens (`"darken": "max-alpha"`; the tint's alpha when it names none).
	 */
	overlay?: { color: string; alpha: string; darken?: string }
	waives?: { rule: string; why: string; limit: Record<string, string> }[]
	/** Its counterpart in the iOS app, or why there is none. */
	ios?: string
	/**
	 * The font setting it presets (EFFECT_FONTS): its CSS then sets fonts and nothing else. An
	 * effect that sets a font must say which setting it stands in for.
	 */
	font?: EffectFont
}

export interface EffectsDoc {
	$description?: string
	/** Rules several effects share (one text-shadow or filter that more than one adds to), first in effects.css. */
	css?: string
	/**
	 * The mark on every element an effect adds to the page (`attr`, a `data-parasol-fx-*` attribute):
	 * decoration out of the layout, which theme:check leaves out by this mark, not by name.
	 */
	layers?: { attr: string; what?: string }
	/**
	 * The mark on the settings that show only while a theme offers effects (`attr`, a
	 * `data-parasol-fx-*` attribute): the theme's content, which theme:check doesn't count as layout.
	 */
	controls?: { attr: string; what?: string }
	effects: Record<string, EffectDoc>
}

/** A theme's offer, from resolver.json: `"effects": { "offers": [...], "default": "subtle", "presets": {...} }`. */
export interface ThemeEffectsDoc {
	offers: string[]
	default: string
	presets: Record<string, { label?: string; values: Record<string, string> }>
}

export interface Effect {
	id: string
	label: string
	what: string
	kind: 'toggle' | 'level'
	/** Level ids in order, without `off`. */
	levels: string[]
	levelLabels: Record<string, string>
	vars: Record<string, Record<string, string>>
	moving: string[]
	script?: string
	/** It draws in the screen overlay (#parasol-fx-screen): it has a script, or CSS that targets it. */
	screen: boolean
	overlay?: { color: string; alpha: string; darken?: string }
	waives: { rule: EffectRule; why: string; limit: Record<string, string> }[]
	ios?: string
	/** The font setting it presets (EffectDoc.font). */
	font?: EffectFont
	css: string
}

export interface ThemeEffects {
	offers: string[]
	default: string
	/** Preset ids in order; `off` is always first and turns everything off. */
	presets: string[]
	presetLabels: Record<string, string>
	/** Per preset, every offered effect's value (`off` or a level). */
	values: Record<string, Record<string, string>>
}

export interface EffectSet {
	/** The shared rules (EffectsDoc.css). */
	css: string
	/** The attribute that marks an effect layer (EffectsDoc.layers). */
	layerAttr: string
	/** The attribute that marks the effects' own settings (EffectsDoc.controls). */
	controlsAttr: string
	effects: Effect[]
	themes: Record<string, ThemeEffects>
}

export interface EffectSources {
	resolver: ResolverDoc
	effects: EffectsDoc
	/** Each effect's CSS file, by its path under tokens/. */
	css: Record<string, string>
	themeModifier?: string
}

export const EFFECT_FILES = ['effects.ts', 'effects.css'] as const
export type EffectFile = (typeof EFFECT_FILES)[number]

const ID = /^[a-z][a-z0-9-]*$/
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const num = (v: string) => Number.parseFloat(v)
const unit = (v: string) => v.trim().replace(/^-?[\d.]+/, '')

/** The CSS files the registry names, for cli.mjs to read. */
export function effectCssFiles(doc: EffectsDoc): string[] {
	return [...(doc.css ? [doc.css] : []), ...Object.values(doc.effects ?? {}).flatMap((e) => (e.css ? [e.css] : []))]
}

function parseEffect(id: string, e: EffectDoc, css: Record<string, string>): Effect {
	const at = `effects.json: ${id}`
	if (!ID.test(id)) throw new TokenError(`${at}: an effect id is lowercase letters, digits and dashes`)
	if (!e.label || !e.what) throw new TokenError(`${at} needs a label and a what`)
	if (e.kind !== 'toggle' && e.kind !== 'level') throw new TokenError(`${at}: kind must be toggle or level`)
	const levels = Object.keys(e.levels ?? {})
	if (levels.includes('off')) throw new TokenError(`${at}: off is every effect's first level; don't list it`)
	if (e.kind === 'toggle' && (levels.length !== 1 || levels[0] !== 'on')) throw new TokenError(`${at}: a toggle has one level, on`)
	if (e.kind === 'level' && (levels.length < 2 || levels.length > 3)) throw new TokenError(`${at}: a level effect has two or three levels`)
	const vars: Effect['vars'] = {}
	for (const level of levels) {
		if (!ID.test(level)) throw new TokenError(`${at}: level ${level} isn't a valid id`)
		vars[level] = {}
		for (const [name, value] of Object.entries(e.levels[level].vars ?? {})) {
			if (!ID.test(name)) throw new TokenError(`${at} ${level}: var ${name} isn't a valid name`)
			if (typeof value !== 'string' || !value.trim()) throw new TokenError(`${at} ${level}: var ${name} needs a CSS value`)
			vars[level][name] = value
		}
	}
	const names = new Set(levels.flatMap((l) => Object.keys(vars[l])))
	for (const level of levels) for (const name of names) if (!(name in vars[level])) throw new TokenError(`${at} ${level} is missing var ${name}: every level sets the same vars`)

	const text = e.css ? css[e.css] : ''
	if (e.css && text === undefined) throw new TokenError(`${at}: ${e.css} wasn't loaded`)
	const moving = e.moving ?? []
	if (/@keyframes|animation\s*:|transition\s*:/.test(text) && !moving.length) throw new TokenError(`${at}: its CSS moves, so it must name its moving parts (moving)`)
	if (e.script && !ID.test(e.script)) throw new TokenError(`${at}: script ${e.script} isn't a valid module name`)

	const waives: Effect['waives'] = []
	for (const w of e.waives ?? []) {
		if (!(w.rule in EFFECT_RULES)) throw new TokenError(`${at} waives ${w.rule}, which isn't a rule (${Object.keys(EFFECT_RULES).join(', ')})`)
		if (!w.why) throw new TokenError(`${at}: its ${w.rule} waiver needs a why`)
		const limit = Object.entries(w.limit ?? {})
		if (!limit.length) throw new TokenError(`${at}: its ${w.rule} waiver needs a limit`)
		for (const [name, max] of limit) {
			if (!names.has(name)) throw new TokenError(`${at}: its ${w.rule} limit names ${name}, which no level sets`)
			for (const level of levels) {
				const v = vars[level][name]
				if (unit(v) !== unit(max) || !(num(v) <= num(max))) throw new TokenError(`${at} ${level}: ${name} ${v} is over its ${w.rule} limit ${max}`)
			}
		}
		waives.push({ rule: w.rule as EffectRule, why: w.why, limit: w.limit })
	}
	const blur = blurUses(text)
	if (blur.text.length && !waives.some((w) => w.rule === 'no-text-blur')) throw new TokenError(`${at}: its CSS blurs text (${blur.text[0]}), which needs a no-text-blur waiver with a limit`)
	if (blur.glass.length && !/prefers-reduced-transparency/.test(text) && !/backdrop-filter\s*:\s*var\(--parasol-glass-/.test(text))
		throw new TokenError(`${at}: its glass (${blur.glass[0]}) needs a Solid fallback: an @media (prefers-reduced-transparency: reduce) rule, or the --parasol-glass-* tokens`)

	const decls = declarations(text)
	const fontDecls = decls.filter((d) => FONT_PROP.test(d.prop))
	if (e.font !== undefined && !(EFFECT_FONTS as readonly string[]).includes(e.font)) throw new TokenError(`${at}: font ${e.font} isn't a font setting (${EFFECT_FONTS.join(', ')})`)
	if (fontDecls.length && !e.font)
		throw new TokenError(`${at}: its CSS sets a font (${fontDecls[0].selector} { ${fontDecls[0].prop} }); say which font setting it presets with "font": ${EFFECT_FONTS.map((f) => `"${f}"`).join(' or ')} (design rule 67)`)
	if (e.font) {
		const other = decls.find((d) => !FONT_PROP.test(d.prop))
		if (other) throw new TokenError(`${at}: a font effect sets fonts and nothing else, but sets ${other.prop} (${other.selector})`)
		if (!fontDecls.length) throw new TokenError(`${at}: font ${e.font}, but its CSS sets no font`)
		if (Object.values(vars).some((v) => Object.keys(v).length) || e.script || e.overlay || moving.length) throw new TokenError(`${at}: a font effect has no vars, script, overlay or moving parts`)
	}

	if (e.overlay) {
		if (!e.overlay.color || !names.has(e.overlay.alpha)) throw new TokenError(`${at}: overlay needs a colour token and the var that holds its alpha`)
		if (e.overlay.darken !== undefined && !names.has(e.overlay.darken)) throw new TokenError(`${at}: overlay darken names ${e.overlay.darken}, which isn't one of its vars`)
		for (const level of levels) {
			for (const name of [e.overlay.alpha, e.overlay.darken ?? e.overlay.alpha]) {
				const a = num(vars[level][name])
				if (!(a >= 0 && a <= 1)) throw new TokenError(`${at} ${level}: overlay ${name} ${vars[level][name]} must be 0 to 1`)
			}
		}
	}
	return {
		id,
		label: e.label,
		what: e.what,
		kind: e.kind,
		levels,
		levelLabels: Object.fromEntries(levels.map((l) => [l, e.levels[l].label ?? title(l)])),
		vars,
		moving,
		script: e.script,
		screen: !!e.script || text.includes('#parasol-fx-screen'),
		overlay: e.overlay,
		waives,
		ios: e.ios,
		...(e.font ? { font: e.font } : {}),
		css: text.trim(),
	}
}

function parseTheme(theme: string, doc: ThemeEffectsDoc, byId: Map<string, Effect>): ThemeEffects {
	const at = `resolver: theme ${theme}'s effects`
	const offers = doc.offers ?? []
	if (!offers.length) throw new TokenError(`${at} offer nothing; leave effects out instead`)
	for (const id of offers) if (!byId.has(id)) throw new TokenError(`${at} offer ${id}, which effects.json doesn't have`)
	const given = Object.entries(doc.presets ?? {})
	if (!given.length) throw new TokenError(`${at} need at least one preset besides off`)
	const values: ThemeEffects['values'] = { off: Object.fromEntries(offers.map((id) => [id, 'off'])) }
	const presetLabels: Record<string, string> = { off: 'Off' }
	for (const [preset, p] of given) {
		if (preset === 'off' || preset === 'custom' || !ID.test(preset)) throw new TokenError(`${at}: ${preset} can't be a preset id`)
		for (const [id, level] of Object.entries(p.values ?? {})) {
			if (!offers.includes(id)) throw new TokenError(`${at}: preset ${preset} sets ${id}, which the theme doesn't offer`)
			if (level !== 'off' && !byId.get(id).levels.includes(level)) throw new TokenError(`${at}: preset ${preset} sets ${id} to ${level}, which isn't one of its levels`)
		}
		values[preset] = Object.fromEntries(offers.map((id) => [id, p.values?.[id] ?? 'off']))
		presetLabels[preset] = p.label ?? title(preset)
	}
	if (!(doc.default in values)) throw new TokenError(`${at}: default ${doc.default} isn't a preset`)
	// A waiver is a choice a user makes, never one we make for them.
	for (const [id, level] of Object.entries(values[doc.default])) {
		if (level !== 'off' && byId.get(id).waives.length) throw new TokenError(`${at}: the default preset turns on ${id}, which waives a rule; a waiver is never a theme's default`)
	}
	return { offers, default: doc.default, presets: Object.keys(values), presetLabels, values }
}

export function resolveEffects(sources: EffectSources): EffectSet {
	const effects = Object.entries(sources.effects.effects ?? {}).map(([id, e]) => parseEffect(id, e, sources.css))
	const byId = new Map(effects.map((e) => [e.id, e]))
	const mod = sources.resolver.modifiers?.[sources.themeModifier ?? 'theme']
	const names = Object.keys(mod?.contexts ?? {})
	const given: Record<string, any> = mod?.$extensions?.[EXT]?.themes ?? {}
	const themes: EffectSet['themes'] = {}
	for (const theme of names) if (given[theme]?.effects) themes[theme] = parseTheme(theme, given[theme].effects, byId)
	const shared = sources.effects.css ? sources.css[sources.effects.css] : ''
	if (shared === undefined) throw new TokenError(`effects.json: ${sources.effects.css} wasn't loaded`)
	const marks = { layers: sources.effects.layers?.attr ?? DEFAULT_LAYER_ATTR, controls: sources.effects.controls?.attr ?? DEFAULT_CONTROLS_ATTR }
	for (const [name, a] of Object.entries(marks)) {
		if (!/^data-parasol-fx-[a-z][a-z0-9-]*$/.test(a)) throw new TokenError(`effects.json: ${name}.attr ${a} must be a data-parasol-fx-* attribute`)
		if (effects.some((e) => e.id === a.slice('data-parasol-fx-'.length))) throw new TokenError(`effects.json: ${name}.attr ${a} is an effect's own attribute`)
	}
	if (marks.layers === marks.controls) throw new TokenError('effects.json: layers and controls need marks of their own')
	return { css: shared.trim(), layerAttr: marks.layers, controlsAttr: marks.controls, effects, themes }
}

const attr = (id: string) => `data-parasol-fx-${id}`
/** The layer mark when effects.json names none. */
export const DEFAULT_LAYER_ATTR = 'data-parasol-fx-layer'
/** The controls mark when effects.json names none. */
export const DEFAULT_CONTROLS_ATTR = 'data-parasol-fx-controls'

export function emitEffectsCss(set: EffectSet): string {
	const out: string[] = [`/* ${HEADER_TEXT} */`, '', '@layer effect {']
	// Screen only, and never under forced colours: the user asked the OS for plain colours.
	out.push('\t@media screen and (forced-colors: none) {')
	if (set.css) for (const line of set.css.split('\n')) out.push(line ? `\t\t${line}` : '')
	for (const e of set.effects) {
		for (const level of e.levels) {
			const decls = Object.entries(e.vars[level])
			if (!decls.length) continue
			out.push(`\t\t:root[${attr(e.id)}='${level}'] {`)
			for (const [name, value] of decls) out.push(`\t\t\t--parasol-fx-${e.id}-${name}: ${value};`)
			out.push('\t\t}')
		}
		if (e.css) {
			out.push(`\t\t/* ${e.id}: ${e.label} */`)
			for (const line of e.css.split('\n')) out.push(line ? `\t\t${line}` : '')
		}
	}
	out.push('\t}')
	// Moving parts carry .parasol-fx-moving; reduced motion (the OS, or the app's Disable animations,
	// which the app mirrors as data-parasol-motion) stops them rather than slowing them.
	const stop = '\t\t\tanimation: none !important;\n\t\t\ttransition: none !important;'
	out.push('\t@media (prefers-reduced-motion: reduce) {', '\t\t.parasol-fx-moving {', stop, '\t\t}', '\t}')
	out.push("\t:root[data-parasol-motion='reduced'] .parasol-fx-moving {", stop.replace(/\t\t\t/g, '\t\t'), '\t}')
	// The layers are placed inline (shared/effects), so print and forced colours hide them here.
	out.push('\t@media print, (forced-colors: active) {', `\t\t[${set.layerAttr}] {`, '\t\t\tdisplay: none !important;', '\t\t}', '\t}')
	out.push('}', '')
	return out.join('\n')
}

export function emitEffectsTs(set: EffectSet): string {
	const effects = Object.fromEntries(
		set.effects.map((e) => [
			e.id,
			{
				label: e.label,
				what: e.what,
				kind: e.kind,
				levels: e.levels,
				levelLabels: e.levelLabels,
				vars: e.vars,
				moving: e.moving,
				script: e.script,
				screen: e.screen,
				overlay: e.overlay,
				waives: e.waives,
				ios: e.ios,
				...(e.font ? { font: e.font } : {}),
			},
		]),
	)
	return `// ${HEADER_TEXT}
import type { Theme } from './themes'

/**
 * Theme effects (tokens/effects.json): each one's levels, the CSS values a level sets
 * (\`--parasol-fx-<effect>-<var>\`), its moving parts and any rule it waives. A level is on while
 * \`<html data-parasol-fx-<effect>="<level>">\` is set; effects.css holds the rules.
 */
export const effects = ${tsLiteral(effects)} as const
export type EffectId = keyof typeof effects
/** An effect's value: \`off\` or one of its levels. */
export type EffectValue = 'off' | (typeof effects)[EffectId]['levels'][number]
export type EffectValues = Partial<Record<EffectId, string>>

export type ThemeEffects = {
	readonly offers: readonly EffectId[]
	readonly default: string
	/** \`off\` first. */
	readonly presets: readonly string[]
	readonly presetLabels: Readonly<Record<string, string>>
	readonly values: Readonly<Record<string, EffectValues>>
}

/** The themes that offer effects (resolver.json), with their presets. A theme not listed offers none. */
export const themeEffects: Partial<Record<Theme, ThemeEffects>> = ${tsLiteral(set.themes)}

/** The rules an effect may waive (effects.ts EFFECT_RULES). */
export const effectRules = ${tsLiteral(EFFECT_RULES)} as const

/** The attribute that turns an effect's level on. */
export const effectAttr = (id: EffectId): string => \`data-parasol-fx-\${id}\`

/**
 * The mark on every element an effect adds to the page to draw in (effects.json \`layers\`):
 * decoration, aria-hidden and fixed or absolute. The theme check leaves marked layers out.
 */
export const effectLayerAttr = ${tsLiteral(set.layerAttr)}

/**
 * The mark on the settings that show only while a theme offers effects (effects.json
 * \`controls\`): the theme's content. The theme check compares them only with a base that shows
 * them too, and lets the boxes around them grow by their height.
 */
export const effectControlsAttr = ${tsLiteral(set.controlsAttr)}
`
}

export function buildEffects(sources: EffectSources): { set: EffectSet; files: Record<EffectFile, string> } {
	const set = resolveEffects(sources)
	return { set, files: { 'effects.ts': emitEffectsTs(set), 'effects.css': emitEffectsCss(set) } }
}
