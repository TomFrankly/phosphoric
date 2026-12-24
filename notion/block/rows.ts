/** The database's pages through Notion's custom blocks SDK. Loaded only inside Notion, or its dev shell. */
import { initCustomBlock, type NotionRichTextItem } from '@notionhq/custom-blocks'
import { NotionDataSource } from '@notionhq/custom-blocks/data-sources'
import { openExternalUrl, openPage } from '@notionhq/custom-blocks/navigation'
import { createPage } from '@notionhq/custom-blocks/pages'
import type { Rows } from './types'

/** The most rows Notion gives one query. */
const MOST = 999

/** (Text just written may come back as it was sent, without `plainText`.) */
const plain = (items: readonly NotionRichTextItem[]) => items.map((t) => t.plainText ?? (t.text as { content?: string } | undefined)?.content ?? '').join('')
const title = (text: string) => ({ title: { type: 'title' as const, title: [{ type: 'text' as const, text: { content: text } }] } })
const done = (answer: { status: string; error?: { message: string } }) => {
	if (answer.status === 'error') throw new Error(answer.error?.message ?? 'Notion couldn’t do it')
}

export async function notionRows(): Promise<Rows> {
	await initCustomBlock()
	const pages = NotionDataSource.fromKey('pages')
	return {
		watch: (onchange) =>
			pages.createQuery().subscribe({
				limit: MOST,
				onSnapshot: (s) =>
					onchange({
						status: s.status === 'success' ? 'ready' : s.status,
						more: s.hasMore,
						error: s.error?.message,
						rows: s.items.map(({ page, data }) => {
							const name = data.getPropertyByKey('title')
							return { id: page.target.pageId, title: name?.type === 'title' && !name.restricted ? plain(name.title) : '', edited: data.lastEditedTime }
						}),
					}),
			}),
		create: async (text) => {
			const made = await createPage({ parent: pages, properties: title(text) })
			if (made.status === 'error') throw new Error(made.error.message)
			return made.page.target.pageId
		},
		rename: async (id, text) => done(await pages.page(id).updateByKey({ properties: title(text) })),
		open: async (id) => done(await openPage(pages.page(id), { mode: 'side_peek' })),
		visit: async (url) => done(await openExternalUrl(url)),
	}
}
