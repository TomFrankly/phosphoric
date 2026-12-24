/**
 * Length targets for the writing status line (WritingStatus `target`): a number of words per
 * page, remembered in this browser
 * under the app's key. A target is the writer's own aim, not part of the page, so it is kept
 * beside it, not in it; another browser starts without one.
 *
 *     const targets = lengthTargets('studio:length-targets')
 *     <WritingStatus target={targets.of(id)} ontarget={…} />
 *     targets.set(id, 1200)   // 0 removes it
 */
import { persisted } from '../../persisted.svelte'
import type { LengthTarget } from './status'

/** The most words a target can ask for. */
export const TARGET_MAX = 50_000

export type LengthTargets = {
	/** The page's target, or null without one. */
	of(id: string): Extract<LengthTarget, { words: number }> | null
	/** Sets the page's target in words; 0 (or less) removes it. More than TARGET_MAX is TARGET_MAX. */
	set(id: string, words: number): void
}

export function lengthTargets(key: string): LengthTargets {
	const saved = persisted<Record<string, number>>(key, {}, { sync: true })
	return {
		of(id) {
			const words = saved.current[id]
			return typeof words === 'number' && words > 0 ? { words } : null
		},
		set(id, words) {
			const n = Math.min(TARGET_MAX, Math.round(words))
			if (n > 0) saved.current[id] = n
			else delete saved.current[id]
		},
	}
}
