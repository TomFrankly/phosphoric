import { readFileSync } from 'node:fs'
import { expect, type Frame, type Page, test } from '@playwright/test'
import { keyOf, readNotion } from '../block/notion-text'

async function screenOf(page: Page): Promise<Frame> {
	const found = async () => {
		for (const f of page.frames()) if (f.url() === 'about:blank' && (await f.locator('footer').count())) return f
	}
	await expect.poll(async () => !!(await found()), { timeout: 30_000 }).toBe(true)
	return found()
}
const watch = (page: Page) => {
	const errors: string[] = []
	page.on('pageerror', (e) => errors.push(e.message))
	return errors
}

test('opens, writes and saves a page', async ({ page }) => {
	const errors = watch(page)
	await page.goto('http://localhost:5436/')
	const screen = await screenOf(page)
	await expect(screen.locator('nav button')).toHaveText(['Welcome to the terminal', 'Shift log', 'Parts to order', '+ New page'])
	await screen.locator('.ProseMirror h1').waitFor()
	await page.keyboard.press('Home')
	await page.keyboard.type('Hello. ')
	await expect(screen.getByRole('status')).toHaveText('Saved')
	// Another page and back: the words come from the store.
	await screen.locator('nav button', { hasText: 'Parts' }).click()
	await expect(screen.locator('.ProseMirror table')).toBeVisible()
	await screen.locator('nav button', { hasText: 'Welcome' }).click()
	await expect(screen.locator('.ProseMirror h1')).toHaveText('Hello. Welcome')
	expect(errors).toEqual([])
})

test('a subpage opens with a double-click, and any page by name', async ({ page }) => {
	await page.goto('http://localhost:5436/')
	const screen = await screenOf(page)
	const box = screen.locator('.ProseMirror').getByText('Shift log')
	await box.waitFor()
	await box.dispatchEvent('dblclick', await box.evaluate((el) => ((r) => ({ clientX: r.x + 5, clientY: r.y + 5, bubbles: true }))(el.getBoundingClientRect())))
	await expect(screen.locator('header .name')).toHaveText('Shift log')
	await page.keyboard.press('F1')
	await page.keyboard.type('by name')
	await page.keyboard.press('Enter')
	await page.keyboard.type('parts')
	await page.keyboard.press('Enter')
	await expect(screen.getByRole('option')).toHaveText(['Parts to order'])
	await page.keyboard.press('Enter')
	await expect(screen.locator('header .name')).toHaveText('Parts to order')
})

test('the source view is Notion’s own Markdown, and saves what is changed in it', async ({ page }) => {
	await page.goto('http://localhost:5436/')
	const screen = await screenOf(page)
	await screen.locator('.ProseMirror h1').waitFor()
	await page.keyboard.press('F4')
	await expect(screen.locator('.cm-content')).toContainText('<callout icon="💡" color="yellow_bg">')
	await page.keyboard.press('Control+Home')
	await page.keyboard.type('Start\n\n')
	await expect(screen.getByRole('status')).toHaveText('Saved')
	await page.keyboard.press('F4')
	await expect(screen.locator('.ProseMirror p').first()).toHaveText('Start')
	await expect(screen.locator('.ProseMirror')).toContainText('Shift log')
})

test('in Notion’s dev shell: the database’s rows, a token, and a save over the API', async ({ page }) => {
	const errors = watch(page)
	const texts = new Map<string, string>()
	const sent: { method: string; path: string; body: unknown; token: string }[] = []
	await page.route('https://api.notion.com/**', async (route) => {
		const request = route.request()
		const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
		if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
		const path = new URL(request.url()).pathname.replace('/v1', '')
		const token = request.headers().authorization
		sent.push({ method: request.method(), path, body: request.postDataJSON(), token })
		if (token !== 'Bearer good') return route.fulfill({ status: 401, headers, json: { code: 'unauthorized', message: 'API token is invalid.' } })
		const id = path.split('/')[2]
		let markdown = texts.get(id) ?? `Text of ${id}\n\nIts second line`
		if (request.method() === 'PATCH') {
			const { content_updates } = request.postDataJSON().update_content
			for (const { old_str, new_str } of content_updates) markdown = markdown.replace(old_str, new_str)
			texts.set(id, markdown)
		}
		return route.fulfill({ headers, json: { markdown, truncated: false } })
	})
	await page.goto('http://localhost:9880/')
	const screen = await screenOf(page)
	await expect(screen.locator('nav button')).toHaveCount(4)
	const field = screen.getByRole('textbox', { name: /token/ })
	await field.fill('bad')
	await field.press('Enter')
	await expect(screen.getByRole('dialog', { name: /didn’t take/ })).toBeVisible()
	await field.fill('good')
	await field.press('Enter')
	const text = screen.locator('.ProseMirror')
	await expect(text).toContainText('Its second line')
	await text.getByText('Its second line').click({ force: true })
	await page.keyboard.press('End')
	await page.keyboard.type(', changed')
	await expect(screen.getByRole('status')).toHaveText('Saved')
	const saves = sent.filter((s) => s.method === 'PATCH')
	expect(saves.at(-1).body).toMatchObject({ markdown_version: 'v2', type: 'update_content' })
	expect([...texts.values()]).toEqual([expect.stringMatching(/^Text of .+\n\nIts second line, changed$/)])
	// A page made here is a row in the database.
	await page.keyboard.press('F3')
	await page.keyboard.type('Made here')
	await page.keyboard.press('Enter')
	await expect(screen.locator('nav')).toContainText('Made here')
	await page.screenshot({ path: test.info().outputPath('shell.png') })
	expect(errors).toEqual([])
})

