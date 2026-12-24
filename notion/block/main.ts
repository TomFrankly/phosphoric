/**
 * The block's entry. As in the app itself (src/main.ts), one script runs in two documents: the monitor, which
 * is the one Notion talks to, and the screen in it, which gets the database from the monitor's window.
 */
import { SCREEN_ID } from '../../src/surface'

if (window.frameElement?.id === SCREEN_ID) void import('./screen')
else {
	// In a tab of its own there's no Notion to ask, so the block runs on a few made-up pages.
	window.phosphoricNotion = window.parent === window ? import('./stand-in').then((m) => m.standIn()) : import('./rows').then(async (m) => ({ rows: await m.notionRows() }))
	void import('../../src/tube/tube').then(({ start }) => start(import.meta.url))
}
