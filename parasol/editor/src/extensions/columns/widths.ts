/**
 * Column widths for the resize handle: where a boundary between two columns goes as
 * the pointer drags it, snapping to halves and thirds of the list and never leaving a column
 * narrower than the least width. Pure numbers in and out, so it's tested without a pointer.
 */

/** Where a boundary snaps: halves and thirds of the list. */
export const SNAPS = [1 / 3, 1 / 2, 2 / 3];

export interface ResizeOptions {
	/** The list's width in px, gaps left out. */
	px: number;
	/** The least a column may be, in px. */
	minPx: number;
	/** How close (px) a boundary must come to a snap to take it. */
	snapPx: number;
}

/**
 * The widths after the boundary right of column `i` is dragged to `at` (a fraction of the list,
 * 0 at its left edge): only columns `i` and `i + 1` change, and their sum stays, so the others
 * keep their place. Returns the widths unchanged when the two can't both keep the least width.
 */
export function resizeAt(widths: number[], i: number, at: number, o: ResizeOptions): number[] {
	if (i < 0 || i + 1 >= widths.length || o.px <= 0) return widths;
	const total = widths.reduce((a, b) => a + b, 0);
	const before = widths.slice(0, i).reduce((a, b) => a + b, 0);
	const pair = widths[i] + widths[i + 1];
	const least = (o.minPx / o.px) * total;
	if (pair < least * 2) return widths;
	const snap = SNAPS.find((s) => Math.abs(s - at) * o.px <= o.snapPx);
	const left = Math.min(pair - least, Math.max(least, (snap ?? at) * total - before));
	const out = [...widths];
	out[i] = round(left);
	out[i + 1] = round(pair - left);
	return out;
}

/** Widths as shares that sum to 1 (what Markdown writes). */
export function shares(widths: number[]): number[] {
	const total = widths.reduce((a, b) => a + b, 0) || 1;
	return widths.map((w) => round(w / total));
}

const round = (n: number) => Math.round(n * 10000) / 10000;
