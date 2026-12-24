/**
 * The + line on the edges of blocks that hold no text (pictures, clips, players, dividers: any
 * node whose spec sets `holdsNoText`).
 */
import type { Extension } from '../../core/extension';
import { insertLinePlugin, type InsertLineOptions } from './insert-line';

export { holdsNoText, insertLinePlugin, insertParagraphAt, insertPositions, type InsertLineOptions } from './insert-line';

declare module '../../core/options' {
	interface EditorOptions {
		/** The + line on the edges of pictures, clips and dividers (extensions/insert-line): how its + is dressed (its tooltip). */
		insertLine?: InsertLineOptions;
	}
}

export const insertLine: Extension = {
	name: 'insert-line',
	requires: ['paragraph', 'box-select'],
	// 40: after the list plugin (its markers), before the placeholder; it has no keys or paste of its own.
	plugins: ({ options }) => [{ plugin: insertLinePlugin(options.insertLine), priority: 40 }],
};
