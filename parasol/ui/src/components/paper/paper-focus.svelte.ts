/**
 * Where each desk picture is cropped: the point (0–1 across and down) kept in view, as CSS
 * `background-position` percentages, set with Reposition. Kept per picture, by its id, in this
 * browser: a picture shows the same part on every page that uses it. Unset: the middle.
 */
import { persisted } from '../../persisted.svelte'

export type PaperFocus = [x: number, y: number]

const unit = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 1
const valid = (v: unknown): v is Record<string, PaperFocus> =>
	!!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((f) => Array.isArray(f) && f.length === 2 && f.every(unit))

export const PAPER_FOCUS_KEY = 'parasol:paper-focus'
const focuses = persisted<Record<string, PaperFocus>>(PAPER_FOCUS_KEY, {}, { valid })

export const paperFocus = {
	/** The picture's crop point; the middle when it was never set. */
	of(id: string | null | undefined): PaperFocus {
		return (id && focuses.current[id]) || [0.5, 0.5]
	},
	/** Sets it; the middle (or null) forgets it. */
	set(id: string, focus: PaperFocus | null) {
		const round = (v: number) => Math.round(v * 1000) / 1000
		if (!focus || (round(focus[0]) === 0.5 && round(focus[1]) === 0.5)) delete focuses.current[id]
		else focuses.current[id] = [round(focus[0]), round(focus[1])]
	},
}
