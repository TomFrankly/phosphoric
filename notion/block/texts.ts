/**
 * Pages' text: read from Notion, given to the editor as its document, and saved by sending only the pieces
 * that changed (notion-text.ts, change.ts). When a page changed in Notion meanwhile, the two are joined by
 * the editor's own merge. Which version a save was made from is told by the very document it names.
 */
import type { Node } from 'prosemirror-model'
import { docJSON, readDoc } from '@parasolui/editor'
import { mergeDocs } from '@parasolui/editor/merge'
import { schema } from '../../src/screen/pages'
import { changeFor } from './change'
import { answered, holds, type Json, type Piece, readNotion, writeNotion } from './notion-text'
import { ApiError, type Bodies } from './types'

type Text = {
	/** As Notion last gave it. */
	markdown: string
	pieces: Piece[]
	/** What the editor has, or is about to be given. */
	doc: Node
	/** When Notion gave it (ms). */
	at: number
	/** Notion left the end of it out. */
	cut: boolean
}
type Waiting = { doc: Node; base: Node; done: Promise<void> }

/** The addresses of a page's own files are signed for an hour. */
const SIGNED = 50 * 60_000
/** The text without its files' signatures, which are new with every answer, and without the spaces at lines' ends, which Notion drops. */
const steady = (md: string) => md.replace(/(https:\/\/[^\s)"?]+)\?[^\s)"]*(?:X-Amz-|[Ss]ignature=)[^\s)"]*/g, '$1').replace(/[ \t]+$/gm, '').trimEnd()
const json = (doc: Node) => docJSON(doc) as Json

export function documentOf(from: Json): Node {
	const { doc, readOnly } = readDoc(schema, from)
	if (readOnly) throw new Error('This page has blocks nested too deep to be kept, so it can’t be opened here.')
	return doc
}

/** A file kept in a document as a `data:` address. */
export function fileOf(src: string, name: string): File | null {
	const m = /^data:([^;,]*)((?:;[^;,]*)*?)(;base64)?,(.*)$/s.exec(src)
	if (!m) return null
	const type = m[1] || 'application/octet-stream'
	const raw = m[3] ? atob(m[4]) : decodeURIComponent(m[4])
	return new File([Uint8Array.from(raw, (c) => c.charCodeAt(0))], `${name}.${type.split('/')[1]?.replace(/\+.*$/, '').replace('jpeg', 'jpg') || 'bin'}`, { type })
}

export class Texts {
	#texts = new Map<string, Text>()
	#asking = new Map<string, Promise<Text>>()
	#line = new Map<string, Promise<unknown>>()
	/** The newest save of each page that hasn't started. */
	#waiting = new Map<string, Waiting>()
	/** What a save that failed was made from: whatever comes after it is made from that too. */
	#failed = new WeakMap<Node, Node>()
	/** Files sent already, by the address the document has. */
	#sent = new Map<string, string>()

	constructor(
		private bodies: Bodies,
		/** A page's text is no longer what the editor was given. */
		private changed: (id: string) => void,
		private tell: (message: string) => void,
	) {}

	#made(markdown: string, cut: boolean): Text {
		const { doc, pieces } = readNotion(markdown)
		return { markdown, pieces, doc: documentOf(doc), at: Date.now(), cut }
	}
	async read(id: string): Promise<Node> {
		return (await this.#read(id)).doc
	}
	#read(id: string): Promise<Text> {
		const have = this.#texts.get(id)
		if (have) return Promise.resolve(have)
		const asking = this.#asking.get(id)
		if (asking) return asking
		const asked = this.bodies
			.read(id)
			.then((got) => {
				const t = this.#made(got.markdown, got.truncated)
				this.#texts.set(id, t)
				if (t.cut) this.tell('Very long page: Notion sent only its start')
				return t
			})
			.finally(() => this.#asking.delete(id))
		this.#asking.set(id, asked)
		return asked
	}
	forget(id: string) {
		this.#texts.delete(id)
	}
	/** The text in Notion's own Markdown, with what nobody touched as Notion wrote it. */
	written(id: string, doc: Node): string {
		return writeNotion(json(doc), this.#texts.get(id)?.pieces)
			.map((p) => p.text)
			.join('\n\n')
	}

	/** Reads a page again, and says so if it changed in Notion. */
	check(id: string): Promise<void> {
		return this.#inLine(id, async () => {
			const t = this.#texts.get(id)
			const got = t && (await this.bodies.read(id).catch((): null => null))
			if (!got) return
			const same = steady(got.markdown) === steady(t.markdown)
			const old = Date.now() - t.at > SIGNED && got.markdown !== t.markdown
			t.cut = got.truncated
			if (same && !old) t.pieces = answered(t.pieces, got.markdown)
			else {
				const now = this.#made(got.markdown, got.truncated)
				t.doc = now.doc
				t.pieces = now.pieces
			}
			t.markdown = got.markdown
			if (same && !old) return
			t.at = Date.now()
			this.changed(id)
		})
	}

	/** One thing at a time for each page. */
	#inLine<T>(id: string, run: () => Promise<T>): Promise<T> {
		const now = (this.#line.get(id) ?? Promise.resolve()).then(run, run)
		const kept = now.catch(() => {})
		this.#line.set(id, kept)
		void kept.then(() => this.#line.get(id) === kept && this.#line.delete(id))
		return now
	}

	/** Saves a page's text, made from its `base`. Saves that pile up behind a slow one go as one. */
	save(id: string, doc: Node, base: Node): Promise<void> {
		const ahead = this.#waiting.get(id)
		if (ahead) {
			// It holds everything the one ahead did, and was made from the same if nothing came in between.
			if (base !== ahead.doc) ahead.base = base
			ahead.doc = doc
			return ahead.done
		}
		const next: Waiting = { doc, base, done: Promise.resolve() }
		this.#waiting.set(id, next)
		next.done = this.#inLine(id, async () => {
			this.#waiting.delete(id)
			let from = next.base
			for (let was = this.#failed.get(from); was; was = this.#failed.get(from)) from = was
			try {
				await this.#send(id, next.doc, from)
			} catch (e) {
				if (next.doc !== from) this.#failed.set(next.doc, from)
				throw e
			}
			this.#failed.delete(next.doc)
		})
		return next.done
	}
	async #send(id: string, mine: Node, base: Node): Promise<void> {
		const t = await this.#read(id)
		let doc = base === t.doc ? mine : this.#join(base, mine, t.doc)
		let joined = doc !== mine
		let putBack = false
		await this.#sendFiles(json(doc))
		for (let tries = 0; ; tries++) {
			const before = writeNotion(json(doc), t.pieces)
			const now = before.map((p) => ({ ...p, text: this.#named(p.text) }))
			const gone = this.#missing(t, now)
			putBack = gone.length > 0
			now.push(...gone)
			const was = new Set(t.pieces)
			const change = changeFor(
				t.pieces.map((p) => p.text),
				now.map((p) => p.text),
			)
			if (!change) {
				t.pieces = now
				break
			}
			const whole = change.type === 'replace_content'
			if (whole && t.cut) throw new Error('Not saved: Notion takes no change this wide in a page this long')
			try {
				// The same text not found where it was, a second time: all of it is sent.
				const all = { type: 'replace_content' as const, replace_content: { new_str: now.map((p) => p.text).join('\n\n') } }
				const got = await this.bodies.change(id, tries === 2 && !whole && !t.cut ? all : change)
				for (const w of got.warnings) console.warn('Notion warned about a save:', w)
				t.markdown = got.markdown
				t.at = Date.now()
				// A block nobody touched here came back different (or there's another): the text changed in Notion too, elsewhere in the page.
				const back = answered(now, got.markdown)
				const elsewhere = back.length !== now.length || back.some((p, i) => !!before[i] && was.has(before[i]) && steady(p.text) !== steady(before[i].text))
				t.pieces = back
				if (elsewhere) {
					const theirs = this.#made(got.markdown, t.cut)
					;[doc, t.pieces, joined] = [theirs.doc, theirs.pieces, true]
				}
				break
			} catch (e) {
				if (!(e instanceof ApiError) || e.code !== 'validation_error' || whole || tries >= 2) throw e
				const there = await this.bodies.read(id)
				t.cut = there.truncated
				if (t.cut && tries) throw e
				if (steady(there.markdown) === steady(t.markdown)) t.pieces = answered(t.pieces, there.markdown)
				else {
					const theirs = this.#made(there.markdown, there.truncated)
					doc = this.#join(t.doc, doc, theirs.doc)
					joined = true
					t.pieces = theirs.pieces
					t.doc = theirs.doc
				}
				t.markdown = there.markdown
			}
		}
		t.doc = mine
		if (!joined && !putBack) return
		// The editor has what it sent: the joined text comes to it as a change from outside.
		if (putBack) {
			const now = this.#made(t.markdown, t.cut)
			t.doc = now.doc
			t.pieces = now.pieces
		} else t.doc = doc
		setTimeout(() => this.changed(id))
	}
	#join(base: Node, mine: Node, theirs: Node): Node {
		// The editor's documents are of its own schema, which is equal to this one but not the same.
		const [b, m, t] = [base, mine, theirs].map((d) => documentOf(json(d)))
		const { doc, conflicts } = mergeDocs(b, m, t)
		if (conflicts.length) this.tell('Edited in Notion too: kept yours here, theirs is in its history')
		return doc
	}

	/** A subpage left out of the text would be deleted in Notion, with everything in it: it goes back at the end. */
	#missing(t: Text, now: Piece[]): Piece[] {
		const text = now.map((p) => p.text).join('\n\n')
		const gone = holds(t.pieces.map((p) => p.text).join('\n\n')).filter((h) => !text.includes(`"${h.url}"`))
		if (gone.length) this.tell('Subpages can only be deleted in Notion: it’s back, at the end')
		return gone.map((h) => ({ text: h.text, keys: [] as string[] }))
	}

	async #sendFiles(doc: Json): Promise<void> {
		const srcs: { src: string; name: string }[] = []
		const walk = (n: Json) => {
			const src = n.attrs?.src
			if (typeof src === 'string' && src.startsWith('data:') && !this.#sent.has(src)) srcs.push({ src, name: n.type })
			n.content?.forEach(walk)
		}
		walk(doc)
		for (const { src, name } of srcs) {
			const file = fileOf(src, name)
			if (!file) throw new Error('Not saved: a picture couldn’t be read')
			this.#sent.set(src, await this.bodies.upload(file))
		}
	}
	#named(text: string): string {
		if (text.includes('data:')) for (const [src, ref] of this.#sent) text = text.replaceAll(src, ref)
		return text
	}
}
