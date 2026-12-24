import { expect, type Frame, type Page, test } from '@playwright/test'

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
