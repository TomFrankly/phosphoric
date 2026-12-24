/**
 * How the row and column grips (grips.ts) reach their menu, which is the host's UI
 * (ui/TableMenu.svelte in the page editor): the menu connects to an editor with what to do when a
 * grip is clicked and how to dress a grip (a tooltip). Without a menu connected the grips don't
 * show. The extension imports no Svelte; the UI imports this.
 */
import type { EditorView } from 'prosemirror-view';

export type TableAxis = 'row' | 'column';

/** A grip was clicked: its row or column (selected now), and the grip the menu opens beside. */
export type TableMenuRequest = {
	axis: TableAxis;
	/** The row's or column's index. */
	index: number;
	/** How many rows (or columns) the table has. */
	count: number;
	/** Where the table starts. */
	tablePos: number;
	anchor: HTMLElement;
};

export type TableMenuHost = {
	open(request: TableMenuRequest): void;
	/** Dresses a grip once it is made (a tooltip); returns its clean-up. */
	dress?(grip: HTMLButtonElement): (() => void) | void;
};

type Grips = { connected(host: TableMenuHost | null): void; release(): void };

const hosts = new WeakMap<EditorView, TableMenuHost>();
const grips = new WeakMap<EditorView, Grips>();

/** Connects a menu to the editor's grips; the returned function disconnects it. */
export function connectTableMenu(view: EditorView, host: TableMenuHost): () => void {
	hosts.set(view, host);
	grips.get(view)?.connected(host);
	return () => {
		if (hosts.get(view) !== host) return;
		hosts.delete(view);
		grips.get(view)?.connected(null);
	};
}

/** The menu closed: the grips follow the pointer again. */
export function releaseTableMenu(view: EditorView): void {
	grips.get(view)?.release();
}

/** For grips.ts: the menu connected to this editor, if any. */
export const menuHostOf = (view: EditorView): TableMenuHost | null => hosts.get(view) ?? null;

/** For grips.ts: registers an editor's grips, so a menu connecting later finds them. */
export function registerGrips(view: EditorView, g: Grips | null): void {
	if (g) grips.set(view, g);
	else grips.delete(view);
}
