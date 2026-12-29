/**
 * Where pages are kept. The editor only knows `PageStore`, and hands it documents rather than text, so a
 * store can keep them as Markdown (LocalPages, below), or send another app only the blocks that changed.
 */
import type { Node } from 'prosemirror-model'
import { fromMarkdown, writeMarkdown } from '@parasolui/editor/markdown'
import { pageSchemaWith } from '@parasolui/editor/schema'
import type { Ask, Command } from './ask'
import type { Kept } from './kept'
import { SAMPLES } from './samples'

export type { Ask, Command }

export type PageInfo = { id: string; name: string; edited: number }

/** What a store can ask of the screen that shows its pages. */
export type Tools = {
	ask(question: Ask): void
	show(page: PageInfo): Promise<void>
	/** A line for the status bar. */
	tell(message: string): void
	/** The list of pages, or a name in it, is another now. */
	listed(): void
	/** A page's text changed somewhere else: the screen reads it again, and joins it with what is being written. */
	changed(id: string): void
}

export interface PageStore {
	list(): Promise<PageInfo[]>
	/** The page's document; null when there is no such page. */
	read(id: string): Promise<Node | null>
	/** Keeps a page (null is an empty one), made from `base`: the document last read or handed over. Rejects when it couldn't. */
	write(id: string, doc: Node | null, base?: Node | null): Promise<void>
	create(name: string, markdown?: string): Promise<PageInfo>
	rename(id: string, name: string): Promise<void>
	remove(id: string): Promise<void>

	/** For a store whose pages also live somewhere else. A save that fails is tried again, and no page is made without being asked for. */
	readonly shared?: boolean
	/** Called once, before anything is read. */
	start?(tools: Tools): void
	readonly words?: { /** What a new page is called. */ untitled: string; /** What deleting a page means. */ gone: string }
	/** What to say of an error. */
	trouble?(error: unknown): string
	/** A block the editor can only show was double-clicked: its JSON. */
	pressed?(block: unknown): void
	/** What to show of a block the editor can only show, from its JSON. */
	kept?(block: unknown): Kept | null
	/** Commands of its own, for the page that's open. */
	commands?(): Command[]
	/** What the document names an added file by. Without it, pictures are made small and kept in the page. */
	upload?(file: File): Promise<string>
	/** The text the source view shows, when it isn't plain Markdown. */
	readonly source?: { write(id: string, doc: Node): string; read(text: string): Node }
}

export const schema = pageSchemaWith({ footnotes: true })
export const toText = (doc: Node | null) => (doc ? writeMarkdown(doc) : '')
export const toDoc = (text: string) => fromMarkdown(text, schema)

const LIST = 'phosphoric:pages'
const PAGE = 'phosphoric:page:'

/** Pages as Markdown in this browser's own storage. */
export class LocalPages implements PageStore {
	#list: PageInfo[]

	constructor(readonly storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage) {
		const kept = storage.getItem(LIST)
		this.#list = kept ? JSON.parse(kept) : []
		// Only a first visit gets the samples: someone who deleted every page doesn't want them back.
		if (kept === null) {
			const now = Date.now()
			SAMPLES.forEach(({ name, text }, i) => this.#add(name, text, now - i))
			this.#keep()
		}
	}

	#keep() {
		this.storage.setItem(LIST, JSON.stringify(this.#list))
	}
	#add(name: string, text: string, edited = Date.now()): PageInfo {
		const page = { id: crypto.randomUUID(), name: this.#free(name), edited }
		this.storage.setItem(PAGE + page.id, text)
		this.#list = [...this.#list, page]
		return page
	}
	/** The name, or the name with the first number that no other page has. */
	#free(name: string, but?: string) {
		const taken = new Set(this.#list.filter((p) => p.id !== but).map((p) => p.name.toLowerCase()))
		const stem = name.trim().replace(/\.md$/i, '') || 'untitled'
		let free = `${stem}.md`
		for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${stem}-${n}.md`
		return free
	}
	#change(id: string, to: Partial<PageInfo>) {
		this.#list = this.#list.map((p) => (p.id === id ? { ...p, ...to } : p))
		this.#keep()
	}

	async list() {
		return [...this.#list].sort((a, b) => b.edited - a.edited)
	}
	async read(id: string) {
		const text = this.storage.getItem(PAGE + id)
		return text === null ? null : toDoc(text)
	}
	async write(id: string, doc: Node | null) {
		// A page's last save can come after it was deleted.
		if (!this.#list.some((p) => p.id === id)) return
		this.storage.setItem(PAGE + id, toText(doc))
		this.#change(id, { edited: Date.now() })
	}
	async create(name: string, markdown = '') {
		const page = this.#add(name, markdown)
		this.#keep()
		return page
	}
	async rename(id: string, name: string) {
		this.#change(id, { name: this.#free(name, id) })
	}
	async remove(id: string) {
		this.#list = this.#list.filter((p) => p.id !== id)
		this.#keep()
		this.storage.removeItem(PAGE + id)
	}
}
