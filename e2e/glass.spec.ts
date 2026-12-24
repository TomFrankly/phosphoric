import { expect, type Frame, type Page, test } from '@playwright/test'
import { bulge, pictureSize } from '../src/tube/geometry'

const CURVE = 1
async function open(page: Page, at = '/', frames = 2) {
	const errors: string[] = []
	page.on('pageerror', (e) => errors.push(e.message))
	await page.addInitScript((curve) => (localStorage['phosphoric:monitor'] ??= JSON.stringify({ curve })), CURVE)
	await page.goto(at)
	await expect.poll(() => page.frames().length).toBe(frames)
	const screen = page.frames().at(-1)!
	await screen.locator('.ProseMirror').waitFor()
	return { screen, errors }
}

/** Where a word shows on the glass: the point the bulge takes to the middle of its box in the frame. */
async function seen(page: Page, screen: Frame, word: string) {
	const { x, y } = await screen.evaluate((find) => {
		const walk = document.createTreeWalker(document.querySelector('.ProseMirror')!, NodeFilter.SHOW_TEXT)
		for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
			const i = n.data.indexOf(find)
			if (i < 0) continue
			const range = document.createRange()
			range.setStart(n, i)
			range.setEnd(n, i + find.length)
			const r = range.getBoundingClientRect()
			return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
		}
		throw new Error(`No ${find}`)
	}, word)
	const { width, height } = page.viewportSize()!
	const glass = { x: 46, y: 46, w: width - 92, h: height - 46 - 64 - 46 * 0.62 }
	const picture = pictureSize(glass, CURVE)
	const want = { x: (x / picture.w) * 2 - 1, y: (y / picture.h) * 2 - 1 }
	const p = { ...want }
	for (let i = 0; i < 50; i++) {
		const got = bulge(p, CURVE)
		p.x += want.x - got.x
		p.y += want.y - got.y
	}
	return { x: glass.x + ((p.x + 1) / 2) * glass.w, y: glass.y + ((p.y + 1) / 2) * glass.h }
}

test('a double-click selects the word that shows under the pointer, out where the glass bends', async ({ page }) => {
	const { screen, errors } = await open(page)
	for (const word of ['anywhere', 'Phosphoric', 'heading']) {
		const at = await seen(page, screen, word)
		await page.mouse.move(at.x, at.y)
		await page.mouse.dblclick(at.x, at.y)
		await expect.poll(() => screen.evaluate(() => String(getSelection()).trim())).toBe(word)
	}
	expect(errors).toEqual([])
})

test('what is typed is still there after a reload', async ({ page }) => {
	const { screen } = await open(page)
	await screen.locator('.ProseMirror').press('Control+End')
	await page.keyboard.type(' Kept by the phosphor.')
	await expect(screen.getByRole('status')).toHaveText('Saved')
	await page.reload()
	await expect.poll(() => page.frames().length).toBe(2)
	await expect(page.frames().at(-1)!.locator('.ProseMirror')).toContainText('Kept by the phosphor.')
})

test('the source view edits the same page', async ({ page }) => {
	const { screen } = await open(page)
	await page.keyboard.press('F4')
	await screen.locator('.cm-content').click()
	await page.keyboard.press('Control+Home')
	await page.keyboard.type('Before it all.\n\n')
	await expect(screen.getByRole('status')).toHaveText('Saved')
	await page.keyboard.press('F4')
	await expect(screen.locator('.ProseMirror')).toContainText('Before it all.')
	await expect(screen.locator('.ProseMirror h1')).toHaveText('Phosphoric')
})

test('a page is made, renamed and deleted from the keyboard', async ({ page }) => {
	const { screen } = await open(page)
	const command = async (words: string) => {
		await page.keyboard.press('F1')
		await page.keyboard.type(words)
		await page.keyboard.press('Enter')
	}
	await page.keyboard.press('F3')
	await page.keyboard.type('log')
	await page.keyboard.press('Enter')
	await expect(screen.locator('.name')).toHaveText('log.md')
	await command('rename')
	await page.keyboard.type('diary')
	await page.keyboard.press('Enter')
	await expect(screen.locator('.name')).toHaveText('diary.md')
	await command('go to welcome')
	await expect(screen.locator('.name')).toHaveText('welcome.md')
	await command('go to diary')
	await expect(screen.locator('.name')).toHaveText('diary.md')
	await command('delete')
	await page.keyboard.press('ArrowDown')
	await page.keyboard.press('Enter')
	await expect(screen.getByText('diary.md')).toHaveCount(0)
	await expect(screen.locator('.ProseMirror')).toBeVisible()
})

