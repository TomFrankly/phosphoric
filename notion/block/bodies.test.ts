import { afterEach, expect, test, vi } from 'vitest'
import { notionBodies } from './bodies'

afterEach(() => vi.unstubAllGlobals())
type Init = { method: string; headers: Record<string, string>; body?: string | FormData; keepalive: boolean }
const answers = (give: (path: string, init: Init) => { status?: number; body?: unknown }) => {
	const asked: string[] = []
	vi.stubGlobal('fetch', async (url: string, init: Init) => {
		const path = url.replace('https://api.notion.com/v1', '')
		asked.push(`${init.method} ${path}`)
		const { status = 200, body = {} } = give(path, init)
		return { ok: status < 400, status, headers: new Headers(), json: async () => body }
	})
	return asked
}
const fixed = { get: async () => 'x', refused: () => {} }

test('gives an image in a list the file that was uploaded for it', async () => {
	let markdown = ''
	const asked = answers((path, init) => {
		const body = typeof init.body === 'string' ? JSON.parse(init.body) : null
		if (path === '/file_uploads') return { body: { id: 'up-1' } }
		if (path.startsWith('/pages/')) {
			if (init.method === 'PATCH') markdown = body.replace_content.new_str
			return { body: { markdown, truncated: false } }
		}
		if (path.startsWith('/blocks/p/children')) return { body: { results: [{ id: 'sub', type: 'child_page', has_children: true, child_page: {} }, { id: 'li', type: 'bulleted_list_item', has_children: true, bulleted_list_item: {} }], has_more: false, next_cursor: null } }
		if (path.startsWith('/blocks/li/children')) return { body: { results: [{ id: 'img', type: 'image', image: { type: 'external', external: { url: 'https://upload.invalid/up-1' } } }], has_more: false, next_cursor: null } }
		if (path === '/blocks/img') markdown = markdown.replace('https://upload.invalid/up-1', `https://files/${body.image.file_upload.id}`)
		return {}
	})
	const bodies = notionBodies(fixed)
	const ref = await bodies.upload(new File(['a'], 'a.png', { type: 'image/png' }))
	const got = await bodies.change('p', { type: 'replace_content', replace_content: { new_str: `- One\n  ![](${ref})` } })
	expect(got.markdown).toBe('- One\n  ![](https://files/up-1)')
	expect(asked.filter((a) => a.includes('/blocks/'))).toEqual(['GET /blocks/p/children?page_size=100', 'GET /blocks/li/children?page_size=100', 'PATCH /blocks/img'])
})

test('waits for another token when Notion turns one away', async () => {
	let token = 'old'
	answers((_, init) => (init.headers.Authorization === 'Bearer new' ? { body: { markdown: 'Hello' } } : { status: 401 }))
	const bodies = notionBodies({ get: async () => token, refused: (t) => void (expect(t).toBe('old'), (token = 'new')) })
	expect((await bodies.read('p')).markdown).toBe('Hello')
})

test('renames a page by whatever its title property is called', async () => {
	let sent = {}
	answers((_, init) => (init.method === 'GET' ? { body: { id: 'p', properties: { Tag: { type: 'select' }, Task: { type: 'title', title: [{ plain_text: 'Old' }] } } } } : ((sent = JSON.parse(init.body as string)), {})))
	const bodies = notionBodies(fixed)
	expect((await bodies.page('p')).title).toBe('Old')
	await bodies.rename('p', 'New')
	expect(sent).toEqual({ properties: { Task: { title: [{ type: 'text', text: { content: 'New' } }] } } })
})
