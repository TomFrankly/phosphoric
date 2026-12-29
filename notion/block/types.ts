/**
 * The two ways the block reaches Notion, kept apart because Notion keeps them apart: rows (names, and which
 * pages there are) come through the custom blocks SDK with the viewer's own access, and a page's text through
 * the public API with a token. Each has a stand-in (stand-in.ts) for running outside Notion.
 */

import type { Block } from './place'

/** A page in the database. */
export type Row = { id: string; title: string; /** When it last changed (ISO). */ edited: string | null }
export type RowsState = { status: 'loading' | 'ready' | 'error'; rows: Row[]; /** There are more than Notion gives at once. */ more: boolean; error?: string }

export interface Rows {
	/** Follows the database. Returns a function that stops. */
	watch(onchange: (state: RowsState) => void): () => void
	/** Adds a page and answers its id. */
	create(title: string): Promise<string>
	rename(id: string, title: string): Promise<void>
	/** Shows a page in Notion, beside the block. */
	open(id: string): Promise<void>
	/** Opens a web address, which the frame can't do itself. */
	visit(url: string): Promise<void>
}

/** A change to a page's text, as the markdown endpoint takes it. */
export type BodyChange =
	| { type: 'update_content'; update_content: { content_updates: { old_str: string; new_str: string }[] } }
	| { type: 'replace_content'; replace_content: { new_str: string } }
export type Body = { markdown: string; /** Notion left the end out. */ truncated: boolean; warnings: string[] }

export interface Bodies {
	read(id: string): Promise<Body>
	/** Changes the text and answers it as Notion now has it. */
	change(id: string, change: BodyChange): Promise<Body>
	/** Sends a file, and answers what a page's text names it by. */
	upload(file: File): Promise<string>
	/** The blocks right under a page or a block, in order. */
	children(id: string): Promise<Block[]>
	trash(id: string): Promise<void>
	/** A page that needn't be in the database. */
	page(id: string): Promise<Row>
	rename(id: string, title: string): Promise<void>
	/** Pages the connection can reach, by words in their names. */
	find(words: string): Promise<Row[]>
}

/** An answer from the API that isn't what was asked for: its code (`validation_error`, `object_not_found`) and words. */
export class ApiError extends Error {
	constructor(
		readonly code: string,
		message: string,
	) {
		super(message)
	}
}

declare global {
	interface Window {
		/** Left on the monitor's window for the screen's: Notion only talks to the outer one. */
		phosphoricNotion?: Promise<{ rows: Rows; /** There when this isn't Notion. */ bodies?: Bodies }>
	}
}
