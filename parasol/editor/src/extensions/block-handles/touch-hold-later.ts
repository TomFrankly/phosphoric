/** Holding a block with a finger (touch-hold.ts), loaded apart from the page: with a mouse it's never wanted. */
import type { EditorView } from 'prosemirror-view';
import type { TouchHold } from './touch-hold';

/** How long a finger rests before the block lifts: shorter than the system's own hold (500ms), which would select a word. */
export const LIFT_MS = 300;
export type BlockHoldOptions = {
	/** The menu is wanted for the block at `pos`, held at `x`, `y` (client pixels). */
	onhold?: (held: { pos: number; x: number; y: number }) => void;
	/** The block lifted: the moment for a tap of the phone's motor. */
	onlift?: () => void;
	/** Hands `host`'s touches to the code for them once it's in (the UI kit's `touchLater`, which PageEditor gives). Without it that code loads with the editor. */
	touches?: (host: HTMLElement, hears: () => Promise<(event: Event) => void>, ours: (event: Event, first: Event) => boolean) => () => void;
};

/** The code at once, for an editor with nothing to load it later: a touch before it's in is the browser's. */
const atOnce: NonNullable<BlockHoldOptions['touches']> = (host, hears) => {
	const off = new AbortController();
	hears().then(
		(hear) => {
			for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) host.addEventListener(type, hear, { passive: type === 'touchstart', signal: off.signal });
		},
		(err) => console.error("The code for holding a block didn't load", err),
	);
	return () => off.abort();
};

/** Holds on the blocks of `view`, in `host`; `line` shows where a dragged one lands. Returns its clean-up. */
export function touchHold(view: EditorView, host: HTMLElement, line: HTMLElement, options: BlockHoldOptions): () => void {
	let hold: TouchHold | undefined;
	const off = (options.touches ?? atOnce)(
		host,
		async () => {
			const { TouchHold } = await import('./touch-hold');
			return (e) => (hold ??= new TouchHold(view, host, line, options)).hear(e);
		},
		// Held for as long as a lift takes: the page doesn't scroll, and letting go isn't a click. In
		// text being written the hold is the system's.
		(e, first) => !view.hasFocus() && e.timeStamp - first.timeStamp >= LIFT_MS,
	);
	return () => {
		off();
		hold?.destroy();
	};
}
