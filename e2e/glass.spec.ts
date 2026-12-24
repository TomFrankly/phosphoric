import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { FACES } from '../src/screen/faces'
import { expect, type Frame, type Page, test } from '@playwright/test'
import { TAKES } from '../src/tube/clicks'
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
	const glass = { x: 46, y: 46, w: width - 92, h: height - 46 - 84 - 46 * 0.62 }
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

test('every block starts on a row, at every size of text and in every typeface', async ({ page }) => {
	await page.addInitScript((text) => {
		localStorage['phosphoric:pages'] = JSON.stringify([{ id: 'all', name: 'all.md', edited: 1 }])
		localStorage['phosphoric:page:all'] = text
	}, EVERY_BLOCK)
	const { screen } = await open(page)
	for (const [size, { family, scale }] of [18, 24, 32].flatMap((size) => FACES.map((face) => [size, face] as const))) {
		await screen.evaluate(
			async ({ size, family, scale }) => {
				const { style } = document.documentElement
				style.setProperty('--face', `"${family}", "IBM 3270", VT323, monospace`)
				style.setProperty('--text', `${size * scale}px`)
				style.setProperty('--row-px', `${Math.round(size * 1.2)}px`)
				await document.fonts.load(`20px "${family}"`)
			},
			{ size, family, scale },
		)
		const off = await screen.evaluate((s) => {
			const row = Math.round(s * 1.2)
			const main = document.querySelector('main')!
			const top = main.getBoundingClientRect().top - main.scrollTop
			const from = (n: number) => Math.abs(n / row - Math.round(n / row)) * row
			return [...document.querySelectorAll('.ProseMirror > *')].filter((el) => from(el.getBoundingClientRect().top - top) > 0.6).map((el) => `${el.tagName}.${el.className}`).concat(from(main.clientHeight) > 0.6 ? ['main'] : [])
		}, size)
		expect(off, `${family}, ${size}px`).toEqual([])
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
	await page.keyboard.press('F9')
	// The recording takes a moment to load.
	await expect.poll(async () => (await page.keyboard.press('a'), strokes())).toBeGreaterThan(1)
	const before = await strokes()
	await page.keyboard.down('a')
	await page.keyboard.down('a')
	await page.keyboard.up('a')
	expect(await strokes()).toBe(before + 2)
	await page.keyboard.press('F9')
	const heard = await strokes()
	await page.keyboard.type('ab')
	expect(await strokes()).toBe(heard)
	expect(errors).toEqual([])
})

test('the switch and the phosphor buttons are heard, until they’re turned down', async ({ page }) => {
	await page.addInitScript(() => {
		const real = AudioBufferSourceNode.prototype.start
		AudioBufferSourceNode.prototype.start = function (...a) {
			;((window as unknown as { from?: number[] }).from ??= []).push(a[1] ?? 0)
			return real.apply(this, a)
		}
	})
	const { errors } = await open(page)
	const heard = () => page.evaluate(() => (window as unknown as { from?: number[] }).from ?? [])
	const button = page.getByRole('button', { name: 'Green phosphor' })
	await button.click()
	await expect.poll(async () => (await heard()).length).toBe(1)
	expect(TAKES.button.map(([from]) => from)).toContain((await heard())[0])
	await page.getByRole('button', { name: 'Power' }).click()
	await expect.poll(heard).toEqual([expect.any(Number), TAKES.off[0][0], TAKES.cool[0][0]])
	await page.getByRole('button', { name: 'Power' }).click()
	await expect.poll(async () => (await heard()).slice(3)).toEqual([TAKES.on[0][0], TAKES.warm[0][0]])
	await page.evaluate(() => window.phosphoric!.set({ clicks: 0 }))
	await button.click()
	await page.waitForTimeout(300)
	expect(await heard()).toHaveLength(5)
	expect(errors).toEqual([])
})

test('settings change by keyboard, show at once and are kept', async ({ page }) => {
	const { screen, errors } = await open(page)
	await page.keyboard.press('F10')
	const row = (name: string) => screen.getByRole('spinbutton', { name, exact: true })
	await expect(row('Preset')).toBeFocused()
	// This page starts with a curve of its own, so the first step is back to the factory's look.
	await expect(row('Preset')).toHaveAttribute('aria-valuetext', 'Your own')
	await page.keyboard.press('ArrowRight')
	await page.keyboard.press('ArrowRight')
	await expect(row('Preset')).toHaveAttribute('aria-valuetext', 'Green snow')
	await expect(row('Phosphor')).toHaveAttribute('aria-valuetext', 'Green')
	// Green snow reflects nothing, so there's no strength to set.
	await expect(row('Reflection strength')).toHaveCount(0)
	for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
	await expect(row('Typeface')).toBeFocused()
	await page.keyboard.press('ArrowRight')
	await expect(row('Typeface')).toHaveAttribute('aria-valuetext', 'DEC VT220')
	await page.keyboard.press('ArrowDown')
	await page.keyboard.press('ArrowDown')
	await page.keyboard.press('ArrowRight')
	await expect(row('Scrolling')).toHaveAttribute('aria-valuetext', 'Smooth')
	await page.keyboard.press('Escape')
	await expect(screen.locator('.ProseMirror')).toBeFocused()
	await page.reload()
	const again = (await open(page)).screen
	await page.keyboard.press('F10')
	await expect(again.getByRole('spinbutton', { name: 'Preset' })).toHaveAttribute('aria-valuetext', 'Green snow')
	await expect(again.getByRole('spinbutton', { name: 'Typeface' })).toHaveAttribute('aria-valuetext', 'DEC VT220')
	expect(errors).toEqual([])
})

test('ambiance hums only while it’s on, and shows its volumes only then', async ({ page }) => {
	await page.addInitScript(() => {
		const real = AudioBufferSourceNode.prototype.start
		AudioBufferSourceNode.prototype.start = function (...a) {
			if (this.loop) (window as unknown as { hums: number }).hums = ((window as unknown as { hums?: number }).hums ?? 0) + 1
			return real.apply(this, a)
		}
	})
	const { screen, errors } = await open(page)
	const hums = () => screen.evaluate(() => (window as unknown as { hums?: number }).hums ?? 0)
	await page.keyboard.press('F10')
	const row = (name: string) => screen.getByRole('spinbutton', { name, exact: true })
	await expect(row('Ambiance')).toHaveAttribute('aria-valuetext', 'Off')
	await expect(row('Light hum')).toHaveCount(0)
	expect(await hums()).toBe(0)
	await row('Ambiance').focus()
	await page.keyboard.press('ArrowRight')
	await expect(row('Light hum')).toBeVisible()
	await expect(row('Monitor hum')).toBeVisible()
	await expect.poll(hums).toBe(3)
	await page.keyboard.press('ArrowRight')
	await expect(row('Light hum')).toHaveCount(0)
	expect(errors).toEqual([])
})

test('the phosphor buttons are in the middle, and the scroll bar is clear of the top bar', async ({ page }) => {
	const { screen } = await open(page)
	for (const width of [1440, 1280, 1000, 820, 390]) {
		await page.setViewportSize({ width, height: 800 })
		const box = (await page.locator('.bank').boundingBox())!
		expect(Math.abs(box.x + box.width / 2 - width / 2), `${width}px`).toBeLessThan(1)
		const parts = await page.evaluate(() => ['.name', '.bank', '.right'].map((s) => document.querySelector(s)!.getBoundingClientRect()).map(({ left, right }) => ({ left, right })))
		expect(parts[0].right, `${width}px badge`).toBeLessThan(parts[1].left)
		const first = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.right > *')].map((el) => el.getBoundingClientRect()).filter((r) => r.width).map((r) => r.left)))
		expect(first, `${width}px knobs`).toBeGreaterThan(parts[1].right)
	}
	const gap = await screen.evaluate(() => document.querySelector('main')!.getBoundingClientRect().top - document.querySelector('header')!.getBoundingClientRect().bottom)
	expect(gap).toBeGreaterThan(6)
})

/** The brightest any color gets in a part of the window. */
async function brightest(page: Page, clip: { x: number; y: number; width: number; height: number }) {
	const shot = await page.screenshot({ clip })
	return page.evaluate(async (data) => {
		const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
		const ctx = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d')!
		ctx.drawImage(img, 0, 0)
		return ctx.getImageData(0, 0, img.width, img.height).data.reduce((most, v, i) => (i % 4 === 3 ? most : Math.max(most, v)), 0)
	}, shot.toString('base64'))
}

test('a picture from another site is drawn if the site lets it be copied, and framed if not', async ({ page }) => {
	// Like the storage Notion keeps pictures in: it gives leave only to a request that asks, and either answer is cached.
	const site = createServer((request, response) => {
		if (request.url === '/lent.svg' && request.headers.origin) response.setHeader('access-control-allow-origin', '*')
		response.setHeader('content-type', 'image/svg+xml').setHeader('cache-control', 'max-age=3600')
		response.end('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="#fff"/></svg>')
	}).listen(0)
	try {
		const { port } = site.address() as AddressInfo
		await page.addInitScript(() => (localStorage['phosphoric:monitor'] = JSON.stringify({ curve: 0, scene: 'none', room: 0, mirror: 0, glow: 0 })))
		for (const [name, drawn] of [['lent', true], ['kept', false]] as const) {
			await page.addInitScript(([src]) => {
				localStorage['phosphoric:pages'] = JSON.stringify([{ id: 'one', name: 'one.md', edited: 1 }])
				localStorage['phosphoric:page:one'] = `![A picture](${src})\n`
			}, [`http://localhost:${port}/${name}.svg`])
			const { screen, errors } = await open(page)
			// Pictures load lazily, a frame or two after the page shows, and frames are slow without a graphics card.
			const SLOW = { message: name, timeout: 20_000 }
			const img = screen.locator('.ProseMirror img')
			await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth), SLOW).toBe(600)
			// Its middle, clear of the frame's line and the name in its corner.
			const at = await screen.evaluate(() => {
				const r = document.querySelector('.ProseMirror img')!.getBoundingClientRect()
				const f = window.frameElement as HTMLElement
				return { x: f.offsetLeft + r.x + r.width / 2, y: f.offsetTop + r.y + r.height / 2 }
			})
			const middle = () => brightest(page, { x: at.x - 20, y: at.y - 20, width: 40, height: 40 })
			if (drawn) await expect.poll(middle, SLOW).toBeGreaterThan(150)
			else {
				await page.waitForTimeout(1500)
				expect(await middle(), name).toBeLessThan(90)
			}
			expect(errors).toEqual([])
		}
	} finally {
		site.closeAllConnections()
		site.close()
	}
})

test('switched off, nothing on the glass is lit', async ({ page }) => {
	await page.addInitScript(() => (localStorage['phosphoric:monitor'] = JSON.stringify({ scene: 'none', room: 0, mirror: 0 })))
	await open(page)
	await page.locator('.power').click()
	await page.waitForTimeout(1200)
	expect(await brightest(page, { x: 540, y: 270, width: 200, height: 160 })).toBeLessThan(12)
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
