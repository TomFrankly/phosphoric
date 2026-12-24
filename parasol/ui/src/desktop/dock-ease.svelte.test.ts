// DockPane's width ease and what waits on it: a drag follows the pointer with no ease (the body
// keeps pace with the clip each frame), opening and shutting wait for the clip's transition, and
// `onclosed` comes once the width has eased to 0, not when it opens again first.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { createRawSnippet, flushSync, tick } from 'svelte'
import DockPane from './DockPane.svelte'

const text = createRawSnippet(() => ({ render: () => '<p>pane</p>' }))
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))
const width = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')

beforeAll(() => {
	// jsdom has no pointer capture.
	HTMLElement.prototype.setPointerCapture ??= () => {}
	HTMLElement.prototype.releasePointerCapture ??= () => {}
})

afterEach(() => {
	cleanup()
	delete (HTMLElement.prototype as { getAnimations?: unknown }).getAnimations
	if (width) Object.defineProperty(Element.prototype, 'clientWidth', width)
	localStorage.clear()
})

/**
 * getAnimations as the browser answers it for the clip: its width transition while one runs, none
 * while a drag turns the transition off (`.parasol-dock[data-dragging] .parasol-dock-clip`).
 */
function clipEases() {
	let finish = () => {}
	const ease = { running: false, calls: 0, finish: () => finish() }
	const getAnimations = vi.fn(function (this: HTMLElement) {
		if (!this.classList.contains('parasol-dock-clip')) return []
		ease.calls++
		if (!ease.running || this.closest('[data-dragging]')) return []
		const finished = new Promise<void>((r) => (finish = () => ((ease.running = false), r())))
		return [{ finished } as unknown as Animation]
	})
	HTMLElement.prototype.getAnimations = getAnimations as unknown as HTMLElement['getAnimations']
	return ease
}

async function mount(onclosed = () => {}) {
	Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get: () => 1400 })
	const props = $state({ side: 'start' as const, open: true, size: 320, min: 240, max: 560, snaps: [] as number[], label: 'List width', onclosed, children: text })
	const { container } = render(DockPane, { props })
	flushSync()
	await tick()
	await frame()
	await frame()
	flushSync()
	const q = <T extends HTMLElement>(s: string) => container.ownerDocument.querySelector<T>(s)!
	return {
		props,
		dock: () => q('.parasol-dock'),
		clip: () => q('.parasol-dock-clip'),
		body: () => q('.parasol-dock-body'),
		grip: () => q('[role=separator]'),
	}
}

/** jsdom has no PointerEvent: a MouseEvent carries the button and position. */
const pointer = (type: string, clientX: number) => Object.assign(new MouseEvent(type, { button: 0, buttons: 1, clientX, bubbles: true, cancelable: true }), { pointerId: 1 })

describe('DockPane drag', () => {
	it('follows the pointer each move, the body keeping pace with the clip, with nothing to ease', async () => {
		const ease = clipEases()
		const { dock, clip, body, grip } = await mount()
		// Grabbed while an ease is still running: the drag turns it off.
		ease.running = true
		grip().dispatchEvent(pointer('pointerdown', 300))
		flushSync()
		expect(dock().hasAttribute('data-dragging')).toBe(true)
		expect(document.querySelector('.parasol-dock-shield')).not.toBeNull()
		for (let i = 1; i <= 5; i++) {
			grip().dispatchEvent(pointer('pointermove', 300 + i * 20))
			flushSync()
			expect(clip().style.width).toBe(`${320 + i * 20}px`)
			expect(grip().getAttribute('aria-valuenow')).toBe(String(320 + i * 20))
			await frame()
			await tick()
			flushSync()
			expect(body().style.minWidth, `move ${i}: the body is as wide as the clip by the next frame`).toBe(`${320 + i * 20}px`)
		}
		window.dispatchEvent(new Event('pointerup'))
		flushSync()
		expect(dock().hasAttribute('data-dragging')).toBe(false)
		expect(document.querySelector('.parasol-dock-shield')).toBeNull()
		expect(clip().style.width).toBe('420px')
	})

	it('asks the clip for its animations no time while dragging', async () => {
		const ease = clipEases()
		const { grip } = await mount()
		ease.calls = 0
		grip().dispatchEvent(pointer('pointerdown', 300))
		flushSync()
		for (let i = 1; i <= 5; i++) {
			grip().dispatchEvent(pointer('pointermove', 300 + i * 20))
			flushSync()
			await frame()
			await tick()
		}
		window.dispatchEvent(new Event('pointerup'))
		flushSync()
		await frame()
		expect(ease.calls, 'getAnimations calls (each restyles the page)').toBe(0)
	})

	it('dragged shut, it is closed at once and opens again at the width it had', async () => {
		clipEases()
		const onclosed = vi.fn()
		const { dock, clip, grip } = await mount(onclosed)
		grip().dispatchEvent(pointer('pointerdown', 300))
		flushSync()
		grip().dispatchEvent(pointer('pointermove', 0))
		flushSync()
		expect(dock().hasAttribute('data-open')).toBe(false)
		expect(clip().style.width).toBe('0px')
		await tick()
		expect(onclosed).toHaveBeenCalledTimes(1)
		window.dispatchEvent(new Event('pointerup'))
		flushSync()
		grip().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		flushSync()
		expect(clip().style.width).toBe('320px')
		expect(onclosed).toHaveBeenCalledTimes(1)
	})
})

describe('DockPane ease', () => {
	it('says it is closed once the shutting ease ends', async () => {
		const ease = clipEases()
		const onclosed = vi.fn()
		const { props, dock } = await mount(onclosed)
		ease.running = true
		props.open = false
		flushSync()
		expect(dock().hasAttribute('data-open')).toBe(false)
		await frame()
		await tick()
		expect(onclosed).not.toHaveBeenCalled()
		ease.finish()
		await tick()
		await tick()
		expect(onclosed).toHaveBeenCalledTimes(1)
	})

	it('opened again before the shutting ease ends, it never says it closed', async () => {
		const ease = clipEases()
		const onclosed = vi.fn()
		const { props, dock } = await mount(onclosed)
		ease.running = true
		props.open = false
		flushSync()
		props.open = true
		flushSync()
		ease.finish()
		await tick()
		await tick()
		await frame()
		expect(dock().hasAttribute('data-open')).toBe(true)
		expect(onclosed).not.toHaveBeenCalled()
	})

	it('given a wider width from the keyboard, the body keeps its width until the clip has eased out', async () => {
		const ease = clipEases()
		const { clip, body, grip } = await mount()
		ease.running = true
		grip().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
		flushSync()
		expect(clip().style.width).toBe('336px')
		await frame()
		await tick()
		flushSync()
		expect(body().style.minWidth).toBe('320px')
		ease.finish()
		await tick()
		await tick()
		flushSync()
		expect(body().style.minWidth).toBe('336px')
	})
})
