import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Ask, Tools } from '../../src/screen/pages'
import { idIn, NotionPages, youtube } from './notion-pages'
import { idOf, standIn } from './stand-in'

beforeEach(() => {
	vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} })
	vi.stubGlobal('document', { visibilityState: 'visible' })
})
let store: NotionPages
afterEach(() => (store?.stop(), vi.unstubAllGlobals()))

function start(token = 'token', bodies = true) {
	const { rows, bodies: made } = standIn()
	const kept = new Map([['phosphoric:notion-token', token]])
	const asked: Ask[] = []
	const tools = { ask: (a: Ask) => asked.push(a), show: vi.fn(async () => {}), tell: vi.fn(), listed: vi.fn(), changed: vi.fn() } satisfies Tools
	store = new NotionPages(rows, bodies ? made : undefined, { getItem: (k) => kept.get(k) || null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) })
	store.start(tools)
	return { tools, asked, kept, made }
}

test('finds the id in any link to a page', () => {
	const id = '0123abcd-0123-4bcd-8123-0123456789ab'
	const bare = id.replaceAll('-', '')
	for (const link of [id, bare, `https://www.notion.so/team/A-page-${bare}`, `https://app.notion.com/p/${bare}?pvs=4#block`, `https://www.notion.so/${'f'.repeat(32)}?v=${'e'.repeat(32)}&p=${bare}&pm=s`, ` https://x.notion.site/${id}/ `]) expect(idIn(link), link).toBe(id)
	for (const words of ['notes', 'https://example.com', 'a shopping list for december and more']) expect(idIn(words)).toBeNull()
})

test('makes, renames and deletes pages', async () => {
	start()
	expect((await store.list()).map((p) => p.name)).toEqual(['Welcome to the terminal', 'Shift log', 'Parts to order'])
	const made = await store.create(' New one ', 'Some *text*')
	expect((await store.list())[0]).toMatchObject({ id: made.id, name: 'New one' })
	expect((await store.read(made.id)).textContent).toBe('Some text')
	await store.rename(made.id, 'Other')
	expect((await store.list())[0].name).toBe('Other')
	await store.remove(made.id)
	expect(await store.list()).toHaveLength(3)
})

test('a link to a Notion page opens it here', async () => {
	const { tools } = start()
	await store.follow(`https://www.notion.so/Shift-log-${idOf(1).replaceAll('-', '')}`)
	expect(tools.show).toHaveBeenCalledWith(expect.objectContaining({ name: 'Shift log' }))
})

test('asks for a token once, however much is waiting for it, and keeps it', async () => {
	const { asked, kept } = start('', false)
	const used: string[] = []
	vi.stubGlobal('fetch', async (_: string, init: { headers: Record<string, string> }) => {
		used.push(init.headers.Authorization)
		const ok = init.headers.Authorization === 'Bearer good'
		return { ok, status: ok ? 200 : 401, headers: new Headers(), json: async () => ({ markdown: 'Hello' }) }
	})
	const reads = Promise.all([store.read(idOf(0)), store.read(idOf(1))])
	const answer = (value: string) => {
		const last = asked.at(-1)
		if (last?.kind !== 'line') throw new Error('No line asked for')
		expect(last.secret).toBe(true)
		last.done(value)
	}
	await vi.waitFor(() => expect(asked).toHaveLength(1))
	answer('bad')
	await vi.waitFor(() => expect(asked).toHaveLength(2))
	expect(kept.has('phosphoric:notion-token')).toBe(false)
	answer(' good ')
	expect((await reads).map((d) => d.textContent)).toEqual(['Hello', 'Hello'])
	expect(kept.get('phosphoric:notion-token')).toBe('good')
	expect(asked).toHaveLength(2)
})

test('a block that can’t be edited opens its page in Notion, and a YouTube video has its still', async () => {
	const { tools } = start()
	const shown = vi.spyOn((store as unknown as { notion: { open(id: string): Promise<void> } }).notion, 'open').mockResolvedValue()
	await store.list()
	await store.read(idOf(1))
	const video = store.kept({ type: 'notion_video', text: 'A talk', notion: '<video source="https://www.youtube.com/watch?v=aqz-KE-bpKQ&amp;t=9">\nA talk\n</video>' })!
	expect(video).toMatchObject({ name: 'YouTube', text: 'A talk', still: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg', open: { label: 'Open in Notion' } })
	video.open!.run()
	expect(shown).toHaveBeenCalledWith(idOf(1))
	expect(store.kept({ type: 'notion_bookmark', text: '', notion: '<bookmark source="https://example.com" />' })).toMatchObject({ name: 'Bookmark', text: 'https://example.com', still: undefined })
	expect(store.kept({ type: 'notion_unknown', text: '', notion: '<unknown url="https://example.com" alt="link_to_page" />' })).toMatchObject({ name: 'Link to page' })
	expect(store.kept({ type: 'audio', attrs: { src: 'https://example.com/a.mp3', name: 'A song' } })).toMatchObject({ name: 'Audio', text: 'A song' })
	expect(tools.tell).not.toHaveBeenCalled()
	// A subpage opens here.
	store.kept({ type: 'notion_page', text: 'Shift log', notion: `<page url="https://www.notion.so/${idOf(2).replaceAll('-', '')}">\nParts\n</page>` })!.open!.run()
	await vi.waitFor(() => expect(tools.show).toHaveBeenCalledWith(expect.objectContaining({ name: 'Parts to order' })))
	expect(shown).toHaveBeenCalledTimes(1)
})

test('finds the video in any link to YouTube', () => {
	for (const link of ['https://youtu.be/aqz-KE-bpKQ?t=3', 'https://m.youtube.com/watch?app=x&v=aqz-KE-bpKQ', 'https://www.youtube.com/shorts/aqz-KE-bpKQ', 'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ']) expect(youtube(link), link).toBe('aqz-KE-bpKQ')
	for (const link of ['', 'https://vimeo.com/1', 'https://www.youtube.com/@someone', 'https://notyoutube.com/watch?v=aqz-KE-bpKQ']) expect(youtube(link), link).toBeUndefined()
})
