// MasterDetail stacked: the open detail is a history entry of its own, after a full-window
// DesktopShell's pushed page, so the browser's Back goes detail → list → home.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { render, cleanup } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import Fixture from './MasterDetailHistoryFixture.test.svelte'
import ShellFixture from './ShellDetailHistoryFixture.test.svelte'

// jsdom lays nothing out: give the component a phone's width so it stacks.
beforeAll(() => Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 393 }))
afterAll(() => delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth)
afterEach(async () => {
	cleanup()
	// What was open goes back over its entry.
	await new Promise((r) => setTimeout(r, 20))
})

const popped = () => new Promise<void>((done) => addEventListener('popstate', () => done(), { once: true }))

const frame = () => new Promise((r) => requestAnimationFrame(r))

describe('MasterDetail stacked slide', () => {
	it('opens two frames after open changes, closes at once, and inert follows at once both ways', async () => {
		const { component, container } = render(Fixture, { props: { inShell: false } })
		const stack = container.querySelector<HTMLElement>('.parasol-stack')!
		const detail = container.querySelector<HTMLElement>('.parasol-stack-detail')!
		flushSync(() => component.setOpen(true))
		expect(detail.inert || detail.hasAttribute('inert')).toBe(false)
		expect(stack.hasAttribute('data-open')).toBe(false)
		await frame()
		await frame()
		expect(stack.hasAttribute('data-open')).toBe(true)
		// The list is drawn already: it starts back in with the tap.
		flushSync(() => component.setOpen(false))
		expect(stack.hasAttribute('data-open')).toBe(false)
		expect(detail.inert || detail.hasAttribute('inert')).toBe(true)
	})
})

describe('MasterDetail history', () => {
	it('inside a shell whose pushes are entries, opening adds one and Back closes the detail', async () => {
		const { component } = render(Fixture)
		const before = history.length
		flushSync(() => component.setOpen(true))
		expect(history.length).toBe(before + 1)
		expect(history.state?.parasolLayers).toHaveLength(1)
		const back = popped()
		history.back()
		await back
		flushSync()
		expect(component.isOpen()).toBe(false)
	})

	it('closing it (the app’s Back) takes its entry off again', async () => {
		const { component } = render(Fixture)
		flushSync(() => component.setOpen(true))
		const back = popped()
		flushSync(() => component.setOpen(false))
		await back
		expect(history.state?.parasolLayers ?? []).toHaveLength(0)
	})

	it('adds nothing outside such a shell, or with history={false}', () => {
		for (const props of [{ inShell: false }, { history: false }]) {
			const { component, unmount } = render(Fixture, { props })
			const before = history.length
			flushSync(() => component.setOpen(true))
			expect(history.length).toBe(before)
			unmount()
		}
	})

	it('opening a note straight from home puts the shell’s entry first, so Back goes note → list → home', async () => {
		// The shell measures itself with a ResizeObserver: a phone's width.
		const Observer = globalThis.ResizeObserver
		globalThis.ResizeObserver = class {
			constructor(private done: ResizeObserverCallback) {}
			observe(el: Element) {
				this.done([{ contentRect: { width: 393 } } as ResizeObserverEntry], this as unknown as ResizeObserver)
			}
			unobserve() {}
			disconnect() {}
		} as unknown as typeof ResizeObserver
		try {
			const { component } = render(ShellFixture)
			flushSync()
			flushSync(() => component.openNote())
			expect(history.state?.parasolLayers).toHaveLength(2)
			let back = popped()
			history.back()
			await back
			flushSync()
			expect(component.screens()).toEqual({ pushed: true, open: false })
			expect(history.state?.parasolLayers).toHaveLength(1)
			back = popped()
			history.back()
			await back
			flushSync()
			expect(component.screens()).toEqual({ pushed: false, open: false })
		} finally {
			globalThis.ResizeObserver = Observer
		}
	})
})
