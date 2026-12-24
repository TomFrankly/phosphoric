// The browser's Back closes the layer on top, and closing one by its button leaves no entry behind.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync, mount, unmount } from 'svelte'
import BackLayersFixture from './BackLayersFixture.test.svelte'
import { addBackLayer, goBack } from './back-layers'

const settled = () => new Promise((r) => setTimeout(r, 40))
const depth = () => (history.state?.parasolLayers ?? []).length

/** A layer that opens at once; `close` as its own button would. */
function layer(refuses = false) {
	let open = true
	const l = { isOpen: () => open, close: vi.fn(() => void (open = refuses)) }
	const leave = addBackLayer(l)
	return { ...l, get open() { return open }, shut: () => ((open = false), leave()) }
}

afterEach(settled)

describe('back layers', () => {
	it('Back closes only the layer on top, then the one under it', async () => {
		const under = layer()
		const top = layer()
		expect(depth()).toBe(2)
		history.back()
		await settled()
		expect([under.open, top.open]).toEqual([true, false])
		history.back()
		await settled()
		expect(under.open).toBe(false)
		expect(depth()).toBe(0)
	})

	it('closed by its button, one or several at once, takes every entry off again', async () => {
		history.pushState({ mine: 1 }, '')
		const under = layer()
		const top = layer()
		top.shut()
		under.shut()
		await settled()
		expect(history.state).toEqual({ mine: 1 })
	})

	it('a layer that gives way to another hands its entry over', async () => {
		history.pushState({ mine: 2 }, '')
		const palette = layer()
		const entries = history.length
		palette.shut()
		const settings = layer()
		await settled()
		expect(history.length).toBe(entries)
		expect(settings.open).toBe(true)
		settings.shut()
		await settled()
		expect(history.state).toEqual({ mine: 2 })
	})

	it('keeps a page the app opened from a layer that closed, and Back from it doesn’t stop on the layer’s entry', async () => {
		history.pushState({ mine: 3 }, '')
		const palette = layer()
		history.pushState({ page: true }, '')
		palette.shut()
		await settled()
		expect(history.state).toEqual({ page: true })
		history.back()
		await settled()
		expect(history.state).toEqual({ mine: 3 })
	})

	it('a layer that refuses to close asks again on the next Back', async () => {
		const editor = layer(true)
		history.back()
		await settled()
		expect(depth()).toBe(1)
		history.back()
		await settled()
		expect(editor.close).toHaveBeenCalledTimes(2)
		editor.shut()
	})

	it('goBack goes back over the app’s own entry and what closes over it, in one go', async () => {
		history.pushState({ mine: 4 }, '')
		history.pushState({ row: true }, '')
		const confirm = layer()
		goBack()
		confirm.shut()
		await settled()
		expect(history.state).toEqual({ mine: 4 })
	})

	it('a layer under another keeps its place when something its `open` reads changes', async () => {
		const at = $state({ dialog: true, page: '', rows: 1 })
		const fixture = mount(BackLayersFixture, { target: document.body, props: { at } })
		flushSync()
		at.page = 'appearance'
		flushSync()
		at.rows = 2
		flushSync()
		expect(depth()).toBe(2)
		history.back()
		await settled()
		expect([at.dialog, at.page]).toEqual([true, ''])
		await unmount(fixture)
	})
})
