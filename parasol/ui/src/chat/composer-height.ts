/**
 * ChatComposer's height when it can be expanded or resized. Sizes are the text area's: `natural`
 * is the height it grows to by itself (one line up to `maxLines`), `full` the height that makes the
 * whole composer fill its pane. A chosen height (dragged or keyed) lies between the two.
 */

/** Arrow keys on the resize handle step this much (Shift: the big step), as a split pane's divider does. */
export const COMPOSER_STEP = 16
export const COMPOSER_STEP_BIG = 48

export type ComposerHeights = { natural: number; full: number }

/** The most the text area can be: the pane's height, and never less than its own text. */
export function fullHeight({ natural, full }: ComposerHeights): number {
	return Math.max(natural, full)
}

export function clampHeight(height: number, heights: ComposerHeights): number {
	return Math.round(Math.min(fullHeight(heights), Math.max(heights.natural, height)))
}

/** The text area's height: full when expanded, else the chosen height, else its natural one. */
export function composerHeight(heights: ComposerHeights, state: { expanded: boolean; chosen: number | null }): number {
	if (state.expanded) return fullHeight(heights)
	if (state.chosen !== null) return clampHeight(state.chosen, heights)
	return heights.natural
}

/**
 * The height a key on the resize handle asks for, or null when the key isn't the handle's. The
 * handle sits on the composer's top edge, so ↑ makes it taller; Home is the default, End full.
 */
export function keyHeight(key: string, shift: boolean, height: number, heights: ComposerHeights): number | null {
	const step = shift ? COMPOSER_STEP_BIG : COMPOSER_STEP
	switch (key) {
		case 'ArrowUp':
			return clampHeight(height + step, heights)
		case 'ArrowDown':
			return clampHeight(height - step, heights)
		case 'Home':
			return heights.natural
		case 'End':
			return fullHeight(heights)
		default:
			return null
	}
}

/**
 * The composer's most height in its host: the host's height less the room under the composer,
 * left again above it, so a full composer sits as far from the host's top as from its foot.
 */
export function hostRoom(host: { top: number; bottom: number }, composer: { bottom: number }): number {
	const below = Math.max(0, host.bottom - composer.bottom)
	return Math.max(0, host.bottom - host.top - 2 * below)
}
