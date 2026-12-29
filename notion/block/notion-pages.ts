/** The terminal's pages, kept in Notion: a database's, and any other the connection has been given. */
import type { Node } from 'prosemirror-model'
import { writeClipboard } from '@parasolui/editor'
import type { Command, PageInfo, PageStore, Tools } from '../../src/screen/pages'
import { toDoc } from '../../src/screen/pages'
import { notionBodies } from './bodies'
import type { Kept } from '../../src/screen/kept'
import { keptOf, readNotion } from './notion-text'
import { placeOf } from './place'
import { documentOf, Texts } from './texts'
import { ApiError, type Bodies, type Row, type Rows } from './types'

const TOKEN = 'phosphoric:notion-token'
/** How often the page on the screen is looked at for changes made in Notion. */
const LOOK = 20_000
/** The most Notion takes in one request. */
const BIGGEST = 20 * 1024 * 1024

/** The id in a link to a Notion page, or an id itself, the way the API writes it. */
export function idIn(link: string): string | null {
	const [path, query = ''] = link.trim().split('#')[0].split('?')
	// A page open over a database's view is named by `p`.
	const at = /(?:^|&)p=([0-9a-f-]{32,36})(?:&|$)/i.exec(query)?.[1] ?? /([0-9a-f]{32})\/?$/i.exec(path.replace(/([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\/?$/i, '$1$2$3$4$5'))?.[1]
	const id = at?.replaceAll('-', '').toLowerCase()
	return id?.length === 32 ? id.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5') : null
}
const isNotion = (url: string) => /^https:\/\/([\w-]+\.)*notion\.(so|com|site)\//i.test(url)
/** The video a link to YouTube is of. */
export function youtube(link: string): string | undefined {
	const url = URL.parse(link)
	const host = url?.hostname.replace(/^(www|m|music)\./, '')
	const id = host === 'youtu.be' ? url!.pathname.split('/')[1] : /^youtube(-nocookie)?\.com$/.test(host ?? '') ? (url!.searchParams.get('v') ?? /^\/(?:embed|shorts|live)\/([^/]+)/.exec(url!.pathname)?.[1]) : undefined
	return id && /^[\w-]{11}$/.test(id) ? id : undefined
}
const same = (a: string, b: string) => a.replaceAll('-', '') === b.replaceAll('-', '')

export class NotionPages implements PageStore {
	readonly shared = true
	readonly words = { untitled: 'Untitled', gone: 'It goes to Notion’s Trash' }

	#rows: Row[] = []
	/** Pages opened by their link, and ones made here that the database hasn't told of yet. */
	#extra = new Map<string, Row & { linked: boolean }>()
	#ready: Promise<void>
	#bodies: Bodies
	#texts: Texts
	#tools: Tools
	#open = ''
	/** The token, or the wait for it. */
	#key: Promise<string> | null = null
	#give: ((token: string) => void) | null = null
	#stop: (() => void)[] = []

	constructor(
		private notion: Rows,
		bodies?: Bodies,
		private storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage,
	) {
		this.#bodies = bodies ?? notionBodies({ get: () => this.#token(), refused: (t) => this.#refused(t) })
		this.#texts = new Texts(
			this.#bodies,
			(id) => this.#tools?.changed(id),
			(message) => this.#tools?.tell(message),
		)
		this.#ready = new Promise((done) => {
			let told = false
			this.#stop.push(
				notion.watch((state) => {
					if (state.status === 'loading') return
					if (state.status === 'error') this.#tools?.tell(`The database can’t be read: ${state.error ?? 'Notion didn’t say why'}`)
					else {
						const was = new Map(this.#rows.map((r) => [r.id, r.edited]))
						this.#rows = state.rows
						for (const { id } of state.rows) this.#extra.delete(id)
						const open = state.rows.find((r) => r.id === this.#open)
						if (open && was.has(open.id) && was.get(open.id) !== open.edited) void this.#texts.check(open.id)
						if (state.more && !told) {
							told = true
							this.#tools?.tell(`Showing ${state.rows.length} pages. F1 finds the others`)
						}
					}
					done()
					this.#tools?.listed()
				}),
			)
		})
	}

	start(tools: Tools) {
		this.#tools = tools
		const look = () => {
			if (this.#open && document.visibilityState === 'visible') void this.#texts.check(this.#open)
		}
		const timer = setInterval(look, LOOK)
		window.addEventListener('focus', look)
		this.#stop.push(
			() => clearInterval(timer),
			() => window.removeEventListener('focus', look),
		)
	}
	stop() {
		for (const stop of this.#stop) stop()
	}

	// ── The token ──

	#kept(): string {
		try {
			return this.storage.getItem(TOKEN) ?? ''
		} catch {
			return ''
		}
	}
	#token(): Promise<string> {
		if (!this.#key) {
			const kept = this.#kept()
			this.#key = kept ? Promise.resolve(kept) : new Promise((give) => (this.#give = give))
			if (!kept) this.#askToken('Paste your Notion connection’s token')
		}
		return this.#key
	}
	#askToken(title: string) {
		this.#tools.tell('Needs a token: F1, then Connection token')
		this.#tools.ask({ kind: 'line', title, value: '', secret: true, done: (token) => this.#take(token.trim()) })
	}
	#take(token: string) {
		try {
			this.storage.setItem(TOKEN, token)
			this.#tools.tell('')
		} catch {
			this.#tools.tell('This browser won’t keep the token: it lasts until you reload')
		}
		const give = this.#give
		this.#give = null
		this.#key = Promise.resolve(token)
		give?.(token)
	}
	#refused(token: string) {
		// Several requests can be turned away at once: one question will do.
		if (this.#kept() !== token && this.#give) return
		try {
			this.storage.removeItem(TOKEN)
		} catch {
			// Then it wasn't kept.
		}
		this.#key = new Promise((give) => (this.#give = give))
		this.#askToken('Notion didn’t take that token. Paste another')
	}

	// ── Pages ──

	#info = (r: Row): PageInfo => ({ id: r.id, name: r.title || 'Untitled', edited: r.edited ? Date.parse(r.edited) : 0 })
	async list() {
		await this.#ready
		return [...this.#extra.values(), ...this.#rows].map(this.#info).sort((a, b) => b.edited - a.edited)
	}
	async read(id: string) {
		this.#open = id
		return this.#texts.read(id)
	}
	write(id: string, doc: Node | null, base?: Node | null) {
		const now = doc ?? toDoc('')
		return base ? this.#texts.save(id, now, base) : this.#texts.read(id).then((was) => this.#texts.save(id, now, was))
	}
	async create(name: string, markdown = '') {
		const title = name.trim()
		const id = await this.notion.create(title)
		const row = { id, title, edited: new Date().toISOString() }
		if (!this.#rows.some((r) => r.id === id)) this.#extra.set(id, { ...row, linked: false })
		if (markdown.trim()) await this.#texts.save(id, toDoc(markdown), await this.#texts.read(id))
		return this.#info(row)
	}
	async rename(id: string, name: string) {
		const title = name.trim()
		const extra = this.#extra.get(id)
		await (extra?.linked ? this.#bodies : this.notion).rename(id, title)
		if (extra) extra.title = title
		this.#rows = this.#rows.map((r) => (r.id === id ? { ...r, title } : r))
	}
	async remove(id: string) {
		await this.#bodies.trash(id)
		this.#open = ''
		this.#extra.delete(id)
		this.#rows = this.#rows.filter((r) => r.id !== id)
		this.#texts.forget(id)
	}

	/** Pictures go to Notion as they are. Its frame shows a file only from a `data:` address. */
	upload = (file: File): Promise<string> => {
		if (!/^(image|video|audio)\//.test(file.type)) return Promise.reject(new Error('Only pictures, video and sound can be added here'))
		if (file.size > BIGGEST) return Promise.reject(new Error('Notion takes files up to 20 MB from here'))
		return new Promise((done, fail) => {
			const reader = new FileReader()
			reader.onload = () => done(reader.result as string)
			reader.onerror = () => fail(new Error('The file couldn’t be read'))
			reader.readAsDataURL(file)
		})
	}
	/** Plain Markdown can't say all a Notion page holds, so its source is Notion's own. */
	readonly source = {
		write: (id: string, doc: Node) => this.#texts.written(id, doc),
		read: (text: string) => documentOf(readNotion(text).doc),
	}
	trouble(e: unknown): string {
		if (e instanceof ApiError) {
			if (e.code === 'object_not_found') return 'The connection hasn’t been given this page'
			if (e.code === 'restricted_resource') return 'The connection isn’t allowed to do that'
			return `Notion says: ${e.message}`
		}
		// What a browser throws when a request never got there.
		if (e instanceof TypeError) return 'Notion can’t be reached'
		return e instanceof Error ? e.message : 'Something went wrong'
	}

	// ── Links and commands ──

	/** Opens a page here, whether or not it's in the database. */
	async #go(id: string) {
		let row = [...this.#rows, ...this.#extra.values()].find((r) => same(r.id, id))
		if (!row) {
			row = await this.#bodies.page(id)
			this.#extra.set(row.id, { ...row, linked: true })
		}
		await this.#tools.show(this.#info(row))
	}
	/** Follows a link: a Notion page opens here, anything else through Notion. */
	async follow(url: string): Promise<void> {
		const id = isNotion(url) ? idIn(url) : null
		try {
			if (id) return await this.#go(id)
		} catch {
			// Not one the connection can read: Notion may still show it.
		}
		try {
			await this.notion.visit(url)
		} catch {
			await navigator.clipboard.writeText(url).then(
				() => this.#tools.tell('Notion won’t open that site from here: link copied'),
				() => this.#tools.tell('Notion won’t open that site from here'),
			)
		}
	}
	/** A page here opens here. Any other block's page opens in Notion, at its top: neither a side peek nor a link of ours can go to a block, so its link is there to copy. */
	kept(block: unknown): Kept | null {
		const { type = '', notion = '', attrs, text = String(attrs?.name ?? '') } = (block ?? {}) as { type?: string; text?: string; notion?: string; attrs?: { name?: string } }
		if (/^<page\b/.test(notion)) return { name: 'Page', text, buttons: [{ label: 'Open', run: () => this.pressed(block) }] }
		const { name, source } = keptOf(type, notion)
		const tube = youtube(source)
		return {
			name: tube ? 'YouTube' : name,
			text: text || source,
			still: tube && `https://i.ytimg.com/vi/${tube}/hqdefault.jpg`,
			buttons: [
				{ label: 'Open in Notion', run: () => this.#beside() },
				{ label: 'Copy link', run: (doc, pos) => void this.#copyLink(type.replace('notion_', ''), source, doc, pos).catch(this.#failed) },
			],
		}
	}
	async #copyLink(name: string, source: string, doc: Node, pos: number) {
		const page = this.#open
		this.#tools.tell('Finding the block…')
		// One Notion's text has no words for is given by its address.
		const named = name === 'unknown' ? /#([0-9a-f]{32})$/.exec(source)?.[1] : undefined
		const block = named ?? (await placeOf(doc, pos, page, (id) => this.#bodies.children(id)))
		const link = `https://app.notion.com/p/${page.replaceAll('-', '')}${block ? `#${block.replaceAll('-', '')}` : ''}`
		const copied = await writeClipboard({ text: link })
		this.#tools.tell(!copied ? '' : block ? 'Link to the block copied' : 'Couldn’t tell which block it is: link to its page copied')
		if (!copied) this.#tools.ask({ kind: 'line', title: 'Copy this link', value: link, done: () => {} })
	}
	#beside() {
		const id = this.#open
		// The SDK shows only what the block was given: the database's pages.
		if (![...this.#rows, ...this.#extra.values()].some((r) => same(r.id, id) && !('linked' in r && r.linked))) return this.#tools.tell('Only this database’s pages can be shown in Notion from here')
		void this.notion.open(id).catch(this.#failed)
	}
	/** A subpage, or a page named in the text, opens. */
	pressed(block: unknown) {
		const { notion = '' } = (block ?? {}) as { notion?: string }
		const url = /^<(?:page|mention|database)\b[^>]*\burl="([^"]+)"/.exec(notion)?.[1]
		if (url && isNotion(url)) void this.follow(url)
	}
	async #find(words: string) {
		const id = idIn(words)
		if (id) return this.#go(id)
		const found = await this.#bodies.find(words)
		if (!found.length) return this.#tools.tell('No page by that name that the connection can read')
		this.#tools.ask({ kind: 'list', title: `Pages with “${words}”`, commands: found.map((r): Command => ({ label: r.title || 'Untitled', run: (): void => void this.#go(r.id).catch(this.#failed) })) })
	}
	#failed = (e: unknown): void => this.#tools.tell(this.trouble(e))
	commands(): Command[] {
		const open = this.#open
		return [
			{
				label: 'Open a Notion page by name or link',
				run: () => this.#tools.ask({ kind: 'line', title: 'Name of a page, or its link', value: '', done: (words) => void this.#find(words).catch(this.#failed) }),
			},
			...(open && this.#rows.some((r) => r.id === open) ? [{ label: 'Show this page in Notion', run: (): void => void this.notion.open(open).catch(this.#failed) }] : []),
			{ label: 'Connection token', run: () => this.#askToken('Paste your Notion connection’s token') },
		]
	}
}