test('a page of every block, edited here and there, changes only where it was edited', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-write'])
	const errors = watch(page)
	const PAGE = readFileSync(new URL('../block/every-block.md', import.meta.url), 'utf8').trimEnd()
	const texts = new Map<string, string>()
	let saves = 0
	await page.route('https://files.example/**', (route) => route.abort())
	await page.route('https://i.ytimg.com/**', (route) => route.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#fff"/></svg>' }))
	await page.route('https://api.notion.com/**', async (route) => {
		const request = route.request()
		const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
		if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
		// The YouTube video is the page's second.
		if (request.url().includes('/children')) return route.fulfill({ headers, json: { results: ['first', 'second'].map((id) => ({ id, type: 'video' })), has_more: false, next_cursor: null } })
		const id = new URL(request.url()).pathname.split('/')[3]
		let markdown = texts.get(id) ?? PAGE
		if (request.method() === 'PATCH') {
			saves++
			const change = request.postDataJSON()
			markdown = change.type === 'replace_content' ? change.replace_content.new_str : markdown
			for (const { old_str, new_str } of change.update_content?.content_updates ?? []) markdown = markdown.replace(old_str, () => new_str)
			texts.set(id, markdown)
		}
		return route.fulfill({ headers, json: { markdown, truncated: false } })
	})
	await page.goto('http://localhost:9880/')
	const screen = await screenOf(page)
	const field = screen.getByRole('textbox', { name: /token/ })
	await field.fill('good')
	await field.press('Enter')
	const text = screen.locator('.ProseMirror')
	await expect(text).toContainText('A paragraph after the subpage')
	const video = screen.locator('.pm-unsupported', { hasText: 'YouTube video' })
	await video.scrollIntoViewIfNeeded()
	await expect.poll(() => video.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(480)
	await expect(screen.getByRole('button', { name: 'Open in Notion', exact: true })).toHaveCount(15)
	await expect(screen.getByRole('button', { name: 'Copy link', exact: true })).toHaveCount(15)
	await video.getByRole('button', { name: 'Copy link', exact: true }).click()
	await expect(screen.getByRole('status')).toHaveText('Link to the block copied')
	// Opened and looked at, nothing is sent.
	await page.waitForTimeout(2000)
	expect(saves).toBe(0)
	const was = readNotion(PAGE).doc.content!
	const EDITS = ['Picture under a bullet', 'Bullet after the picture', 'Paragraph two in', 'Next number, still 4', 'Short quote', 'Toggle heading 4', 'A paragraph after the subpage']
	for (const words of EDITS) {
		await text.getByText(words, { exact: true }).evaluate((el) => {
			const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
			let last = walk.nextNode()!
			for (let n = walk.nextNode(); n; n = walk.nextNode()) last = n
			;(el.closest('.ProseMirror') as HTMLElement).focus()
			getSelection()!.collapse(last, last.textContent!.length)
		})
		const before = saves
		await page.keyboard.type(' too')
		await expect.poll(() => saves, words).toBeGreaterThan(before)
		await expect(screen.getByRole('status')).toHaveText('Saved')
	}
	expect(texts.size).toBe(1)
	const now = readNotion([...texts.values()][0]).doc.content!
	expect(now).toHaveLength(was.length)
	const want = was.map((b) => EDITS.reduce((key, words) => key.replace(`"text":"${words}"`, `"text":"${words} too"`), keyOf(b)))
	expect(now.map(keyOf)).toEqual(want)
	expect(errors).toEqual([])
})
