// Resize handles end their drag however it ends (2026-11-23). Dragging an edge pane past its
// minimum carries the pointer to the window's edge, and a release out there can go unheard by the
// handle: the drag, its full-window shield and the col-resize cursor stayed on after letting go.
// The window now ends it (watchPointerEnd): a pointerup anywhere, capture lost, the pointer coming
// back with no button held, or the window losing focus (that last one is in pointer-end.test.ts:
// jsdom's window events don't target the window itself).
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { createRawSnippet, flushSync } from 'svelte'
import SplitPane from './SplitPane.svelte'
import DockPane from './DockPane.svelte'
import Sidebar from './Sidebar.svelte'

const text = (t: string) => createRawSnippet(() => ({ render: () => `<p>${t}</p>` }))

beforeAll(() => {
	// jsdom has no pointer capture.
	HTMLElement.prototype.setPointerCapture ??= () => {}
	HTMLElement.prototype.releasePointerCapture ??= () => {}
})
afterEach(cleanup)

/** The ways a drag ends without the handle hearing a pointerup. */
const unheard: [string, () => void][] = [
	['the pointer comes back with no button held', () => window.dispatchEvent(Object.assign(new Event('pointermove'), { buttons: 0 }))],
	['a pointerup elsewhere in the window', () => window.dispatchEvent(new Event('pointerup'))],
	['pointer capture is lost', () => window.dispatchEvent(new Event('lostpointercapture'))],
]

const panes = {
	SplitPane: () => render(SplitPane, { label: 'List width', start: text('list'), end: text('page') }),
	DockPane: () => render(DockPane, { label: 'Page width', side: 'end', children: text('page') }),
	Sidebar: () => render(Sidebar, { label: 'Sidebar', resizable: true, children: text('nav') }),
}

describe.each(Object.entries(panes))('%s resize', (_, mount) => {
	it.each(unheard)('ends the drag when %s', (_, end) => {
		const { container } = mount()
		const handle = container.ownerDocument.querySelector<HTMLElement>('[role=separator]')!
		expect(handle).toBeTruthy()
		// jsdom has no PointerEvent: a MouseEvent carries the button and position.
		handle.dispatchEvent(Object.assign(new MouseEvent('pointerdown', { button: 0, clientX: 300, bubbles: true, cancelable: true }), { pointerId: 1 }))
		flushSync()
		expect(document.querySelector('[data-dragging]')).not.toBeNull()
		end()
		flushSync()
		expect(document.querySelector('[data-dragging]')).toBeNull()
		expect(document.querySelector('[class*="-shield"]')).toBeNull()
	})
})
