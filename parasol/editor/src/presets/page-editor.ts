/**
 * The page editor: the page preset plus the node views that need the UI kit (the picture's
 * lightbox, the mention chip), and `createEditor`, `editorPlugins` and `loadDoc` as editor.ts
 * had them. `createEditor` takes `extensions` (default: this preset) and `services` (default:
 * the global ones the setters set).
 *
 * New in the restructure; the API is editor.ts's.
 */
import type { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { buildEditor, loadDoc, mountEditor, pluginsOf } from '../core/create';
import { reloadDoc } from '../core/reload';
import type { Extension } from '../core/extension';
import { extensionsOf, type EditorOptions } from '../core/options';
import { buildSchema } from '../core/schema';
import { pageAnnouncements } from '../ui/announce';
import { tableUI } from '../ui/table-ui';
import { pageViews } from '../ui/views';
import { codeViews } from '../ui/code-view.svelte';
import { pageExtensions } from './page';
import { hemingway } from '../extensions/hemingway';

export { loadDoc, reloadDoc };
export type { EditorOptions };

/** The page preset with its UI node views (code blocks' bar and colours too), the table's menus and screen-reader announcements: what `createEditor` and `PageEditor` use. */
export const pageEditorExtensions: Extension[] = [...pageExtensions, pageViews, codeViews, tableUI, pageAnnouncements, hemingway];

/** The page preset's plugins, in order (the old editor.ts export). Node views and the view's attributes are `createEditor`'s. */
export const editorPlugins = (o: Partial<EditorOptions>): Plugin[] => pluginsOf(buildEditor(extensionsOf(o) ?? pageEditorExtensions, o));

export function createEditor(mount: HTMLElement, o: EditorOptions): EditorView {
	const extensions = extensionsOf(o) ?? pageEditorExtensions;
	const own = buildSchema(extensions);
	// A document from another schema (the page's, handed to an editor with extensions of its own) is read into this one.
	const doc = o.doc.type.schema === own ? o.doc : own.nodeFromJSON(o.doc.toJSON());
	return mountEditor(mount, extensions, { ...o, doc });
}
