import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Ask, Tools } from '../../src/screen/pages'
import { idIn, NotionPages } from './notion-pages'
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
