/**
 * ContentTabs: an app's open places as tabs, the way a browser and Notion open them, over a
 * DocLayout (DocGroups draws it). It holds the open policy every app with document tabs wants the
 * same, so each doesn't write it again:
 *
 * - `show(doc)`: a plain click. A document already in a tab goes to that tab (the one used last);
 *   else it shows in the active tab, in place of what that tab showed.
 * - `openNew(doc)`: Open in new tab (a menu, ⌘-click, a middle-click, ⌘↵ in search). A document
 *   already in a tab goes to that tab. `background` (a middle-click) makes the tab and stays put.
 * - `switchToTab: false` opens as a browser does instead: `show` always in the active tab and
 *   `openNew` always in a new one, so one document can be open in two tabs.
 * - `openSide(doc)`: Open to the side, in the group to the right (split if there's none).
 * - `close`, `closeOthers`, `closeRight`: ask `canClose` first (unsaved edits), as DocGroups does.
 * - `reopen()`: Reopen closed tab, the last closed first (closes from DocGroups' own × and menu count).
 * - `step(±1)`: Next tab and Previous tab in the active group, round the ends.
 * - `titles`: the last name each open document was seen with, for its tab before its data has loaded.
 * - `save()` / `restore()`, and `ContentTabs.revive(raw, isDoc)` to check what was kept; `keepTabs`
 *   keeps them in sessionStorage (a reload opens them again; a new browser tab starts with none).
 *
 * Documents are strings: the app's own key for a place (`post:12`, `row:tasks:t3`, `db:tasks`).
 *
 *   const tabs = new ContentTabs({ saved: ContentTabs.revive(read(), isKey) })
 *   keepTabs(tabs, 'app:tabs')
 *   <DocGroups layout={tabs.layout} {item} hideSingle canClose={tabs.canClose}>…</DocGroups>
 */
import { untrack } from 'svelte'
import { DocLayout, type SavedDocLayout, type SavedDocNode, type SplitSide } from './doc-layout.svelte'

export type SavedContentTabs = { layout: SavedDocLayout<string>; titles?: Record<string, string>; closed?: string[] }

export type ContentTabsOptions = {
	saved?: SavedContentTabs | null
	/** Asked before tabs close: false (or a promise of false) keeps them. Pass it to DocGroups too. */
	canClose?: (docs: string[]) => boolean | Promise<boolean>
	/** How many closed tabs Reopen closed tab remembers (20). */
	keepClosed?: number
	/**
	 * A document already in a tab: `show` and `openNew` switch to that tab (true, the default, as
	 * Notion does), or open it again, in the active tab or a new one (false, as a browser does).
	 */
	switchToTab?: boolean
}

export class ContentTabs {
	readonly layout: DocLayout<string>
	/** The last name each open document was seen with (`note`). */
	titles = $state<Record<string, string>>({})
	/** Closed tabs' documents, the last closed at the end. */
	closed = $state<string[]>([])
	#keep: number
	#switch: boolean
	#ask?: (docs: string[]) => boolean | Promise<boolean>

