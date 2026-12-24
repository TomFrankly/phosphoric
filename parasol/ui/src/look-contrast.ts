/**
 * The contrast sums behind the look's backdrop levels. A backdrop is the
 * window colour with the theme's colours laid over it at the strength's alpha; a see-through panel
 * keeps `keep` of its own colour over that, after the panel's saturate(). Text in the panel must
 * keep its contrast floor over the worst point of the backdrop. look-levels.test.ts runs this for
 * every theme and writes the strongest level each panel level allows (look-levels.ts).
 *
 * The numbers here are the CSS's numbers (styles/look.css); the test checks they match.
 */

export type Rgb = [number, number, number]

/** Each strength's peak alpha of a backdrop colour over the window. */
export const STRENGTHS = { subtle: 0.12, medium: 0.24, bold: 0.42 } as const
export type Strength = keyof typeof STRENGTHS
export const STRENGTH_ORDER: Strength[] = ['subtle', 'medium', 'bold']

/** Each panel level: how much of the panel's colour stays, and the saturate() behind it. */
export const PANELS = {
	solid: { keep: 1, saturate: 1 },
	tint: { keep: 0.9, saturate: 1 },
	glass: { keep: 0.82, saturate: 1.5 },
	frost: { keep: 0.68, saturate: 1.8 },
} as const
export type PanelLevel = keyof typeof PANELS
/** A sidebar with no fill of its own, on the window (the look's Sidebar: Window). */
export const OPEN = { keep: 0, saturate: 1 } as const

/** Where two gradients overlap their alphas can add a little; checked with this much to spare. */
export const OVERLAP = 1.15

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

/** `#rgb`, `#rrggbb`, `rgb(…)`, `hsl(…)` or `oklch(L C H)` to sRGB 0–1. */
export function parseColor(css: string): Rgb {
	const s = css.trim()
	if (s.startsWith('#')) {
		const h = s.length === 4 ? [...s.slice(1)].map((c) => c + c).join('') : s.slice(1, 7)
		return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb
	}
	const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(s)
	if (rgb) return [1, 2, 3].map((i) => Number(rgb[i]) / 255) as Rgb
	const hsl = /^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/.exec(s)
	if (hsl) {
		const [h, sat, l] = [Number(hsl[1]), Number(hsl[2]) / 100, Number(hsl[3]) / 100]
		const f = (n: number) => {
			const k = (n + h / 30) % 12
			return l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
		}
		return [f(0), f(8), f(4)]
	}
	const ok = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/.exec(s)
	if (ok) return oklch(Number(ok[1]) / (ok[2] ? 100 : 1), Number(ok[3]), Number(ok[4]))
	throw new Error(`look-contrast: can't read color ${css}`)
}

/** OKLCH to sRGB (gamut-clipped). */
export function oklch(l: number, c: number, h: number): Rgb {
	const a = c * Math.cos((h * Math.PI) / 180)
	const b = c * Math.sin((h * Math.PI) / 180)
	const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
	const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
	const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
	const lin = [
		4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
		-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
		-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
	]
	return lin.map((v) => clamp01(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)) as Rgb
}

/** `a` over `b`, `t` of `a` (normal compositing and color-mix in srgb). */
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => v * t + b[i] * (1 - t)) as Rgb

