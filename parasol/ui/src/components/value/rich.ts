/**
 * Rich text as a value: paragraphs of styled runs, the shape an app can keep a Title and Description
 * in. A run is bold, italic, underlined, struck through, or a link, in any mix. Plain
 * text is the runs' text with a line break between paragraphs, which is what copy, CSV, sort and
 * search read.
 *
 * A run's `link` comes from data (a file, an import, a paste), so it goes through the link guard
 * (webHref, design rule 75) on the way in (`cleanRich`) and again on the way out (RichText draws
 * only a link the guard passes; any other `link` shows as its text).
 */
import { webHref } from './fit'

export type RichRun = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean; link?: string }
/** Paragraphs of runs. */
export type RichParas = RichRun[][]

export const RICH_MARKS = ['bold', 'italic', 'underline', 'strike'] as const
export type RichMark = (typeof RICH_MARKS)[number]

/** The text alone, one line per paragraph. */
export function richPlain(paras: RichParas): string {
	return paras.map((p) => p.map((r) => r.text).join('')).join('\n')
}

/** Plain text as paragraphs (one per line), with no marks. */
export function richFromPlain(text: string): RichParas {
	return text ? text.split('\n').map((line) => (line ? [{ text: line }] : [])) : []
}

/** Whether any run carries a mark or a link: without one, the value is as good as plain text. */
export function richHasMarks(paras: RichParas): boolean {
	return paras.some((p) => p.some((r) => !!(r.link || RICH_MARKS.some((m) => r[m]))))
}

const same = (a: RichRun, b: RichRun) => a.link === b.link && RICH_MARKS.every((m) => !!a[m] === !!b[m])

/**
 * Rich text as it should be kept: links through the guard (a link it refuses is dropped, the text
 * stays), only `true` marks kept, empty runs gone, and neighbouring runs with the same marks joined.
 * Reads anything (untyped JSON from a file or an API) and never throws.
 */
export function cleanRich(input: unknown): RichParas {
	if (!Array.isArray(input)) return []
	const out: RichParas = []
	for (const para of input) {
		const runs: RichRun[] = []
		for (const raw of Array.isArray(para) ? para : []) {
			if (!raw || typeof raw !== 'object' || typeof (raw as RichRun).text !== 'string' || !(raw as RichRun).text) continue
			const r = raw as RichRun
			const run: RichRun = { text: r.text }
			for (const m of RICH_MARKS) if (r[m] === true) run[m] = true
			const link = typeof r.link === 'string' ? webHref(r.link) : null
			if (link) run.link = link
			const last = runs[runs.length - 1]
			if (last && same(last, run)) last.text += run.text
			else runs.push(run)
		}
		out.push(runs)
	}
	// An empty value is no paragraphs.
	return out.every((p) => !p.length) ? [] : out
}
