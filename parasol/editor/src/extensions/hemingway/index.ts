/**
 * Hemingway mode: for drafting forward without editing. It can lock the caret to the end of the
 * page (no arrows, clicks or wheel), refuse Backspace and Delete, dim every block but the one being
 * written, and keep the line being written in one place on screen (typewriter scrolling).
 *
 * The extension is inert until `setHemingway(view, options)` turns it on; options change and it
 * turns off (null) at runtime, without remaking the editor. plugin.ts has the state and the
 * events, anchor.ts the scrolling; the styles are editor-doc.css's Hemingway block.
 */
import type { Extension } from '../../core/extension';
import { hemingwayPlugin } from './plugin';

export { HEMINGWAY_DEFAULTS, hemingwayKey, hemingwayOf, hemingwayPlugin, setHemingway, type HemingwayOptions, type HemingwayState } from './plugin';
export { ANCHOR, HEMINGWAY_PAGE_ATTR } from './anchor';

export const hemingway: Extension = {
	name: 'hemingway',
	// 1010: a refused key or delete must stop before the 1000 band acts on it (caret-first's read,
	// soft-keyboard's Backspace from `beforeinput`). Keys it lets through go on to them unchanged.
	plugins: () => [{ plugin: hemingwayPlugin(), priority: 1010 }],
};