const EVERY_BLOCK = `# One

Text with \`code\`, a [link](https://example.com) and a note.[^1]

## Two

### Three

- a
- b
  - c

1. one
2. two

- [ ] to do

> A quote

> [!NOTE]
> A callout

---

| A | B |
| --- | --- |
| 1 | 2 |

\`\`\`js
let a = 1
let b = 2
\`\`\`

<details open>
<summary>More</summary>

Inside

</details>

The end.

[^1]: The note.
`

test('every block starts on a row, at every size of text', async ({ page }) => {
	await page.addInitScript((text) => {
		localStorage['phosphoric:pages'] = JSON.stringify([{ id: 'all', name: 'all.md', edited: 1 }])
		localStorage['phosphoric:page:all'] = text
	}, EVERY_BLOCK)
	const { screen } = await open(page)
	for (const size of [18, 24, 32]) {
		await screen.evaluate((s) => {
			document.documentElement.style.setProperty('--text', `${s}px`)
			document.documentElement.style.setProperty('--row-px', `${Math.round(s * 1.2)}px`)
		}, size)
		const off = await screen.evaluate((s) => {
			const row = Math.round(s * 1.2)
			const main = document.querySelector('main')!
			const top = main.getBoundingClientRect().top - main.scrollTop
			const from = (n: number) => Math.abs(n / row - Math.round(n / row)) * row
			return [...document.querySelectorAll('.ProseMirror > *')].filter((el) => from(el.getBoundingClientRect().top - top) > 0.6).map((el) => `${el.tagName}.${el.className}`).concat(from(main.clientHeight) > 0.6 ? ['main'] : [])
		}, size)
		expect(off, `${size}px`).toEqual([])
	}
})

test('the wheel scrolls by whole rows', async ({ page }) => {
	const { screen } = await open(page)
	await page.mouse.move(600, 300)
	await page.mouse.wheel(0, 100)
	const top = () => screen.evaluate(() => document.querySelector('main')!.scrollTop)
	await expect.poll(top).toBe(29 * 3)
	await page.mouse.wheel(0, 40)
	await expect.poll(top).toBe(29 * 4)
})

test('keys sound only when they’re switched on, and once when held', async ({ page }) => {
	await page.addInitScript(() => {
		const real = AudioBufferSourceNode.prototype.start
		AudioBufferSourceNode.prototype.start = function (...a) {
			;(window as unknown as { strokes: number }).strokes = ((window as unknown as { strokes?: number }).strokes ?? 0) + 1
			return real.apply(this, a)
		}
	})
	const { screen, errors } = await open(page)
	const strokes = () => screen.evaluate(() => (window as unknown as { strokes?: number }).strokes ?? 0)
	await page.keyboard.type('ab')
	expect(await strokes()).toBe(0)
	// F9 is heard coming up, once it has switched the sound on.
	await page.keyboard.press('F9')
	expect(await strokes()).toBe(1)
	await page.keyboard.down('a')
	await page.keyboard.down('a')
	await page.keyboard.up('a')
	expect(await strokes()).toBe(3)
	await page.keyboard.press('F9')
	const heard = await strokes()
	await page.keyboard.type('ab')
	expect(await strokes()).toBe(heard)
	expect(errors).toEqual([])
})

test('it runs under a Notion block’s policy', async ({ page }) => {
	const { screen, errors } = await open(page, 'http://localhost:5435/host', 3)
	await expect(page.frames()[1].locator('body.flat')).toHaveCount(0)
	await screen.locator('.ProseMirror').press('Control+End')
	await page.keyboard.type(' Typed in the sandbox.')
	await expect(screen.locator('.ProseMirror')).toContainText('Typed in the sandbox.')
	expect(errors).toEqual([])
})

test('without WebGL the editor shows as it is', async ({ page }) => {
	await page.addInitScript(() => {
		const real = HTMLCanvasElement.prototype.getContext
		HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
			return kind === 'webgl2' ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest)
		} as typeof real
	})
	const { screen } = await open(page)
	await expect(page.locator('#screen')).toHaveCSS('opacity', '1')
	await expect(screen.locator('.ProseMirror')).toContainText('curved glass')
})
