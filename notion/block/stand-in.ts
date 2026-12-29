/** Stand-ins for Notion, for running the block in a plain browser tab. They answer as slowly as a server would. */
import { ApiError, type Bodies, type Body, type Row, type Rows, type RowsState } from './types'

const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms))

const PAGES: [title: string, markdown: string][] = [
	[
		'Welcome to the terminal',
		`# Welcome

These pages are made up: outside Notion, Phosphoric has no database to open. They act like Notion’s, <b>bold</b>, <span color="red">red</span> and all.

<callout icon="💡" color="yellow_bg">
A callout, as Notion writes one
</callout>

- [x] Open a page
- [ ] Change something

<page url="https://www.notion.so/00000000000040008000000000000002">
Shift log
</page>`,
	],
	['Shift log', '## Tuesday\n\n- Tape 4 replaced\n- Line printer out of paper, again\n\n> Somebody unplugged the terminal in room 12.'],
	['Parts to order', '| Part | Count |\n| --- | --- |\n| Fuse | 12 |\n| Ribbon | 3 |'],
]
export const idOf = (i: number) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`

export function standIn(): { rows: Rows; bodies: Bodies } {
	let rows: Row[] = PAGES.map(([title], i) => ({ id: idOf(i), title, edited: new Date(Date.now() - i * 3_600_000).toISOString() }))
	const text = new Map(PAGES.map(([, body], i) => [idOf(i), body]))
	const watching = new Set<(s: RowsState) => void>()
	const tell = () => watching.forEach((fn) => fn({ status: 'ready', rows: [...rows], more: false }))
	const touch = (id: string, more: Partial<Row> = {}) => {
		rows = rows.map((r) => (r.id === id ? { ...r, ...more, edited: new Date().toISOString() } : r))
		tell()
	}
	const body = (id: string): Body => {
		const markdown = text.get(id)
		if (markdown === undefined) throw new ApiError('object_not_found', 'No such page')
		return { markdown, truncated: false, warnings: [] }
	}
	const files = new Map<string, string>()
	const bodies: Bodies = {
		read: async (id) => (await wait(), body(id)),
		change: async (id, change) => {
			await wait()
			let now = body(id).markdown
			if (change.type === 'replace_content') now = change.replace_content.new_str
			else
				for (const { old_str, new_str } of change.update_content.content_updates) {
					if (now.split(old_str).length !== 2) throw new ApiError('validation_error', 'old_str has to match one place')
					now = now.replace(old_str, () => new_str)
				}
			// Notion drops the spaces at a paragraph's end.
			now = now.replace(/[ \t]+$/gm, '')
			for (const [ref, src] of files) now = now.replaceAll(ref, src)
			text.set(id, now)
			touch(id)
			return body(id)
		},
		upload: async (file) => {
			await wait()
			const ref = `https://upload.invalid/${files.size + 1}-`
			files.set(ref, `data:${file.type};base64,${btoa(Array.from(new Uint8Array(await file.arrayBuffer()), (b) => String.fromCharCode(b)).join(''))}`)
			return ref
		},
		children: async () => [],
		trash: async (id) => {
			await wait()
			rows = rows.filter((r) => r.id !== id)
			text.delete(id)
			tell()
		},
		page: async (id) => {
			await wait()
			const row = rows.find((r) => r.id === id)
			if (!row) throw new ApiError('object_not_found', 'No such page')
			return row
		},
		rename: async (id, title) => (await wait(), touch(id, { title })),
		find: async (words) => (await wait(), rows.filter((r) => r.title.toLowerCase().includes(words.toLowerCase()))),
	}
	return {
		bodies,
		rows: {
			watch: (fn) => {
				watching.add(fn)
				fn({ status: 'loading', rows: [], more: false })
				void wait().then(tell)
				return () => void watching.delete(fn)
			},
			create: async (title) => {
				await wait()
				const id = crypto.randomUUID()
				text.set(id, '')
				rows = [{ id, title, edited: new Date().toISOString() }, ...rows]
				tell()
				return id
			},
			rename: async (id, title) => (await wait(), touch(id, { title })),
			open: async () => Promise.reject(new Error('This isn’t Notion, so there’s nothing to show it in')),
			visit: async () => Promise.reject(new Error('This isn’t Notion')),
		},
	}
}
