<!--
  A page's table of contents, kept current: TableOfContents over a page's own headings (h1–h3 in
  `root`, or `selector`). It follows the page as it's edited, marks the heading being read as
  `scroller` scrolls (a pane, or the window), and a click scrolls there, holding the heading in
  place while pictures above it load (scrollToSettled), and focuses it (the caret at its start in
  an editor). Reduced motion jumps without the smooth scroll. Place it in a positioned box over
  the scroll area: it sits on that box's `side` edge, clear of the scroll bar, and hides when the
  page's text leaves it no room at that side.
  `content` (a selector in `root`) is the part of the page it belongs beside, a page's text under
  its title and properties: the rail stays away while that part doesn't fill the rail's height on
  screen, and fades in once it does (so it isn't over the properties). With none matching, it shows
  wherever the page is.

    <div style="position: relative">
      <div class="scroll" bind:this={scroller}><article bind:this={root}>…</article></div>
      <PageTableOfContents {root} {scroller} side="left" />
    </div>
-->
<script lang="ts">
	import TableOfContents from './table-of-contents.svelte'
	import { currentHeading, focusHeading, headingElements, pageHeadings, sameHeadings, TOC_HEADINGS, type TocHeading } from './toc'
	import { scrollToSettled } from './settle-scroll'
	import { endGutter } from '../scroll-area/end-gutter'

	let {
		root,
		scroller = null,
		side = 'left',
		selector = TOC_HEADINGS,
		offset = 32,
		room = 44,
		content,
		label,
		onjump,
	}: {
		/** The page's content: its headings are listed, and its height changes hold a jump in place. */
		root: HTMLElement | null | undefined
		/** What scrolls the page; the window when left out. */
		scroller?: HTMLElement | null
		/** The edge of the positioned box it sits on; it opens toward the other. Default: 'left'. */
		side?: 'left' | 'right'
		/** Which elements are headings. */
		selector?: string
		/** Where a heading lands, in px from the top of the scroll area. */
		offset?: number
		/** The least room (px) beside the page's text for the closed rail; with less it hides. */
		room?: number
		/** The part of the page the rail belongs beside (a selector in `root`): it shows once that part fills the rail's height in view. */
		content?: string
		/** The rail's accessible name. Default: 'Table of contents'. */
		label?: string
		/** Called with the heading after a click scrolled to it and focused it. */
		onjump?: (heading: HTMLElement) => void
	} = $props()

	let headings = $state<TocHeading[]>([])
	let current = $state(-1)
	/** The rail's inset from the scroll area's end edge: past its scroll bar. */
	let scrollbar = $state(0)
	let cramped = $state(false)
	/** The rail, and whether `content` is out of its way (it fades out). */
	let rail = $state<HTMLElement | null>(null)
	let away = $state(false)
	/** The rail as first measured: until then (and for a frame after) a rail takes its place without
	 *  fading, so a page that opens with it away (over its properties) doesn't show it fading out. */
	let settled = $state<HTMLElement | null>(null)

	/** The heading last jumped to, kept current while the page can't scroll it up to the line. */
	let picked = -1
	/** How far (px) the rail may hang past `content`'s top or bottom on screen and still show. */
	const OVERHANG = 24
	const HAND = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const

	const area = () => scroller ?? window
	const atEnd = () => {
		const box = scroller ?? document.scrollingElement
		return !!box && box.scrollTop + box.clientHeight >= box.scrollHeight - 1
	}
	const areaTop = () => (scroller ? scroller.getBoundingClientRect().top : 0)

	/** The heading elements the last read found: a scroll or a resize measures these without looking for them again. */
	let found: HTMLElement[] = []

	function read(): void {
		if (!root) {
			found = []
			headings = []
			return
		}
		found = headingElements(root, selector)
		const next = pageHeadings(found)
		if (!sameHeadings(next, headings)) headings = next
	}

	/** The heading elements: the last read's, unless one has left the page since. */
	function elements(page: HTMLElement): HTMLElement[] {
		if (!found.length || !found.every((el) => el.isConnected && page.contains(el))) found = headingElements(page, selector)
		return found
	}

	/**
	 * Whether an edit can change the headings: text typed in a heading, or a heading added,
	 * removed or replaced. Anything else (typing in a paragraph, most edits) leaves the list as it
	 * is; when it moves the headings, the page's height changes and the ResizeObserver says so.
	 */
	function touchesHeadings(record: MutationRecord): boolean {
		const target = record.target
		const el = target instanceof Element ? target : target.parentElement
		if (el?.closest(selector)) return true
		if (record.type !== 'childList') return false
		const holds = (node: globalThis.Node) => node instanceof Element && (node.matches(selector) || !!node.querySelector(selector))
		for (const node of record.addedNodes) if (holds(node)) return true
		for (const node of record.removedNodes) if (holds(node)) return true
		return false
	}

	function sync() {
		if (!root) return
		const els = elements(root)
		const top = areaTop()
		const tops = els.map((el) => el.getBoundingClientRect().top - top)
		const reading = currentHeading(tops, offset + 56)
		// A heading near the end can't scroll up to the line: picked, it's the current one while it's in view.
		const height = scroller ? scroller.clientHeight : window.innerHeight
		current = picked > reading && atEnd() && tops[picked] >= 0 && tops[picked] < height ? picked : reading
		measure()
	}

	/** The scroll bar's width, and whether the page's text leaves the closed rail room on its side. */
	function measure() {
		if (!root) return
		const box = scroller ?? document.documentElement
		scrollbar = scroller ? endGutter(scroller) : 0
		const area = box.getBoundingClientRect()
		const page = root.getBoundingClientRect()
		const style = getComputedStyle(root)
		const gap = side === 'left' ? page.left + parseFloat(style.paddingLeft || '0') - area.left : area.right - scrollbar - (page.right - parseFloat(style.paddingRight || '0'))
		cramped = area.width > 0 && gap < room
		away = besideNothing(area)
		const measured = rail
		if (measured && settled !== measured) requestAnimationFrame(() => (settled = measured))
	}

	/**
	 * Whether `content`'s part on screen falls short of the closed rail (its first mark to its last):
	 * the rail is then over something else (a page's properties) and stays away. Not while it's open
	 * under the pointer or the keys: it doesn't go from under them.
	 */
	function besideNothing(area: DOMRect): boolean {
		const el = content && root ? root.querySelector<HTMLElement>(content) : null
		if (!el || !rail) return false
		if (rail.matches(':hover, :focus-within')) return away
		const marks = rail.querySelectorAll('.parasol-toc-mark')
		if (!marks.length) return false
		// The closed rail's box (its `--toc-closed-h`: half a row a mark, its padding and border), not
		// the marks: they ease up and down as the reading moves, so they'd be measured mid-move.
		const closed = rail.getBoundingClientRect()
		const style = getComputedStyle(rail)
		const top = closed.top
		const bottom = top + Math.min(marks.length * 14 + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + 2, closed.height)
		const box = el.getBoundingClientRect()
		const shown = { top: Math.max(box.top, area.top), bottom: Math.min(box.bottom, area.bottom) }
		// It may hang a little past the text's ends (OVERHANG), so it doesn't flicker on the line.
		return shown.top > top + OVERHANG || shown.bottom < bottom - OVERHANG
	}

	function pick(index: number) {
		const el = root ? headingElements(root, selector)[index] : undefined
		if (!el || !root) return
		picked = index
		// Scrolling by hand lets the scroll position say again.
		const drop = () => {
			picked = -1
			for (const type of HAND) window.removeEventListener(type, drop, true)
		}
		for (const type of HAND) window.addEventListener(type, drop, { capture: true, passive: true })
		const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
		scrollToSettled({
			top: () => (el.isConnected ? el.getBoundingClientRect().top : null),
			offset,
			root,
			scroller: area(),
			smooth: !reduce,
		})
		focusHeading(el)
		onjump?.(el)
	}

	// The headings follow the page as it's edited (an editor's text, a page swapped in place).
	$effect(() => {
		const el = root
		void selector
		void content
		void rail
		read()
		if (!el) return
		// Once a frame at most: the headings looked for again only after an edit that can change them.
		let frame = 0
		let reread = false
		const later = (again: boolean) => {
			reread ||= again
			if (frame) return
			frame = requestAnimationFrame(() => {
				frame = 0
				if (reread) read()
				reread = false
				sync()
			})
		}
		// Measured in the frame, not as the page mounts: a long page isn't laid out early for it.
		later(false)
		const observer = new MutationObserver((records) => {
			if (records.some(touchesHeadings)) later(true)
		})
		observer.observe(el, { childList: true, subtree: true, characterData: true })
		const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => later(false)) : null
		resize?.observe(el)
		if (scroller) resize?.observe(scroller)
		return () => {
			cancelAnimationFrame(frame)
			observer.disconnect()
			resize?.disconnect()
		}
	})

	// The heading being read follows the scroll.
	$effect(() => {
		const target = area()
		void side
		let frame = 0
		const onScroll = () => {
			if (frame) return
			frame = requestAnimationFrame(() => {
				frame = 0
				sync()
			})
		}
		target.addEventListener('scroll', onScroll, { passive: true })
		window.addEventListener('resize', onScroll)
		onScroll()
		return () => {
			cancelAnimationFrame(frame)
			target.removeEventListener('scroll', onScroll)
			window.removeEventListener('resize', onScroll)
		}
	})

</script>

{#if !cramped}
	<TableOfContents bind:ref={rail} {headings} {current} {side} {label} onpick={pick} class={`parasol-page-toc${away ? ' parasol-page-toc-away' : ''}${rail && settled === rail ? '' : ' parasol-page-toc-still'}`} --parasol-toc-inset-end="calc(var(--parasol-space-2) + {scrollbar}px)" />
{/if}

<style>
	/* Away from the page's text: faded out, and out of the pointer's and Tab's way. The rail's own
	   transitions, with the fade added (`nav` outranks the rail's own rule). */
	:global(nav.parasol-toc.parasol-page-toc) {
		transition:
			clip-path var(--spread),
			translate var(--spread),
			background-color var(--parasol-duration-base) ease,
			box-shadow var(--parasol-duration-base) ease,
			opacity var(--parasol-duration-slow) ease,
			visibility var(--parasol-duration-slow);
	}
	:global(nav.parasol-toc.parasol-page-toc-away) {
		opacity: 0;
		visibility: hidden;
	}
	:global(nav.parasol-toc.parasol-page-toc-still) {
		transition: none;
	}
	@media (prefers-reduced-motion: reduce) {
		:global(nav.parasol-toc.parasol-page-toc) {
			transition: none;
		}
	}
</style>
