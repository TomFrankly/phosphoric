/**
 * How strong a theme's interaction states and layers are: one table the theme generator solves
 * to (rules.ts) and the token checks hold every theme to (checks.ts), hand-made themes included.
 *
 * Every number is a contrast ratio against the page (surface.bg-0), measured on the colour the
 * browser paints. The targets come from the audit against pro apps (Linear, Notion, Klaviyo, Plain):
 * their row hover sits about 1.05–1.10:1 on the page in light and 1.08–1.14:1 in dark, and their
 * selected row 1.12–1.20:1 in light and 1.18–1.30:1 in dark. A hover never reads as strong as a
 * selection, and the open row never reads weaker than the row under the pointer.
 */
import { contrast, fromOklch, mix, over, toOklch, type Color, type Rgb } from './color'

export type Scheme = 'light' | 'dark'
export type Level = 'faithful' | 'standard' | 'high'
export type StateName = 'hover' | 'active' | 'opened' | 'selected'
type Band = { target: number; min: number; max: number }

/** surface.tint-hover, surface.tint-active, state.opened-mix and state.selected-mix on the page. */
const BANDS: Record<'normal' | 'high', Record<Scheme, Record<StateName, Band>>> = {
	normal: {
		light: {
			hover: { target: 1.07, min: 1.05, max: 1.11 },
			active: { target: 1.15, min: 1.12, max: 1.2 },
			opened: { target: 1.14, min: 1.1, max: 1.2 },
			selected: { target: 1.22, min: 1.18, max: 1.3 },
		},
		dark: {
			hover: { target: 1.1, min: 1.07, max: 1.15 },
			active: { target: 1.21, min: 1.16, max: 1.28 },
			opened: { target: 1.18, min: 1.14, max: 1.26 },
			selected: { target: 1.3, min: 1.25, max: 1.4 },
		},
	},
	// High contrast keeps states plainly visible: stronger, but the same order.
	high: {
		light: {
			hover: { target: 1.12, min: 1.09, max: 1.18 },
			active: { target: 1.26, min: 1.2, max: 1.34 },
			opened: { target: 1.24, min: 1.18, max: 1.32 },
			selected: { target: 1.38, min: 1.3, max: 1.5 },
		},
		dark: {
			hover: { target: 1.16, min: 1.12, max: 1.22 },
			active: { target: 1.32, min: 1.26, max: 1.4 },
			opened: { target: 1.3, min: 1.24, max: 1.38 },
			selected: { target: 1.48, min: 1.4, max: 1.6 },
		},
	},
}

export const stateBand = (scheme: Scheme, level: Level, state: StateName): Band => BANDS[level === 'high' ? 'high' : 'normal'][scheme][state]

/**
 * Each state at least this many times the one under it, so two never look alike: pressed over
 * hover, the open row over hover, and a selected row over the open one.
 */
export const STATE_STEP = 1.04

/** A solid fill that stands in for a hover or a quiet well (--muted, --accent): it must show on the page, and not shout. */
export const FILL_BAND = { min: 1.06, max: 1.3 }

/**
 * In a dark theme a menu, popover or toast sits at least this far above the page (OKLCH
 * lightness): Notion's #252525 menu on #191919 is +0.05, Linear's about +0.045. A shadow can't
 * lift a layer off a dark page; only a lighter fill can.
 */
export const DARK_LAYER_LIFT = 0.04

/**
 * Neighboring rungs of the text ladder: each at least this many times the contrast of the one
 * under it (body over muted over subtle), so two tiers never paint the same grey. The standard
 * ladder is solved to LADDER_STEP (1.25); this is the floor every level keeps, faithful included.
 */
export const TIER_STEP = 1.1

/**
 * Status colours (error, warning, success, info) at least this far apart in OKLCH hue, where both
 * have colour to tell apart, so a notice's tone reads without its icon.
 */
export const STATUS_HUE_GAP = 30
/** Under this OKLCH chroma a colour reads as grey: its hue can't tell it apart. */
export const GREY_CHROMA = 0.04

/**
 * The secondary button's fill on the page, and how far its hover and pressed fills step past it.
 * Dropbox Dash and GitHub dark buttons sit about 1.25–1.3:1 on the page; a light theme's grey
 * button about the same. Each state is at least BUTTON_STEP over the one under it, in the same
 * direction (away from the page), so hover and pressed never read as a step back.
 */
