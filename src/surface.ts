/** What the monitor and the screen's document know about each other. */
import type { Knobs } from './tube/knobs'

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

/** The monitor, as the screen's document sees it. */
export type Monitor = {
	attach(surface: Surface): void
	readonly knobs: Readonly<Knobs>
	readonly on: boolean
	set(knobs: Partial<Knobs>): void
	/** Calls back whenever a knob or the power is turned, on the case or from here, until what it returns is called. */
	watch(turned: () => void): () => void
	power(): void
}

declare global {
	interface Window {
		phosphoric?: Monitor
	}
}
