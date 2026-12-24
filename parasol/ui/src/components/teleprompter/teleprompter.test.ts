/** The Teleprompter: a read-only copy, its keys, its settings in range, and the rAF scroll. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import { Teleprompter, TELEPROMPTER_DEFAULTS, type TeleprompterSettings } from './index'
import { ScrollEngine, TELEPROMPTER_COLORS, anchorAt, chunkAt, nextLine, offsetOf as offsetFor, chunks, readOnlyCopy, sentences, smartRoom, spacingLabel, dimLabel, teleprompterSettings } from './teleprompter'
import Fixture from './TeleprompterFixture.test.svelte'
import { shellTipOf } from '../../desktop/shellTooltip.svelte'

const PAGE = `
	<h1 contenteditable="true">Intro</h1>
	<p>First line <a href="https://x.test">link</a></p>
	<div data-drag-handle>⋮⋮</div>
	<button>Add</button>
	<ul><li>One</li></ul>
	<blockquote>Quote</blockquote>
	<img src="a.png" alt="A" onerror="alert(1)">
`

/** A manual requestAnimationFrame: `frame(t)` runs what is queued at time `t`. */
let queue: Map<number, FrameRequestCallback>
let nextId: number
function frame(t: number) {
	const run = [...queue.values()]
	queue.clear()
	for (const cb of run) cb(t)
}

// jsdom has no layout: the text column is 1000px tall, the window 600px, so the end is 400px.
const COLUMN = 1000
const WINDOW = 600

beforeEach(() => {
	queue = new Map()
	nextId = 1
	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
		const id = nextId++
		queue.set(id, cb)
		return id
	})
	vi.stubGlobal('cancelAnimationFrame', (id: number) => queue.delete(id))
	Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
		configurable: true,
		get(this: HTMLElement) {
			return this.hasAttribute('data-teleprompter-text') ? COLUMN : 0
		},
	})
	Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
		configurable: true,
		get(this: HTMLElement) {
			return this.getAttribute('role') === 'dialog' ? WINDOW : 0
		},
	})
})

afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
	delete (HTMLElement.prototype as { offsetHeight?: number }).offsetHeight
	delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight
	document.body.innerHTML = ''
})