export const BUTTON_BAND: Record<Scheme, Band> = {
	light: { target: 1.28, min: 1.1, max: 1.4 },
	dark: { target: 1.3, min: 1.1, max: 1.45 },
}
export const BUTTON_STEP = 1.08

/**
 * Placeholder text sits at least a tier (TIER_STEP) under the muted text on the page, so an
 * empty field never looks filled.
 */
export const PLACEHOLDER_UNDER = 'text.muted-foreground'

/**
 * Colored text (links and status) on the page: at most this contrast in a dark theme, so it reads
 * as color and not as near-white (GitHub dark's #4493F8, #3FB950, #D29922 and #F85149 sit at
 * 5.5–7:1), and in every theme at least a tier (TIER_STEP) under the body text.
 */
export const COLOR_TEXT_MAX: Record<Level, number> = { faithful: 8, standard: 8, high: 11 }
/** Where the generator moves colored text that is too bright in a dark theme. */
export const COLOR_TEXT_TARGET = 7

/**
 * The dialog scrim's opacity: enough to set the dialog apart, light enough that the page behind
 * still reads as context (Linear's is about 20–40%).
 */
export const SCRIM_BAND: Record<Scheme, { target: number; min: number; max: number }> = {
	light: { target: 0.32, min: 0.2, max: 0.45 },
	dark: { target: 0.55, min: 0.4, max: 0.65 },
}

/** The OKLCH hue distance between two colours, 0–180. */
export function hueGap(a: Rgb, b: Rgb): number {
	const d = Math.abs(toOklch(a).h - toOklch(b).h) % 360
	return Math.min(d, 360 - d)
}

/** `color-mix(in oklab, top t, base)`, as the browser mixes it (opaque colours). */
export function mixOklab(base: Rgb, top: Rgb, t: number): Color {
	const lab = (c: Rgb) => {
		const o = toOklch(c)
		const r = (o.h * Math.PI) / 180
		return { l: o.l, a: o.c * Math.cos(r), b: o.c * Math.sin(r) }
	}
	const p = lab(base)
	const q = lab(top)
	const l = p.l + (q.l - p.l) * t
	const a = p.a + (q.a - p.a) * t
	const b = p.b + (q.b - p.b) * t
	return fromOklch({ l, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 })
}

/** A share of `ink` washed over `page` (color-mix(in srgb, ink s%, transparent) painted on it). */
export const washOver = (ink: Rgb, page: Rgb, share: number): Color => over({ ...ink, a: share }, page)

/**
 * The smallest share, in half-percent steps, at which `paint(share)` reaches `target` on the page.
 * The share as a CSS percentage: `7.5`.
 */
export function shareFor(page: Rgb, paint: (share: number) => Rgb, target: number): number {
	for (let p = 0.5; p <= 100; p += 0.5) if (contrast(paint(p / 100), page) >= target) return p
	return 100
}

/** A CSS percentage from a token value (`14%`, `14`); NaN when it isn't one. */
export const percentOf = (v: string | number | undefined): number => (typeof v === 'number' ? v : Number(/^\s*([\d.]+)%?\s*$/.exec(v ?? '')?.[1] ?? NaN))

export { mix }

/**
 * A data view's hairline (border.subtle, the rules between table cells and round cards) on the
 * page: at least this much, so a grid never washes out (Light's is 1.25:1; Warm Studio Light's was
 * 1.16), and never stronger than the main line (border.1), which it is a step quieter than.
 */
export const SUBTLE_LINE_MIN = 1.2

/**
 * The text selection (surface.selection) on the page: at least this much, so selected text shows.
 * Selected text keeps its own color (editor-doc.css), so the body text and links (ON_SELECTION)
 * keep their 4.5:1 floor on it, which caps how strong it can be: Dark's #3a4a5e (1.83:1) left its
 * links at 3.79:1, Everforest Dark's at 3.34.
 */
export const SELECTION_MIN = 1.12
/** The text that keeps its floor on the text selection, and that floor at the standard level. */
export const ON_SELECTION = { texts: ['text.foreground', 'text.primary-text'], min: 4.5 } as const

/** The least a field's line differs from the menu or popover it sits in (design rule 8), with a margin. */
export const FIELD_ON_MENU = 1.13
