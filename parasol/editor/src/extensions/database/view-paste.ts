/**
 * A paste that is a view of a database (an app's Copy link to view): a database view block showing
 * that database, as a linked view. The editor knows nothing of views: the app reads the paste
 * (`read`) and answers with the block to make (its database, its name and its tabs, whose views
 * the app saves once the block is in), or null to let the paste be what else it is (the link, the app having
 * said why it couldn't).
 *
 * Runs after a code block's paste (code-paste, 980: there it's the link as text), a table cell's
 * (975) and the editor's own block type (970), and before any HTML is read (960), so the link's
 * HTML never pastes as a link first. The block lands as pasted blocks do (fit.ts), one undo step.
 */
import type { EditorView } from 'prosemirror-view';
import type { PasteHandler } from '../../core/extension';
import { pasteFitted } from '../paste';
import { makeDatabase, type DatabaseTab } from '.';

/**
 * The block a pasted view makes: its database, its name, its tabs (the first the default), and
 * `made`, called once the block is in the page (the app saves the tabs' views then, so a paste
 * that doesn't land leaves nothing behind).
 */
export type PastedDatabase = { database: string; title: string; tabs: DatabaseTab[]; default?: string; made?: () => void };

/** What reads a paste: the block to make, or null when the paste isn't a view (or can't be one here). */
export type ReadPastedDatabase = (data: DataTransfer, view: EditorView) => PastedDatabase | null;

export function databaseViewPaste(read: ReadPastedDatabase): PasteHandler {
	return {
		name: 'database-view',
		priority: 965,
		handlePaste(view, event) {
			const data = event.clipboardData;
			if (!data || !view.editable || view.state.selection.$from.parent.type.spec.code) return false;
			if (!view.state.schema.nodes.database) return false;
			const made = read(data, view);
			if (!made || !made.database || !made.tabs.length) return false;
			const node = makeDatabase(view.state.schema, { database: made.database, title: made.title, default: made.default ?? made.tabs[0].view }, made.tabs);
			if (!pasteFitted(view, [node])) return false;
			made.made?.();
			event.preventDefault();
			return true;
		},
	};
}