/** CSS saturate(), the filter's matrix on sRGB values. */
export function saturate([r, g, b]: Rgb, s: number): Rgb {
	return [
		clamp01((0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b),
		clamp01((0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b),
		clamp01((0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b),
	]
}

const lum = (c: Rgb) => {
	const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export function contrast(a: Rgb, b: Rgb) {
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
	return (x + 0.05) / (y + 0.05)
}

/** A panel and the text in it. `floor` is the least contrast the text may drop to. */
export type PanelText = { bg: Rgb; texts: { fg: Rgb; floor: number }[] }

/** The least contrast, as a share of what the text must keep, of every text in every panel, over
 *  every backdrop colour at its peak. ≥ 1 passes. */
export function worstShare(window: Rgb, colors: Rgb[], panels: PanelText[], panel: PanelLevel | { keep: number; saturate: number }, strength: Strength) {
	const { keep, saturate: sat } = typeof panel === 'string' ? PANELS[panel] : panel
	let worst = Infinity
	for (const c of [window, ...colors]) {
		const behind = saturate(mix(c, window, Math.min(1, STRENGTHS[strength] * OVERLAP)), sat)
		for (const p of panels) {
			const under = mix(p.bg, behind, keep)
			for (const t of p.texts) {
				// A text already under its floor on the solid panel may not drop further than that.
				const need = Math.min(t.floor, contrast(t.fg, p.bg))
				worst = Math.min(worst, contrast(t.fg, under) / need)
			}
		}
	}
	return worst
}

/* ---- Tones (surfaces) ---------------------------------------------------------------------- *
 * A surface (the window, the sidebar, the main area, or any pane that opts in) can take a tone: a
 * fill made from the theme's accent. Its text is then worked out here, never picked by hand: the
 * main text is the theme's own strongest text or its page colour, whichever reads better, and
 * muted and subtle text are fixed steps between that and the fill. A tone a theme can't keep
 * readable is off for that theme. */

/** sRGB 0–1 to OKLCH. */
export function toOklch([r, g, b]: Rgb): [number, number, number] {
	const lin = [r, g, b].map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
	const l = Math.cbrt(0.4122214708 * lin[0] + 0.5363325363 * lin[1] + 0.0514459929 * lin[2])
	const m = Math.cbrt(0.2119034982 * lin[0] + 0.6806995451 * lin[1] + 0.1073969566 * lin[2])
	const s = Math.cbrt(0.0883024619 * lin[0] + 0.2817188376 * lin[1] + 0.6299787005 * lin[2])
	const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
	const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
	const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
	return [L, Math.hypot(a, bb), ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360]
}

/** The tones, lightest to darkest. Pale and Tinted mix the accent into the theme's sidebar colour;
 *  Deep and Darker are the accent's hue at a fixed lightness, whatever the theme. */
export const TONES = {
	pale: { mix: 0.1 },
	tinted: { mix: 0.22 },
	deep: { l: 0.3, c: 0.12 },
	darker: { l: 0.22, c: 0.1 },
} as const
export type Tone = keyof typeof TONES

export function toneFill(tone: Tone, accent: Rgb, base: Rgb): Rgb {
	const t = TONES[tone]
	if ('mix' in t) return mix(accent, base, t.mix)
	const [, c, h] = toOklch(accent)
	return oklch(t.l, Math.min(c, t.c), h)
}

/** Steps a muted or subtle text takes from the fill toward the main text (share of the text). */
export const MUTED_STEPS = [0.6, 0.68, 0.76, 0.84] as const
export const SUBTLE_STEPS = [0.45, 0.52, 0.6, 0.68, 0.76] as const
/** Hover and selected rows: the text colour at these shares over the surface. */
export const ROW_TINTS = { hover: 0.08, active: 0.14 } as const

export type ToneText = { fill: Rgb; text: Rgb; muted: number; subtle: number }

/** Works out a tone's text for one theme, over the backdrop at `strength` (null: no backdrop).
 *  `texts` are the theme's candidates for the main text; `floors` its contrast floors. Returns
 *  null when no text keeps every floor. */
export function solveTone(
	fill: Rgb,
	texts: Rgb[],
	backdrop: Rgb[],
	strength: Strength | null,
	floors: { text: number; muted: number; subtle: number },
): ToneText | null {
	const alpha = strength ? Math.min(1, STRENGTHS[strength] * OVERLAP) : 0
	const grounds = [fill, ...backdrop.map((c) => mix(c, fill, alpha))]
	const least = (fg: Rgb, extra = 0) =>
		Math.min(...grounds.flatMap((g) => [contrast(fg, g), contrast(fg, mix(fg, g, extra))]))
	const text = [...texts].sort((a, b) => least(b) - least(a))[0]
	if (least(text, ROW_TINTS.active) < floors.text) return null
	const muted = MUTED_STEPS.find((s) => least(mix(text, fill, s)) >= floors.muted)
	if (muted === undefined) return null
	const subtle = SUBTLE_STEPS.find((s) => s < muted && least(mix(text, fill, s)) >= floors.subtle) ?? muted
	return { fill, text, muted, subtle }
}

/** A backdrop colour on a toned surface: its hue at the tone's lightness, so the gradient shifts hue
 *  without lightening or darkening the surface under its text. */
export function relight(color: Rgb, fill: Rgb, maxChroma = 0.14): Rgb {
	const [l] = toOklch(fill)
	const [, c, h] = toOklch(color)
	return oklch(l, Math.min(c, maxChroma), h)
}