	constructor({ saved, canClose, keepClosed = 20, switchToTab = true }: ContentTabsOptions = {}) {
		this.layout = new DocLayout<string>(saved?.layout)
		this.#keep = keepClosed
		this.#switch = switchToTab
		this.#ask = canClose
		if (saved) this.#take(saved)
		this.layout.onclosed = (docs) => {
			const left = this.closed.filter((d) => !docs.includes(d))
			this.closed = [...left, ...docs].slice(-this.#keep)
		}
	}

	/** DocGroups' `canClose`. */
	canClose = (docs: string[]): boolean | Promise<boolean> => (this.#ask ? this.#ask(docs) : true)

	/** Every open tab's document, in reading order (a document in two tabs twice). */
	get keys(): string[] {
		return this.layout.groups.flatMap((g) => g.tabs.tabs.map((t) => t.doc))
	}
	/** How many tabs are open, in every group. */
	get count(): number {
		return this.layout.groups.reduce((n, g) => n + g.tabs.tabs.length, 0)
	}
	/** Something is open. */
	get has(): boolean {
		return this.count > 0
	}
	/** The active group's open document. */
	get doc(): string | undefined {
		return this.layout.doc
	}
	/** Whether `doc` is open in any tab. */
	holds(doc: string): boolean {
		return this.layout.tabsOf(doc).length > 0
	}

	/** A plain click: `doc`'s tab if it has one ('jumped'; not with `switchToTab: false`), else in the active tab ('here'). */
	show(doc: string): 'jumped' | 'here' {
		if (this.#switch && this.layout.doc !== doc && this.layout.jump(doc)) return 'jumped'
		this.layout.open(doc, 'here')
		return 'here'
	}

	/** Open in new tab; `background` leaves the active tab open. A document already in a tab goes there ('jumped'), unless `switchToTab` is false. */
	openNew(doc: string, background = false): 'jumped' | 'new' | 'background' {
		if (this.#switch && this.holds(doc)) {
			if (!background) this.layout.jump(doc)
			return 'jumped'
		}
		const how = !this.has ? 'here' : background ? 'background' : 'new'
		this.layout.open(doc, how)
		return background && how === 'background' ? 'background' : 'new'
	}

	/** Open to the side: in the group to the right of the active one, split when there's none. */
	openSide(doc: string): string {
		if (!this.has) {
			this.layout.open(doc, 'here')
			return this.layout.group.id
		}
		return this.layout.open(doc, 'side')
	}

	/** Goes to the tab showing `doc` that was used last. False when none does. */
	jump(doc: string): boolean {
		return this.layout.jump(doc)
	}

	/** Split right or down: the active group's document in a new group beside it. */
	split(side: SplitSide): string | undefined {
		if (!this.has) return undefined
		return this.layout.split(this.layout.group.id, side)
	}

	/** Next tab (1) or Previous tab (-1) in the active group, round the ends. */
	step(by: 1 | -1) {
		const g = this.layout.group
		const tabs = g.tabs.tabs
		if (tabs.length < 2) return
		const at = tabs.findIndex((t) => t.id === g.tabs.active)
		g.tabs.select(tabs[(at + by + tabs.length) % tabs.length].id)
	}

	/** Close tab: the active group's open tab, or `tab` in group `group`. Asks `canClose` first. */
	async close(group = this.layout.group.id, tab = this.layout.groupOf(group)?.tabs.active): Promise<boolean> {
		const g = this.layout.groupOf(group)
		const t = g?.tabs.tabs.find((x) => x.id === tab)
		if (!g || !t || !(await this.canClose([t.doc]))) return false
		this.layout.close(g.id, [t.id])
		return true
	}

	/** Close other tabs in a group (the active one), keeping `tab` (its open tab) and the pinned ones. */
	async closeOthers(group = this.layout.group.id, tab = this.layout.groupOf(group)?.tabs.active): Promise<boolean> {
		const g = this.layout.groupOf(group)
		if (!g) return false
		return this.#closeSome(g.id, g.tabs.tabs.filter((t) => t.id !== tab && !t.pinned))
	}

	/** Close tabs to the right of `tab` (the open tab) in a group, pinned ones kept. */
	async closeRight(group = this.layout.group.id, tab = this.layout.groupOf(group)?.tabs.active): Promise<boolean> {
		const g = this.layout.groupOf(group)
		const at = g ? g.tabs.tabs.findIndex((t) => t.id === tab) : -1
		if (!g || at < 0) return false
		return this.#closeSome(g.id, g.tabs.tabs.slice(at + 1).filter((t) => !t.pinned))
	}

	async #closeSome(group: string, tabs: { id: string; doc: string }[]): Promise<boolean> {
		if (!tabs.length || !(await this.canClose(tabs.map((t) => t.doc)))) return false
		this.layout.close(group, tabs.map((t) => t.id))
		return true
	}

	/** Reopen closed tab: the last one closed, in a new tab (or its tab, if it's open again). Its document, or undefined. */
	reopen(): string | undefined {
		const doc = this.closed[this.closed.length - 1]
		if (doc === undefined) return undefined
		this.closed = this.closed.slice(0, -1)
		this.openNew(doc)
		return doc
	}

	/** Notes the name `doc` shows with now, for its tab before its data loads next time. */
	note(doc: string, title: string | null | undefined) {
		if (title && this.titles[doc] !== title) this.titles[doc] = title
	}

	/** `doc` was deleted: its tabs close, and it can't be reopened. */
	forget(doc: string) {
		this.layout.forget(doc)
		this.closed = this.closed.filter((d) => d !== doc)
		delete this.titles[doc]
	}

	save(): SavedContentTabs {
		const keys = new Set(this.keys)
		const titles: Record<string, string> = {}
		for (const k of keys) if (this.titles[k]) titles[k] = this.titles[k]
		return { layout: this.layout.save(), titles, closed: this.closed.slice() }
	}

	restore(saved: SavedContentTabs | null) {
		this.layout.restore(saved?.layout ?? { root: { tabs: { open: [] } } })
		this.titles = {}
		this.closed = []
		if (saved) this.#take(saved)
	}

	#take(saved: SavedContentTabs) {
		this.titles = { ...(saved.titles ?? {}) }
		this.closed = (saved.closed ?? []).slice(-this.#keep)
	}

	/**
	 * What was kept, checked: only documents `isDoc` accepts, no tab twice in a group, no empty
	 * group, sizes that add up. Null when it isn't a saved ContentTabs at all.
	 */
	static revive(raw: unknown, isDoc: (doc: string) => boolean): SavedContentTabs | null {
		if (!raw || typeof raw !== 'object') return null
		const r = raw as Partial<SavedContentTabs>
		if (!r.layout || typeof r.layout !== 'object' || !('root' in r.layout)) return null
		const ok = (k: unknown): k is string => typeof k === 'string' && isDoc(k)
		const clean = (n: unknown): SavedDocNode<string> => {
			if (!n || typeof n !== 'object') return { tabs: { open: [] } }
			const node = n as Record<string, unknown>
			if ('tabs' in node) {
				const t = (node.tabs ?? {}) as { open?: unknown[]; active?: unknown; pinned?: unknown }
				const raw = Array.isArray(t.open) ? t.open : []
				const open = [...new Set(raw.filter(ok))]
				const pinned = typeof t.pinned === 'number' ? Math.max(0, Math.min(open.length, Math.floor(t.pinned))) : 0
				const was = typeof t.active === 'number' ? raw[t.active] : undefined
				const active = Math.max(0, open.indexOf(was as string))
				return { tabs: { open, pinned, active } }
			}
			const kids = Array.isArray(node.children) ? node.children : []
			const sizes = Array.isArray(node.sizes) && node.sizes.length === kids.length ? node.sizes.map((s) => (typeof s === 'number' && s > 0 ? s : 1 / kids.length)) : kids.map(() => 1 / kids.length)
			return { dir: node.dir === 'column' ? 'column' : 'row', sizes, children: kids.map(clean) }
		}
		const titles: Record<string, string> = {}
		for (const [k, v] of Object.entries(r.titles ?? {})) if (ok(k) && typeof v === 'string') titles[k] = v
		const closed = Array.isArray(r.closed) ? r.closed.filter(ok) : []
		return { layout: { root: clean(r.layout.root), active: typeof r.layout.active === 'number' ? r.layout.active : 0 }, titles, closed }
	}
}

/**
 * Keeps `tabs` in `storage` (sessionStorage: this browser tab's own, so a reload opens them again
 * and a new browser tab starts with none) under `key`, as they change. Returns a stop function.
 * Nothing open removes the key. Read it back with `ContentTabs.revive(JSON.parse(…), isDoc)`.
 */
export function keepTabs(tabs: ContentTabs, key: string, storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = globalThis.sessionStorage): () => void {
	return $effect.root(() => {
		$effect(() => {
			const s = tabs.save()
			const has = tabs.has
			untrack(() => {
				try {
					if (has) storage?.setItem(key, JSON.stringify(s))
					else storage?.removeItem(key)
				} catch {
					// Keeping them across a reload is a convenience.
				}
			})
		})
	})
}

/** What `keepTabs` kept under `key`, checked (ContentTabs.revive), or null. */
export function keptTabs(key: string, isDoc: (doc: string) => boolean, storage: Pick<Storage, 'getItem'> | undefined = globalThis.sessionStorage): SavedContentTabs | null {
	try {
		return ContentTabs.revive(JSON.parse(storage?.getItem(key) ?? 'null'), isDoc)
	} catch {
		return null
	}
}
