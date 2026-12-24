/**
 * A keyboard toolbar drawn outside the page: a native shell (a web view in an iOS or Android app)
 * that puts its own bar on the keyboard (iOS's input accessory view), with the editor still owning
 * what each tool does. The editor describes the tools as data (`KeyboardTool`), the host draws them
 * and says which was pressed (`run(id)`), and the editor runs it on the page.
 *
 * With a host set (`setKeyboardToolbarHost`), PageEditor draws no KeyboardToolbar of its own: while
 * the page has focus on a touch screen it calls `host.show(tools, run)` whenever the tools change
 * (the caret moves into a list, a mark turns on), and `host.hide()` when the page loses focus.
 */

/**
 * One tool of the bar, as a host draws it. `id` is what `run` takes back; `icon` is a Lucide name
 * (`lucide:bold`). A tool with `layer` swaps the bar for a second row with a way back (Format: Bold,
 * Italic, … Link); one with `grid` shows a panel of choices in the keyboard's place (Add block:
 * every block, by group); one with `card` shows rows as a sheet (More: the block's own actions). A
 * press on any of their entries runs the entry's `id`.
 */
export type KeyboardTool = {
	id: string;
	label: string;
	icon?: string;
	pressed?: boolean;
	disabled?: boolean;
	layer?: KeyboardTool[];
	grid?: KeyboardGridItem[];
	card?: KeyboardCardItem[];
};

/** One choice of a tool's panel (Add block's blocks): `group` is the heading it sits under. */
export type KeyboardGridItem = { id: string; label: string; icon?: string; group?: string };

/**
 * One row of a tool's card (More: the caret's block's own actions), which a host draws as a sheet.
 * Rows with the same `group` sit together; `items` is a second page (Turn into, Color);
 * `destructive` is drawn as a delete; `color` (a text color) and `tint` (a background) are CSS
 * colors for a swatch, `var(--parasol-hue-…)`: a host outside the page reads their value from the
 * page (getComputedStyle) to draw them.
 */
export type KeyboardCardItem = {
	id: string;
	label: string;
	icon?: string;
	group?: string;
	pressed?: boolean;
	disabled?: boolean;
	destructive?: boolean;
	color?: string;
	tint?: string;
	items?: KeyboardCardItem[];
};

/**
 * Something outside the page that draws the keyboard toolbar. `show` gets the tools whenever they
 * change and `run`, which does the one pressed (a tool's id, or an entry's); `hide` comes when the
 * page loses the keyboard. Keep the last `run`: a press can come after `hide` (a sheet the host
 * opened took the keyboard away), and it still acts on the page.
 */
export type KeyboardToolbarHost = {
	show(tools: KeyboardTool[], run: (id: string) => void): void;
	hide(): void;
	/** Draws a held block's menu (a picture's, a divider's) as a sheet titled `title`, `run` doing the row pressed. Without it the page draws its own. */
	card?(title: string, rows: KeyboardCardItem[], run: (id: string) => void): void;
	/** A block lifted under a finger: a tap of the phone's motor. */
	lift?(): void;
};

let host = $state.raw<KeyboardToolbarHost | null>(null);

/** Hands every editor's keyboard toolbar to a host (null gives it back). With one set, PageEditor draws none of its own. */
export function setKeyboardToolbarHost(next: KeyboardToolbarHost | null) {
	host = next;
}

/** The host the keyboard toolbar is handed to, if any. */
export const keyboardToolbarHost = (): KeyboardToolbarHost | null => host;
