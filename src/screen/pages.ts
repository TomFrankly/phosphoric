/**
 * Where pages are kept. The editor only knows `PageStore`, and hands it documents rather than text, so a
 * store can keep them as Markdown (LocalPages, below), or send another app only the blocks that changed.
 */
import type { Node } from 'prosemirror-model'
import { fromMarkdown, writeMarkdown } from '@parasolui/editor/markdown'
import { pageSchemaWith } from '@parasolui/editor/schema'
import { SAMPLES } from './samples'

export type PageInfo = { id: string; name: string; edited: number }

export interface PageStore {
	list(): Promise<PageInfo[]>
	/** The page's document; null when there is no such page. */
	read(id: string): Promise<Node | null>
	/** Keeps a page (null is an empty one). Rejects when it couldn't. */
	write(id: string, doc: Node | null): Promise<void>
	create(name: string, markdown?: string): Promise<PageInfo>
	rename(id: string, name: string): Promise<void>
	remove(id: string): Promise<void>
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
