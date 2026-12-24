import { formatCount } from '../humanize'

/**
 * A tab's count, as its tab reads it out (TabCount draws it): `undefined` is a tab with no count,
 * `null` one that isn't known yet, and a number the count. A count that isn't a finite number
 * counts as none.
 */
export type TabCountValue = number | null | undefined

/** The count to draw: the number, null while it isn't known yet, or undefined for none. */
export const tabCount = (n: TabCountValue): number | null | undefined => (n === null ? null : typeof n === 'number' && Number.isFinite(n) ? n : undefined)

/** A count as the tab shows it: with the locale's separators, 1065 → "1,065" (design rule 47). */
export const tabCountText = (n: number): string => formatCount(n)

/** The tab's accessible name with its count, in the order it shows ("Open, 2", "Open, 1,065"); while the count isn't known, the name alone. */
export const tabCountName = (name: string, n: TabCountValue): string => (typeof tabCount(n) === 'number' ? `${name}, ${tabCountText(n as number)}` : name)
