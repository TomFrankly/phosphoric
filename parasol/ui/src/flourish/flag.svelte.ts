/// <reference path="./globals.d.ts" />
/**
 * Flourish flags: `if (flourishOn('sliding-tabs')) …` around a flagged behaviour from the flourish
 * registry (packages/ui/flourishes/<id>.json, kind "behaviour").
 *
 * - Public and insider builds never load this file: scripts/vite-plugin-flourish-flags.ts compiles
 *   each `flourishOn('<id>')` call to the piece's `default` (true or false) and drops the import, so a
 *   piece that is off ships no code at all. Call it with a literal id, by its own name.
 * - Dev builds and tests read the defaults (`__PARASOL_FLOURISH_DEFAULTS__`, from the same JSON) and a
 *   dev override the design system's hosts set while previewing a piece: the UI Lab directly and
 *   through "Preview in app" (dev-tools/designPreview.ts), the Canvas through its stage
 *   (src/canvas/stage/stage.ts sets `window.__parasolFlourishFlags` and calls `window.__parasolFlourish.set`).
 *
 * Product code may not import the design system (R5), so this lives here and knows the pieces
 * only by id.
 */

const DEFAULTS: Record<string, boolean> = typeof __PARASOL_FLOURISH_DEFAULTS__ === 'object' ? __PARASOL_FLOURISH_DEFAULTS__ : {}

type FlourishWindow = { __parasolFlourish?: FlourishFlagHandle; __parasolFlourishFlags?: Record<string, boolean> }

const clean = (next: Record<string, boolean> | undefined) => {
	const out: Record<string, boolean> = {}
	for (const [id, on] of Object.entries(next ?? {})) if (typeof on === 'boolean') out[id] = on
	return out
}

// A Canvas stage may have set the flags before this module loaded.
let overrides = $state<Record<string, boolean>>(clean(typeof window === 'undefined' ? undefined : (window as FlourishWindow).__parasolFlourishFlags))

/** Whether the flagged behaviour `id` is on. Reactive: a component re-renders when a host flips it. */
export function flourishOn(id: string): boolean {
	return overrides[id] ?? DEFAULTS[id] ?? false
}

/** The attribute on <html> that switches CSS and token-preset pieces off: their rules are nested in
 *  `:where(:root:not([data-parasol-flourish-off~='<id>']))` (packages/ui/flourishes/<id>.css). */
export const FLOURISH_OFF_ATTR = 'data-parasol-flourish-off'

/**
 * Replaces the dev override (the flags a host previews); `{}` goes back to the defaults. A piece
 * set to false is also listed in <html data-parasol-flourish-off>, which switches off a CSS piece's
 * stylesheet. Setting a CSS piece that is off by default to true does nothing: its stylesheet
 * isn't loaded (styles/flourishes.css loads only the pieces that are on).
 */
export function setFlourishFlags(next: Record<string, boolean>): void {
	// Reads only `next`, never the state: a host calls this from an effect.
	const flags = clean(next)
	overrides = flags
	if (typeof document === 'undefined') return
	const off = Object.keys(flags).filter((id) => !flags[id])
	if (off.length) document.documentElement.setAttribute(FLOURISH_OFF_ATTR, off.join(' '))
	else document.documentElement.removeAttribute(FLOURISH_OFF_ATTR)
}

export type FlourishFlagHandle = { set: typeof setFlourishFlags }

// The Canvas stage sets the popup frame's flags from outside it.
if (typeof window !== 'undefined') (window as FlourishWindow).__parasolFlourish = { set: setFlourishFlags }