const dialog = () => screen.getByRole('dialog', { name: 'Teleprompter' })
const column = () => dialog().querySelector<HTMLElement>('[data-teleprompter-text]')!
const offsetOf = () => 0 - Number(/translate3d\(0(?:px)?, (-?[\d.]+)px/.exec(column().style.transform)?.[1] ?? 0)
const key = (k: string) => fireEvent.keyDown(dialog(), { key: k })

async function open(props: Record<string, unknown> = {}) {
	const result = render(Teleprompter, { open: true, content: PAGE, ...props })
	await tick()
	await tick()
	return result
}

describe('readOnlyCopy', () => {
	it('keeps the text and drops editing chrome', () => {
		const host = document.createElement('div')
		host.className = 'pm-doc'
		host.setAttribute('contenteditable', 'true')
		host.innerHTML = PAGE
		const box = document.createElement('div')
		box.append(readOnlyCopy(host))
		expect(box.querySelector('[contenteditable]')).toBeNull()
		expect(box.querySelector('button, [data-drag-handle]')).toBeNull()
		expect(box.querySelector('img')?.getAttribute('onerror')).toBeNull()
		expect(box.querySelectorAll('h1, p, ul, blockquote, img')).toHaveLength(5)
		// The page itself is untouched.
		expect(host.querySelector('button')).not.toBeNull()
	})
})

describe('ScrollEngine', () => {
	it('advances by speed × dt, keeps fractions, and stops at the end', () => {
		const e = new ScrollEngine()
		e.measure(1000, 600)
		for (let i = 0; i < 10; i++) e.advance(5, 16) // 0.08px a frame
		expect(e.offset).toBeCloseTo(0.8)
		expect(e.advance(100, 50)).toBe(true)
		expect(e.offset).toBeCloseTo(5.8)
		e.offset = 399
		expect(e.advance(100, 50)).toBe(false)
		expect(e.offset).toBe(400)
	})
})

describe('Teleprompter', () => {
	it('renders the cloned content without contenteditable', async () => {
		const page = document.createElement('div')
		page.className = 'pm-doc'
		page.setAttribute('contenteditable', 'true')
		page.innerHTML = PAGE
		document.body.append(page)
		await open({ content: page })
		expect(dialog()).toHaveAttribute('aria-modal', 'true')
		expect(column().textContent).toContain('First line')
		expect(column().querySelector('[contenteditable]')).toBeNull()
		expect(column().querySelector('button')).toBeNull()
		expect(column().querySelector('img')).not.toBeNull()
		expect(page.getAttribute('contenteditable')).toBe('true')
	})

	it('labels its buttons and gives them tooltips', async () => {
		await open()
		for (const name of ['Play', 'Slower', 'Faster', 'Smaller text', 'Larger text', 'Mirror', 'Close']) {
			const button = screen.getByRole('button', { name })
			expect(shellTipOf(button)?.text).toBe(name)
			expect(button).not.toHaveAttribute('title')
		}
	})

	it('Space toggles play', async () => {
		await open()
		expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
		await key(' ')
		expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
		await key(' ')
		expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
	})

	it('Esc calls onclose and sets open false', async () => {
		const onclose = vi.fn()
		await open({ onclose })
		await key('Escape')
		expect(onclose).toHaveBeenCalledOnce()
		expect(screen.queryByRole('dialog')).toBeNull()
	})

	it('speed and size keys change settings within ranges', async () => {
		let settings: TeleprompterSettings = { ...TELEPROMPTER_DEFAULTS, speed: 195, fontSize: 28 }
		render(Fixture, { initial: settings, onsettings: (s: TeleprompterSettings) => (settings = s) })
		await tick()
		await key(' ') // playing: ↑/↓ change speed
		await key('ArrowUp')
		expect(settings.speed).toBe(200)
		await key('ArrowUp')
		expect(settings.speed).toBe(200)
		for (let i = 0; i < 60; i++) await key('ArrowDown')
		expect(settings.speed).toBe(5)
		expect(dialog().querySelector('[data-teleprompter-speed]')?.textContent).toContain('5')
		await key('-')
		expect(settings.fontSize).toBe(24)
		await key('-')
		expect(settings.fontSize).toBe(24)
		await key('+')
		expect(settings.fontSize).toBe(28)
		for (let i = 0; i < 40; i++) await key('=')
		expect(settings.fontSize).toBe(120)
	})

	it('draws no reading line', async () => {
		await open()
		expect(dialog().querySelector('.guide, [data-teleprompter-guide]')).toBeNull()
	})

	it('ArrowDown scrolls a line while paused (a line’s height where there is no layout to read lines from)', async () => {
		await open()
		await key('ArrowDown')
		expect(offsetOf()).toBe(TELEPROMPTER_DEFAULTS.fontSize * 1.5)
		await key('Home')
		expect(offsetOf()).toBe(0)
	})

	it('M mirrors', async () => {
		await open()
		expect(dialog()).not.toHaveClass('mirror')
		await key('m')
		expect(dialog()).toHaveClass('mirror')
		await fireEvent.click(screen.getByRole('button', { name: 'Mirror' }))
		expect(dialog()).not.toHaveClass('mirror')
	})

	it('advances by speed × dt when playing and stops at the end', async () => {
		await open({ settings: { ...TELEPROMPTER_DEFAULTS, speed: 100 } })
		await key(' ')
		await tick()
		frame(1000) // first frame sets the clock
		frame(1050)
		await tick()
		expect(offsetOf()).toBeCloseTo(5) // 100px/s × 50ms
		for (let t = 1100; t <= 6000; t += 50) frame(t)
		await tick()
		expect(offsetOf()).toBe(COLUMN - WINDOW)
		expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
		expect(queue.size).toBe(0)
	})

	it('the wheel scrolls by hand and pauses', async () => {
		await open()
		await key(' ')
		await fireEvent.wheel(dialog(), { deltaY: 30 })
		expect(offsetOf()).toBe(30)
		expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument()
	})

	it('returns focus on close', async () => {
		const opener = document.createElement('button')
		opener.textContent = 'Open'
		document.body.append(opener)
		opener.focus()
		await open()
		expect(document.activeElement).toBe(dialog())
		await key('Escape')
		await Promise.resolve()
		await tick()
		expect(document.activeElement).toBe(opener)
	})

	it('keeps Tab inside', async () => {
		await open()
		const buttons = [...dialog().querySelectorAll<HTMLButtonElement>('button:not([disabled])')]
		buttons.at(-1)!.focus()
		await fireEvent.keyDown(buttons.at(-1)!, { key: 'Tab' })
		expect(document.activeElement).toBe(buttons[0])
	})
})

const SCRIPT = `
	<h2>Opening</h2>
	<p>One. Two is here! Three?</p>
	<blockquote><p>Quote one.</p><p>Quote two.</p></blockquote>
	<p></p>
	<div class="flat-list-item" data-depth="0"><p>A list row.</p></div>
	<img src="a.png" alt="A">
`
const text = (fs: DocumentFragment[]) =>
	fs.map((f) => {
		const box = document.createElement('div')
		box.append(f)
		return box.textContent!.replace(/\s+/g, ' ').trim() || box.innerHTML
	})

describe('chunks', () => {
	const copy = () => readOnlyCopy(SCRIPT)

	it('Row: each of the page’s rows, a quote whole, empty rows gone', () => {
		expect(text(chunks(copy(), 'row'))).toEqual(['Opening', 'One. Two is here! Three?', 'Quote one.Quote two.', 'A list row.', '<img src="a.png" alt="A">'])
	})

	it('Block: a quote’s paragraphs one by one, each still inside a quote', () => {
		expect(text(chunks(copy(), 'block'))).toEqual(['Opening', 'One. Two is here! Three?', 'Quote one.', 'Quote two.', 'A list row.', '<img src="a.png" alt="A">'])
		const box = document.createElement('div')
		box.append(chunks(copy(), 'block')[2])
		expect(box.querySelector('blockquote > p')?.textContent).toBe('Quote one.')
	})

	it('Sentence: one sentence a chunk; a heading stays a heading', () => {
		expect(text(chunks(copy(), 'sentence'))).toEqual(['Opening', 'One.', 'Two is here!', 'Three?', 'Quote one.', 'Quote two.', 'A list row.', '<img src="a.png" alt="A">'])
		const box = document.createElement('div')
		box.append(chunks(copy(), 'sentence')[0])
		expect(box.querySelector('h2')).not.toBeNull()
	})

	it('Smart: sentences of a row together while they fit, never across rows', () => {
		// Everything fits: one chunk a row (the quote's two paragraphs share one).
		expect(text(chunks(copy(), 'smart', { fits: () => true }))).toEqual(['Opening', 'One. Two is here! Three?', 'Quote one.Quote two.', 'A list row.', '<img src="a.png" alt="A">'])
		// Room for 14 characters: sentences go one by one.
		const fits = (f: DocumentFragment) => (f.textContent ?? '').length <= 14
		expect(text(chunks(copy(), 'smart', { fits })).slice(0, 4)).toEqual(['Opening', 'One.', 'Two is here!', 'Three?'])
	})

	it('Smart: a sentence too long for the screen is cut at a space', () => {
		const long = readOnlyCopy('<p>alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu</p>')
		const fits = (f: DocumentFragment) => (f.textContent ?? '').length <= 30
		const parts = text(chunks(long, 'smart', { fits }))
		expect(parts.length).toBeGreaterThan(1)
		expect(parts.every((p) => p.length <= 30)).toBe(true)
		expect(parts.join(' ')).toBe('alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu')
	})

	it('sentences, smartRoom and chunkAt', () => {
		expect(sentences('  Hi there.  Bye! ')).toEqual(['Hi there.', 'Bye!'])
		expect(smartRoom(900, 100 / 3, 72)).toBe(Math.floor(600 - 216))
		expect(smartRoom(200, 80, 72)).toBe(72)
		expect(chunkAt([50, 150, 250], 0)).toBe(0)
		expect(chunkAt([50, 150, 250], 120)).toBe(1)
		expect(chunkAt([50, 150, 250], 999)).toBe(2)
	})
})

describe('keeping the reading line on the text', () => {
	// Three blocks, from the first one's top: 0–100, 150–350, 400–460.
	const tops = [0, 150, 400]
	const end = 460

	it('anchorAt: the block on the reading line and how far through it', () => {
		expect(anchorAt(tops, end, 0)).toEqual({ index: 0, into: 0 })
		expect(anchorAt(tops, end, 75)).toEqual({ index: 0, into: 0.5 })
		expect(anchorAt(tops, end, 400)).toEqual({ index: 2, into: 0 })
		expect(anchorAt(tops, end, 430)).toEqual({ index: 2, into: 0.5 })
		expect(anchorAt([], 0, 99)).toEqual({ index: 0, into: 0 })
	})

	it('offsetOf: the same place in a new layout, near the top and thousands of px down', () => {
		// The same layout gives the same place back.
		for (const at of [0, 75, 150, 300, 430]) expect(offsetFor(anchorAt(tops, end, at), tops, end)).toBeCloseTo(at)
		// Every block twice as tall (a bigger text size): the place moves with its text, not by px.
		const tall = tops.map((t) => t * 2)
		expect(offsetFor(anchorAt(tops, end, 150), tall, end * 2)).toBe(300)
		expect(offsetFor(anchorAt(tops, end, 250), tall, end * 2)).toBe(500)
		// A long page: 200 blocks of 90px, each 10px taller after; block 150 (13,500px down) stays on the line.
		const long = Array.from({ length: 200 }, (_, i) => i * 90)
		const longer = Array.from({ length: 200 }, (_, i) => i * 100)
		expect(offsetFor(anchorAt(long, 200 * 90, 150 * 90), longer, 200 * 100)).toBe(150 * 100)
		expect(offsetFor(anchorAt(long, 200 * 90, 3 * 90), longer, 200 * 100)).toBe(3 * 100)
		// Fewer blocks than before: the last one.
		expect(offsetFor({ index: 9, into: 0 }, tops, end)).toBe(400)
	})

	it('nextLine: the next or previous line of text, skipping the gap between blocks', () => {
		const lines = [0, 72, 144, 252, 324, 500]
		expect(nextLine(lines, 0, 1)).toBe(72)
		expect(nextLine(lines, 144, 1)).toBe(252)
		expect(nextLine(lines, 200, 1)).toBe(252)
		expect(nextLine(lines, 252, -1)).toBe(144)
		expect(nextLine(lines, 252.5, -1)).toBe(144)
		expect(nextLine(lines, 500, 1)).toBeNull()
		expect(nextLine(lines, 0, -1)).toBeNull()
	})
})

describe('teleprompterSettings', () => {
	it('fills an older saved set and keeps values in range', () => {
		const old = { speed: 40, fontSize: 48, width: 900, mirror: false, guide: true }
		expect(teleprompterSettings(old)).toEqual(TELEPROMPTER_DEFAULTS)
		const s = teleprompterSettings({ ...old, mode: 'manual', split: 'smart', color: 'nope', spacing: 500, readingLine: 5, dim: false })
		expect(s).toMatchObject({ mode: 'manual', split: 'smart', color: 'white', spacing: 120, readingLine: 20, dim: false })
	})

	it('has 42 colors and labels that follow the split', () => {
		expect(TELEPROMPTER_COLORS.flatMap((g) => g.colors)).toHaveLength(42)
		expect(spacingLabel('row')).toBe('Row spacing')
		expect(dimLabel('sentence')).toBe('Dim other sentences')
	})
})

describe('Teleprompter: Manual mode', () => {
	beforeEach(() => {
		// Each chunk 100px below the last.
		Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
			configurable: true,
			get(this: HTMLElement) {
				return this.dataset.chunk ? Number(this.dataset.chunk) * 100 : 0
			},
		})
	})
	afterEach(() => delete (HTMLElement.prototype as { offsetTop?: number }).offsetTop)

	const manual = (extra: Partial<TeleprompterSettings> = {}) => open({ content: SCRIPT, settings: { ...TELEPROMPTER_DEFAULTS, mode: 'manual', ...extra } })
	/** Runs a step's glide to its end. */
	let clock = 0
	const step = async (k: string) => {
		await key(k)
		frame((clock += 1000))
		frame((clock += 1000))
		await tick()
	}
	const current = () => column().querySelector('.tp-chunk.current')?.textContent?.replace(/\s+/g, ' ').trim()

	it('cuts the text into chunks and steps one at a time with the keys', async () => {
		await manual()
		await tick()
		expect(column().querySelectorAll(':scope > .tp-chunk')).toHaveLength(6)
		expect(current()).toBe('Opening')
		await step('ArrowDown')
		expect(offsetOf()).toBe(100)
		expect(current()).toBe('One. Two is here! Three?')
		await step('PageDown')
		await step('ArrowRight')
		expect(offsetOf()).toBe(300)
		await step('ArrowUp')
		expect(offsetOf()).toBe(200)
		expect(dialog().querySelector('[data-teleprompter-step]')?.textContent).toContain('3')
		await step('Home')
		expect(offsetOf()).toBe(0)
		// The first chunk: Previous does nothing.
		await step('ArrowLeft')
		expect(offsetOf()).toBe(0)
	})

	it('Previous and Next buttons, and the rest dim', async () => {
		await manual({ split: 'sentence' })
		await tick()
		expect(dialog()).toHaveClass('dim')
		expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
		await fireEvent.click(screen.getByRole('button', { name: 'Next' }))
		frame((clock += 1000))
		frame((clock += 1000))
		await tick()
		expect(offsetOf()).toBe(100)
		expect(current()).toBe('One.')
		expect(shellTipOf(screen.getByRole('button', { name: 'Next' }))?.text).toBe('Next')
	})

	it('Space still plays; the wheel moves the current chunk', async () => {
		await manual({ dim: false })
		await tick()
		expect(dialog()).not.toHaveClass('dim')
		await fireEvent.wheel(dialog(), { deltaY: 210 })
		expect(current()).toBe('Quote one.')
		await key(' ')
		expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument()
	})

	it('Auto mode keeps the page whole; the Manual button switches', async () => {
		let settings: TeleprompterSettings = { ...TELEPROMPTER_DEFAULTS }
		render(Fixture, { initial: settings, onsettings: (s: TeleprompterSettings) => (settings = s) })
		await tick()
		expect(column().querySelector('.tp-chunk')).toBeNull()
		await fireEvent.click(screen.getByRole('button', { name: 'Manual' }))
		expect(settings.mode).toBe('manual')
		await tick()
		expect(column().querySelector('.tp-chunk')).not.toBeNull()
	})

	it('color, spacing and the reading line', async () => {
		await open({ settings: { ...TELEPROMPTER_DEFAULTS, color: 'sky', spacing: 30, readingLine: 50 } })
		expect(dialog().style.getPropertyValue('--tp-text')).toBe('#38bdf8')
		expect(dialog().style.getPropertyValue('--tp-gap')).toBe('30px')
		expect(dialog().style.getPropertyValue('--tp-guide-at')).toBe('0.5')
		expect(dialog()).toHaveClass('tinted')
	})

	it('defaults change nothing: no color, no gap, the reading line a third down', async () => {
		await open()
		expect(dialog().style.getPropertyValue('--tp-text')).toBe('')
		expect(dialog().style.getPropertyValue('--tp-gap')).toBe('')
		expect(Number(dialog().style.getPropertyValue('--tp-guide-at'))).toBeCloseTo(1 / 3)
	})
})

