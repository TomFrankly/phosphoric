/** What the monitor and the screen's document know about each other. */

export const SCREEN_ID = 'screen'

/** The picture: the screen's document as drawn by its painter. */
export type Surface = {
	canvas: HTMLCanvasElement
	/** Draws what changed. True when the canvas has a new picture. */
	frame(now: number, scale: number): boolean
	/** When it last scrolled, on `frame`'s clock. */
	readonly scrolled: number
	focus(): void
}

export const PHOSPHORS = ['amber', 'green', 'white', 'color'] as const
export type Phosphor = (typeof PHOSPHORS)[number]

/** The monitor, as the screen's document sees it. */
export type Monitor = {
	attach(surface: Surface): void
	phosphor: Phosphor
	setPhosphor(phosphor: Phosphor): void
	/** How loud the keyboard is, from 0 to 1. */
	readonly volume: number
	/** Puts every knob back to where it came from the factory. */
	reset(): void
	power(): void
}

declare global {
	interface Window {
		phosphoric?: Monitor
	}
}
