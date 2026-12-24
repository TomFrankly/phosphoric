/**
 * TabSet: the open tabs of one tab row, kept apart from the documents they show (a chat, a page,
 * a row). A tab is a place; what it shows can change. So clicking a document in a list shows it in
 * the open tab, and "Open in new tab" makes a tab for it.
 *
 * - A document may be open in several tabs (and in several DocLayout groups). The app keeps one
 *   copy of each document's state and every tab renders that copy, so they all update at once.
 * - A pinned tab keeps its document: opening another "here" from it makes a new tab instead.
 * - Pinned tabs come first; moves stay inside their group.
 * - Closing the open tab opens its right neighbour, else its left (afterClose).
 * - Each tab remembers when it was last opened (`seen`), so "Jump to tab" goes to the one used last.
 *
 * Feed it straight to DocTabs: `items` from `tabs` (with the document's label and icon), `value`
 * = `active`, and `onchange`, `onclose`, `onmove`, `onpin` to the methods of the same names.
 */
import { afterClose, moveBounds, reorder } from './tabs-logic'

export type OpenTab<Doc> = { id: string; doc: Doc; pinned: boolean; seen: number }

/** How `open` places a document: in the open tab (default), a new tab after it, or a new tab left in the background. */
export type OpenHow = 'here' | 'new' | 'background'

/** What a TabSet saves: documents in tab order, how many lead pinned, and the open tab's index. */
export type SavedTabSet<Doc> = { open: Doc[]; pinned?: number; active?: number }

let seq = 0
const newId = () => `t${++seq}`
let clock = 0
/** A stamp for "used just now", shared by every TabSet so groups can be compared. */
export const tabStamp = () => ++clock

export class TabSet<Doc> {
	tabs = $state<OpenTab<Doc>[]>([])
	/** The open tab's id. */
	active = $state<string | undefined>()

	constructor(saved?: SavedTabSet<Doc>) {
		if (saved) this.restore(saved)
	}

	/** The open tab. */
	get tab(): OpenTab<Doc> | undefined {
		return this.tabs.find((t) => t.id === this.active)
	}

	/** The open tab's document. */
	get doc(): Doc | undefined {
		return this.tab?.doc
	}

	/** The tabs showing `doc`, used last first. */
	tabsOf(doc: Doc): OpenTab<Doc>[] {
		return this.tabs.filter((t) => t.doc === doc).sort((a, b) => b.seen - a.seen)
	}

	/** Shows `doc`, and returns its tab's id. See OpenHow. */
	open(doc: Doc, how: OpenHow = 'here'): string {
		const current = this.tab
		if (how === 'here' && current && (!current.pinned || current.doc === doc)) {
			current.doc = doc
			current.seen = tabStamp()
			return current.id
		}
		return this.insert(doc, undefined, how === 'background')
	}

	/**
	 * Adds a tab for `doc` at `index` (default: after the open tab), kept after the pinned ones
	 * unless `pinned`. Opens it unless `background` (an empty set always opens it).
	 */
	insert(doc: Doc, index?: number, background = false, pinned = false): string {
		const pins = this.tabs.filter((t) => t.pinned).length
		const at = pinned
			? Math.min(index ?? pins, pins)
			: Math.max(pins, Math.min(this.tabs.length, index ?? this.tabs.findIndex((t) => t.id === this.active) + 1))
		const tab: OpenTab<Doc> = { id: newId(), doc, pinned, seen: background ? 0 : tabStamp() }
		this.tabs.splice(at, 0, tab)
		if (!background || !this.active) this.select(tab.id)
		return tab.id
	}

	/** Opens a tab (DocTabs' `onchange`). */
	select = (id: string) => {
		const tab = this.tabs.find((t) => t.id === id)
		if (!tab) return
		this.active = id
		tab.seen = tabStamp()
	}

	/** Closes tabs (DocTabs' `onclose`). When the open tab goes, its neighbour opens. */
	close = (ids: string[]) => {
		const next = afterClose(
			this.tabs.map((t) => t.id),
			ids,
			this.active,
		)
		this.tabs = this.tabs.filter((t) => !ids.includes(t.id))
		this.active = next
	}

	/** Closes the tabs showing `doc` (it was deleted). */
	forget(doc: Doc) {
		const ids = this.tabs.filter((t) => t.doc === doc).map((t) => t.id)
		if (ids.length) this.close(ids)
	}

	/** Moves a tab to `index`, kept inside its group (DocTabs' `onmove`). */
	move = (id: string, index: number) => {
		const from = this.tabs.findIndex((t) => t.id === id)
		if (from < 0) return
		const [lo, hi] = moveBounds(
			this.tabs.map((t) => t.pinned),
			from,
		)
		this.tabs = reorder(this.tabs, from, Math.max(lo, Math.min(hi, index)))
	}

	/** Pins a tab to the end of the pinned ones, or unpins it to the start of the rest (DocTabs' `onpin`). */
	pin = (id: string, pinned: boolean) => {
		const tab = this.tabs.find((t) => t.id === id)
		if (!tab || tab.pinned === pinned) return
		const rest = this.tabs.filter((t) => t !== tab)
		const pins = rest.filter((t) => t.pinned)
		tab.pinned = pinned
		this.tabs = [...pins, tab, ...rest.filter((t) => !t.pinned)]
	}

	/** Keeps only the tabs whose document still exists. */
	keep(exists: (doc: Doc) => boolean) {
		const gone = this.tabs.filter((t) => !exists(t.doc)).map((t) => t.id)
		if (gone.length) this.close(gone)
	}

	save(): SavedTabSet<Doc> {
		const active = this.tabs.findIndex((t) => t.id === this.active)
		return {
			open: this.tabs.map((t) => t.doc),
			pinned: this.tabs.filter((t) => t.pinned).length,
			...(active >= 0 ? { active } : {}),
		}
	}

	restore(saved: SavedTabSet<Doc>) {
		const pins = saved.pinned ?? 0
		this.tabs = saved.open.map((doc, i) => ({ id: newId(), doc, pinned: i < pins, seen: 0 }))
		const open = this.tabs[saved.active ?? 0] ?? this.tabs[0]
		this.active = open?.id
		if (open) open.seen = tabStamp()
	}
}