describe('readOnlyCopy of a page made to break out', () => {
	const copy = (html: string) => {
		const box = document.createElement('div')
		box.append(readOnlyCopy(html))
		return box
	}
	it('keeps no address or page-wide element that could act', () => {
		const box = copy(
			'<svg><a xlink:href="java\tscript:window.ran=1"><text>x</text><animate attributeName="href" values="javascript:window.ran=1"/></a><set attributeName="href"/></svg><math><mtext href="javascript:1">m</mtext></math><meta http-equiv="refresh" content="0;url=https://x.invalid"><link rel="stylesheet" href="https://x.invalid/a.css"><base href="https://x.invalid/"><p>text</p>',
		)
		expect(box.querySelector('meta, link, base, animate, set')).toBeNull()
		for (const el of box.querySelectorAll('*')) for (const a of el.attributes) expect(a.name).not.toMatch(/href$/)
		expect(box.textContent).toContain('text')
	})
	it('keeps how an HTML string’s text looks, not where it sits', () => {
		const p = copy('<p style="text-align: center; color: red; position: fixed; inset: 0; background: url(https://x.invalid/p)">a</p>').querySelector('p')!
		expect(p.style.textAlign).toBe('center')
		expect(p.style.color).toBe('red')
		expect(p.getAttribute('style')).not.toMatch(/position|inset|url/)
	})
})
