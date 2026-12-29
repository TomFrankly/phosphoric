/**
 * Pages' text over the public API. The SDK can't read it, so this needs a token of its own: an internal
 * connection's, which reaches only the pages it has been given. It goes nowhere but api.notion.com.
 */
import { ApiError, type Bodies, type Body, type Row } from './types'

const API = 'https://api.notion.com/v1'
/**
 * Notion's Markdown has no way to name an uploaded file (it drops an address it doesn't know), so the
 * text goes with this address and the upload's id, and the block is then given the file.
 */
const PENDING = 'https://upload.invalid/'
/** A browser finishes a request this small after its page has gone (the limit is 64 KiB for all of them). */
const LAST_WORDS = 60_000

export type Token = {
	get(): Promise<string>
	/** Notion wouldn't take it: the next `get` waits for another. */
	refused(token: string): void
}

export function notionBodies(token: Token): Bodies {
	async function ask<T>(path: string, method: 'GET' | 'PATCH' | 'POST', body?: object | FormData, tries = 3): Promise<T> {
		const form = body instanceof FormData
		const sent = body && (form ? body : JSON.stringify(body))
		const key = await token.get()
		const res = await fetch(`${API}${path}`, {
			method,
			// A form names its own type, with the boundary the browser picks.
			headers: { Authorization: `Bearer ${key}`, 'Notion-Version': '2026-12-01', ...(body && !form && { 'Content-Type': 'application/json' }) },
			...(sent && { body: sent }),
			keepalive: method === 'PATCH' && typeof sent === 'string' && new TextEncoder().encode(sent).length < LAST_WORDS,
		})
		if ((res.status === 429 || res.status === 529) && tries > 0) {
			await new Promise((r) => setTimeout(r, Math.min(Number(res.headers.get('Retry-After')) || 1, 60) * 1000))
			return ask(path, method, body, tries - 1)
		}
		if (res.status === 401) {
			token.refused(key)
			return ask(path, method, body, tries)
		}
		const got = (await res.json().catch((): object => ({}))) as T & { code?: string; message?: string }
		if (!res.ok) throw new ApiError(got.code ?? String(res.status), got.message ?? `Notion answered ${res.status}`)
		return got
	}

	type Markdown = { markdown?: string; truncated?: boolean; warnings?: { code: string; message?: string }[] }
	const text = (got: Markdown): Body => {
		if (got.markdown === undefined) throw new ApiError('no_markdown', 'Notion answered without the page’s text')
		return { markdown: got.markdown, truncated: !!got.truncated, warnings: (got.warnings ?? []).map((w) => (w.message ? `${w.code}: ${w.message}` : w.code)) }
	}
	const read = async (id: string): Promise<Body> => text(await ask(`/pages/${id}/markdown?markdown_version=v2`, 'GET'))

	type Block = { id: string; type: string; has_children?: boolean; [type: string]: unknown }
	async function* blocksIn(parent: string): AsyncGenerator<Block> {
		for (let cursor: string | null = ''; cursor !== null; ) {
			const got: { results: Block[]; has_more: boolean; next_cursor: string | null } = await ask(`/blocks/${parent}/children?page_size=100${cursor && `&start_cursor=${cursor}`}`, 'GET')
			yield* got.results
			cursor = got.has_more ? got.next_cursor : null
		}
	}
	/** Gives the blocks that stand for an upload (see PENDING) the file itself, wherever they are in the page. */
	async function attach(parent: string, left: Set<string>): Promise<void> {
		for await (const block of blocksIn(parent)) {
			const url = (block[block.type] as { external?: { url?: string } } | undefined)?.external?.url ?? ''
			if (url.startsWith(PENDING)) {
				await ask(`/blocks/${block.id}`, 'PATCH', { [block.type]: { file_upload: { id: url.slice(PENDING.length) } } })
				left.delete(url)
			}
			// A subpage's own blocks aren't this page's.
			if (block.has_children && left.size && !/^child_/.test(block.type)) await attach(block.id, left)
			if (!left.size) return
		}
	}

	type Titled = { id: string; last_edited_time?: string; properties?: Record<string, { type: string; title?: { plain_text: string }[] }> }
	const titleOf = (page: Titled) => Object.entries(page.properties ?? {}).find(([, p]) => p.type === 'title')
	const row = (page: Titled): Row => ({ id: page.id, title: titleOf(page)?.[1].title?.map((t) => t.plain_text).join('') ?? '', edited: page.last_edited_time ?? null })

	return {
		read,
		change: async (id, change) => {
			const got = text(await ask(`/pages/${id}/markdown`, 'PATCH', { markdown_version: 'v2', ...change }))
			const left = new Set(got.markdown.match(new RegExp(`${PENDING.replaceAll('.', '\\.')}[\\w-]+`, 'g')))
			if (!left.size) return got
			await attach(id, left)
			return { ...(await read(id)), warnings: got.warnings }
		},
		upload: async (file) => {
			const { id } = await ask<{ id: string }>('/file_uploads', 'POST', { mode: 'single_part', filename: file.name, content_type: file.type })
			const form = new FormData()
			form.set('file', file)
			await ask(`/file_uploads/${id}/send`, 'POST', form)
			return PENDING + id
		},
		children: async (id) => {
			const all: Block[] = []
			for await (const block of blocksIn(id)) all.push(block)
			return all
		},
		trash: async (id) => void (await ask(`/pages/${id}`, 'PATCH', { in_trash: true })),
		page: async (id) => row(await ask<Titled>(`/pages/${id}`, 'GET')),
		rename: async (id, title) => {
			const [name] = titleOf(await ask<Titled>(`/pages/${id}`, 'GET')) ?? ['title']
			await ask(`/pages/${id}`, 'PATCH', { properties: { [name]: { title: [{ type: 'text', text: { content: title } }] } } })
		},
		find: async (words) => (await ask<{ results: Titled[] }>('/search', 'POST', { query: words, filter: { property: 'object', value: 'page' }, page_size: 25 })).results.map(row),
	}
}
