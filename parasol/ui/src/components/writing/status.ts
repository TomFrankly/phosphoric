// What WritingStatus shows, as plain functions: the reading time at a speed, a duration as m:ss,
// and how far the page is from its length target.

/** Reading speeds the menu offers, in words a minute: 80 to 400 in steps of 20. */
export const READING_SPEEDS: readonly number[] = Array.from({ length: 17 }, (_, i) => 80 + i * 20)
/** The reading speed when none is set (between the menu's steps, on purpose). */
export const READING_SPEED = 150

/** A speed kept within 80 to 400 wpm (whole words a minute); the default for anything else. */
export const readingSpeed = (wpm: number) => (Number.isFinite(wpm) && wpm > 0 ? Math.max(80, Math.min(400, Math.round(wpm))) : READING_SPEED)

/** Seconds to read `words` at `wpm`. */
export const readingSeconds = (words: number, wpm: number) => (wpm > 0 ? Math.round((words / wpm) * 60) : 0)

/** A duration as m:ss, or h:mm:ss from an hour. */
export function formatDuration(totalSeconds: number): string {
	const s = Math.max(0, Math.round(totalSeconds))
	const pad = (n: number) => String(n).padStart(2, '0')
	if (s >= 3600) return `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
	return `${Math.floor(s / 60)}:${pad(s % 60)}`
}

/** A page's length target: a number of words, or a reading time in seconds (a script's running time). */
export type LengthTarget = { words: number } | { seconds: number }

export type TargetTone = 'green' | 'yellow' | 'red'

export type TargetStatus = {
	/** Green within 10% of the target, yellow within 25%, red beyond. */
	tone: TargetTone
	/** "Target 1,200 words · 150 under", "Target 5:00 · 1:20 over", "Target 5:00 · On target". */
	text: string
	/** How far off, as a share of the target (0.12 is 12%). */
	off: number
}

/** How far the page is from `target`, at `wpm` for a time target. Null when there is no target. */
export function targetStatus(words: number, wpm: number, target: LengthTarget | null | undefined, locale?: string): TargetStatus | null {
	if (!target) return null
	const byWords = 'words' in target
	const goal = byWords ? target.words : target.seconds
	if (!(goal > 0)) return null
	const now = byWords ? words : readingSeconds(words, wpm)
	const diff = now - goal
	const off = Math.abs(diff) / goal
	const tone: TargetTone = off <= 0.1 ? 'green' : off <= 0.25 ? 'yellow' : 'red'
	const show = (n: number) => (byWords ? n.toLocaleString(locale) : formatDuration(n))
	const named = byWords ? `${show(goal)} ${goal === 1 ? 'word' : 'words'}` : show(goal)
	const how = diff === 0 ? 'On target' : `${show(Math.abs(diff))} ${diff > 0 ? 'over' : 'under'}`
	return { tone, text: `Target ${named} · ${how}`, off }
}

/** "1,234 words", or with a selection "12 of 1,234 words" (Google Docs' wording). */
export function wordsText(words: number, selected = 0, locale?: string): string {
	const all = `${words.toLocaleString(locale)} ${words === 1 ? 'word' : 'words'}`
	return selected > 0 ? `${selected.toLocaleString(locale)} of ${all}` : all
}

/** "~4:10 at 150 wpm" (no ~ for an empty page). */
export const readingText = (words: number, wpm: number) => `${words > 0 ? '~' : ''}${formatDuration(readingSeconds(words, wpm))} at ${wpm} wpm`
