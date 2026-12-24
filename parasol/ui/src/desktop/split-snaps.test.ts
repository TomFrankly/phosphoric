// Split panes that snap (flourish 93): a drag near a snap width lands on it, and with
// `collapsible` a drag past half the pane's minimum shuts it. SplitPane and DockPane share the rule
// (splitPane.ts dragSize).
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { createRawSnippet, flushSync } from 'svelte'
import SplitPane from './SplitPane.svelte'
import DockPane from './DockPane.svelte'
import { dragSize, snapSize, SNAP_DISTANCE } from './splitPane'

const text = (t: string) => createRawSnippet(() => ({ render: () => `<p>${t}</p>` }))
const limits = { min: 240, max: 640, total: 0, endMin: 0 }

beforeAll(() => {
	HTMLElement.prototype.setPointerCapture ??= () => {}
	HTMLElement.prototype.releasePointerCapture ??= () => {}
})
afterEach(cleanup)

describe('snapSize and dragSize', () => {
	it('lands on the nearest snap width within the distance', () => {
		expect(snapSize(330, [340])).toBe(340)
		expect(snapSize(340 - SNAP_DISTANCE - 1, [340])).toBe(340 - SNAP_DISTANCE - 1)
		expect(snapSize(395, [340, 400])).toBe(400)
		expect(snapSize(300, [])).toBe(300)
	})
	it('shuts a collapsible pane dragged under half its minimum, and only then', () => {
		expect(dragSize(110, limits, { collapsible: true })).toEqual({ size: 240, shut: true })
		expect(dragSize(130, limits, { collapsible: true })).toEqual({ size: 240, shut: false })
		expect(dragSize(110, limits)).toEqual({ size: 240, shut: false })
	})
	it('snaps, then keeps within the limits', () => {
		expect(dragSize(335, limits, { snaps: [340] }).size).toBe(340)
		expect(dragSize(900, limits, { snaps: [340] }).size).toBe(640)
	})
})

function drag(handle: HTMLElement, from: number, to: number) {
	handle.dispatchEvent(Object.assign(new MouseEvent('pointerdown', { button: 0, clientX: from, bubbles: true, cancelable: true }), { pointerId: 1 }))
	flushSync()
	handle.dispatchEvent(Object.assign(new MouseEvent('pointermove', { clientX: to, buttons: 1, bubbles: true }), { pointerId: 1 }))
	flushSync()
	handle.dispatchEvent(Object.assign(new MouseEvent('pointerup', { clientX: to, bubbles: true }), { pointerId: 1 }))
	window.dispatchEvent(new Event('pointerup'))
	flushSync()
}

describe('SplitPane', () => {
	it('snaps a drag that ends near the default width onto it', () => {
		const { container } = render(SplitPane, { size: 300, defaultSize: 340, start: text('list'), end: text('page') })
		const handle = container.querySelector<HTMLElement>('[role=separator]')!
		drag(handle, 300, 333)
		expect(handle.getAttribute('aria-valuenow')).toBe('340')
	})
	it('shuts a collapsible pane dragged past half its minimum, and opens it again at its width', () => {
		const { container } = render(SplitPane, { size: 300, min: 240, collapsible: true, start: text('list'), end: text('page') })
		const handle = container.querySelector<HTMLElement>('[role=separator]')!
		drag(handle, 300, 100)
		expect(handle.getAttribute('aria-valuenow')).toBe('0')
		expect(container.querySelector('[data-shut]')).not.toBeNull()
		const start = container.querySelector<HTMLElement>('.parasol-split-start')!
		expect(start.hasAttribute('inert') || (start as HTMLElement & { inert?: boolean }).inert).toBeTruthy()
		handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		flushSync()
		expect(handle.getAttribute('aria-valuenow')).toBe('300')
		expect(container.querySelector('[data-shut]')).toBeNull()
	})
	it('stays open when it isn’t collapsible', () => {
		const { container } = render(SplitPane, { size: 300, min: 240, start: text('list'), end: text('page') })
		const handle = container.querySelector<HTMLElement>('[role=separator]')!
		drag(handle, 300, 100)
		expect(handle.getAttribute('aria-valuenow')).toBe('240')
	})
})

describe('DockPane', () => {
	it('snaps a drag that ends near the default width onto it', () => {
		const { container } = render(DockPane, { size: 300, defaultSize: 320, side: 'start', children: text('pane') })
		const handle = container.querySelector<HTMLElement>('[role=separator]')!
		drag(handle, 300, 315)
		expect(handle.getAttribute('aria-valuenow')).toBe('320')
	})
})
