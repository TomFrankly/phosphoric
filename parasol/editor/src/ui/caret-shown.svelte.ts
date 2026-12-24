/**
 * Keeps the line being typed in sight on a touch screen. The keyboard covers the page without
 * shortening what scrolls it (iOS Safari, a native shell's web view), the editing tools sit on top of
 * the keyboard, and a docked `/` or `@` menu on top of those. This says where the part of the page
 * that shows ends, so every scroll to the caret stops above it (extensions/scroll/scroll.ts), and
 * scrolls when that line moves up: the keyboard opens, the tools show, a menu docks.
 *
 * Where the page can't scroll far enough (the caret is on its last lines), it gets room under its
 * text, as much as is missing, until the keyboard closes.
 */
import { untrack } from 'svelte'
import type { EditorView } from 'prosemirror-view'
import { STEP_MARGIN, scrollToCaret, setCover } from '../extensions/scroll'
import { visibleArea } from './touch-dock.svelte'

export function keepCaretShown(options: {
	view: () => EditorView | undefined
	/** The editor's host, which gets the room under the text. */
	host: () => HTMLElement
	/** A finger is typing in the page. */
	active: () => boolean
	/** How much of the visible area's bottom is taken: the tools, a docked menu. */
	taken: () => number
	/** Changes when the caret moves by typing or a key. */
	moves: () => number
}) {
	const area = visibleArea(options.active)
	const height = $derived(options.active() ? area.current.height : 0)
	const edge = () => area.current.top + area.current.height - options.taken()
	let room = 0
	let was = 0

	const setRoom = (px: number) => {
		room = px
		options.host().style.paddingBottom = px ? `${px}px` : ''
	}

	$effect(() => {
		const view = options.view()
		if (!view || !options.active()) return
		setCover(view.dom, edge)
		return () => {
			setCover(view.dom, null)
			was = 0
			setRoom(0)
		}
	})
	$effect(() => {
		const view = options.view()
		if (!view || !options.active()) return
		// The height alone: a finger that scrolls the page, or the page inside the keyboard's gap, keeps its place.
		const shown = height
		void options.taken()
		void options.moves()
		untrack(() => {
			// The keyboard closed or got shorter: the room under the text is more than it needs.
			if (shown > was && room) setRoom(0)
			was = shown
			show(view)
		})
	})

	function show(view: EditorView) {
		if (!view.hasFocus()) return
		let caret: { bottom: number }
		try {
			caret = view.coordsAtPos(view.state.selection.head)
		} catch {
			return
		}
		const by = Math.ceil(caret.bottom - edge())
		if (by <= 0) return
		const scroller = scrollable(options.host())
		const left = () => scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop
		const need = by + STEP_MARGIN
		if (left() < need) {
			// Enough room to be sure, then what's over is taken off again: a page shorter than its pane
			// has a gap under it that no sum from outside can see.
			const most = room + scroller.clientHeight + need
			setRoom(most)
			setRoom(Math.max(0, most - Math.max(0, Math.floor(left() - need))))
		}
		scrollToCaret(view, { animate: false })
	}
}

/** The nearest ancestor that can scroll, also while its content is short enough not to; else the window's. */
function scrollable(el: Element): Element {
	for (let node = el.parentElement; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
		if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node
	}
	return document.scrollingElement ?? document.documentElement
}
