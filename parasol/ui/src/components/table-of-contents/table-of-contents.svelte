<!--
  A page's table of contents on its side, after Google Docs' outline: a slim rail with a mark per heading, the current one standing out. Pointing
  at it or tabbing into it opens it toward the page to show the titles; a click jumps there. Under
  the pointer the marks swell, the nearest most (the wave). `side` puts it on the left or the right
  edge of the positioned box it's in, centred down it; it opens inward from either side. Fewer than
  two headings, it draws nothing. PageTableOfContents finds a page's headings and keeps it current.
  Search words: table of contents, outline, contents, headings, chapters, jump to heading, TOC.

    <TableOfContents headings={[{ id: 'a', text: 'Intro', depth: 1 }, …]} current={0} side="left" onpick={(i) => …} />
-->
<script lang="ts">
	import { onMount } from 'svelte'
	import { Button } from '../button'
	import type { TocHeading } from './toc'

	let {
		headings,
		current,
		side = 'left',
		onpick,
		label = 'Table of contents',
		class: cls = '',
		'data-testid': testid = 'table-of-contents',
		ref: nav = $bindable(null),
	}: {
		/** The page's headings, in order: each an id, its text and its depth. */
		headings: TocHeading[]
		/** The heading being read; -1 above the first. */
		current: number
		/** The edge it sits on; it opens toward the other. */
		side?: 'left' | 'right'
		/** Called with the clicked heading's index in `headings`. */
		onpick: (index: number) => void
		/** The rail's accessible name. Default: 'Table of contents'. */
		label?: string
		/** Classes added to the rail. */
		class?: string
		/** Test id on the rail. Default: 'table-of-contents'. */
		'data-testid'?: string
		/** The rail's element (bindable), for a host that places or shows it by where its marks are. */
		ref?: HTMLElement | null
	} = $props()

	// The wave: the mark under the pointer grows and its neighbours grow less, falling off with
	// distance. Each mark eases to its --wave in CSS, so moving down the rail rolls a swell along.
	let pointerY: number | null = null
	let waveFrame = 0

	function wave() {
		waveFrame = 0
		if (!nav) return
		const rows = nav.querySelectorAll<HTMLElement>('.parasol-toc-row')
		// The rows' spacing: half a row apart closed, a row apart open (they ease between the two).
		const pitch = rows.length > 1 ? rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top || 1 : 1
		for (const row of rows) {
			let swell = 0
			if (pointerY !== null) {
				const box = row.getBoundingClientRect()
				const distance = (pointerY - (box.top + box.height / 2)) / pitch
				swell = Math.exp(-distance * distance * 0.9)
			}
			row.style.setProperty('--wave', swell < 0.02 ? '0' : swell.toFixed(3))
		}
		// Keep following while the rows spread out under a still pointer.
		if (pointerY !== null) waveFrame = requestAnimationFrame(wave)
	}

	function waveAt(y: number | null) {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) y = null
		pointerY = y
		if (!waveFrame) waveFrame = requestAnimationFrame(wave)
	}

	function waveAtFocus(event: FocusEvent) {
		const target = event.target as HTMLElement
		if (!target.matches(':focus-visible')) return
		const box = target.getBoundingClientRect()
		waveAt(box.top + box.height / 2)
	}

	onMount(() => () => cancelAnimationFrame(waveFrame))

	// A long table scrolls, by translate rather than a scroll box, so closing and opening ease
	// between the two spacings without a jump. `closedOffset` keeps the current heading's mark in
	// the closed rail's view; `openOffset` is where the open list is scrolled to: on the current
	// heading while closed, then by the wheel and by Tab.
	const ROW = 28
	let list = $state<HTMLElement | null>(null)
	let listHeight = $state(0)
	let closedOffset = $state(0)
	let openOffset = $state(0)
	let open = false
	const clamp = (v: number, max: number) => Math.max(0, Math.min(v, Math.max(0, max)))

	// The list's height comes from its ResizeObserver, which reads it once laid out, so placing the
	// marks as a page mounts doesn't lay the page out early.
	function place() {
		if (!list) return
		const n = headings.length
		if (typeof ResizeObserver !== 'function') listHeight = list.clientHeight
		const shown = Math.min(n * (ROW / 2), listHeight)
		closedOffset = current < 0 ? 0 : clamp(current * (ROW / 2) + ROW / 4 - shown / 2, n * (ROW / 2) - shown)
		if (!open) openOffset = current < 0 ? 0 : clamp(current * ROW + ROW / 2 - listHeight / 2, n * ROW - listHeight)
	}

	$effect(() => {
		void current
		void headings.length
		void list
		place()
	})

	$effect(() => {
		const el = list
		if (!el || typeof ResizeObserver !== 'function') return
		const observer = new ResizeObserver(() => {
			listHeight = el.clientHeight
			place()
		})
		observer.observe(el)
		return () => observer.disconnect()
	})

	function wheel(event: WheelEvent) {
		if (!list || headings.length * ROW <= listHeight) return
		event.preventDefault()
		openOffset = clamp(openOffset + event.deltaY, headings.length * ROW - listHeight)
	}

	/** A row tabbed to out of view comes into it (and the list's own scroll stays at the top). */
	function reveal(event: FocusEvent) {
		if (list) list.scrollTop = 0
		const li = (event.target as HTMLElement).closest('li')
		const index = li ? [...li.parentElement!.children].indexOf(li) : -1
		if (index < 0) return
		const top = index * ROW
		if (top < openOffset) openOffset = top
		else if (top + ROW > openOffset + listHeight) openOffset = top + ROW - listHeight
	}
</script>

{#if headings.length > 1}
	<nav
		class="parasol-toc {cls}"
		class:right={side === 'right'}
		aria-label={label}
		data-testid={testid}
		data-side={side}
		data-toc-skip
		style="--rows: {headings.length}; --closed-offset: {closedOffset}px; --open-offset: {openOffset}px"
		bind:this={nav}
		onpointerenter={() => (open = true)}
		onpointermove={(event) => waveAt(event.clientY)}
		onpointerleave={() => ((open = nav?.matches(':focus-within') ?? false), waveAt(null), !open && place())}
		onfocusin={(event) => ((open = true), reveal(event), waveAtFocus(event))}
		onfocusout={(event) => ((open = nav?.matches(':hover') || nav?.contains(event.relatedTarget as Node) || false), waveAt(null), !open && place())}
		onwheel={wheel}>
		<ol bind:this={list}>
			{#each headings as heading, index (heading.id)}
				<li style="--i: {index}">
					<Button
						look="parasol"
						type="button"
						class={['parasol-toc-row', { current: index === current }]}
						style="--depth: {Math.min(heading.depth, 3)}"
						aria-current={index === current ? 'location' : undefined}
						aria-label={heading.text}
						data-toc-index={index}
						onclick={() => onpick(index)}>
						<span class="parasol-toc-mark" aria-hidden="true"></span>
						<span class="parasol-toc-label">{heading.text}</span>
					</Button>
				</li>
			{/each}
		</ol>
	</nav>
{/if}

<style>
	/* Laid out once, open (rule 12): the rows a row apart and the titles beside the marks. Closed, a
	   clip shows only the marks' column and the rows are moved up to half a row apart (translate);
	   opening eases the clip and the translates back, so nothing is laid out per frame. */
	.parasol-toc {
		position: absolute;
		top: 50%;
		left: var(--parasol-toc-inset, var(--parasol-space-2));
		z-index: 2;
		display: flex;
		/* Open, it stays inside the box it's in. */
		max-width: calc(100% - 2 * var(--parasol-toc-inset, var(--parasol-space-2)));
		max-height: min(70%, 560px);
		box-sizing: border-box;
		padding: var(--parasol-space-1-5);
		border: 1px solid transparent;
		border-radius: var(--parasol-radius-12);
		--spread: 0.22s cubic-bezier(0.22, 1, 0.36, 1);
		/* The marks' column: the padding, the row's inset, the 18px mark and a little room. */
		--toc-closed-w: calc(var(--parasol-space-1-5) + 1px + var(--parasol-space-2) + 18px + var(--parasol-space-1-5));
		/* Closed, the rows are half a row (14px) apart: that height, or the whole box when it's less. */
		--toc-closed-h: min(calc(var(--rows) * 14px + 2 * var(--parasol-space-1-5) + 2px), 100%);
		/* Closed, centred on its marks; open, on the whole box. */
		translate: 0 calc(var(--toc-closed-h) / -2);
		clip-path: inset(0 calc(100% - var(--toc-closed-w)) calc(100% - var(--toc-closed-h)) 0);
		transition:
			clip-path var(--spread),
			translate var(--spread),
			background-color var(--parasol-duration-base) ease,
			box-shadow var(--parasol-duration-base) ease;
	}
	.parasol-toc.right {
		left: auto;
		right: var(--parasol-toc-inset-end, var(--parasol-toc-inset, var(--parasol-space-2)));
		clip-path: inset(0 0 calc(100% - var(--toc-closed-h)) calc(100% - var(--toc-closed-w)));
	}
	ol {
		width: 260px;
		min-width: 0;
		margin: 0;
		padding: 0;
		list-style: none;
		overflow: hidden;
	}
	li {
		/* Closed: half a row apart, the first mark half a row from the top, the current one in view. */
		translate: 0 calc(var(--i) * -14px - 7px - var(--closed-offset, 0px));
		transition: translate var(--spread);
	}
	.parasol-toc :global(.parasol-toc-row) {
		display: flex;
		align-items: center;
		justify-content: flex-start;
		gap: 10px;
		width: 100%;
		height: 28px;
		padding: 0 var(--parasol-space-2);
		border: 0;
		border-radius: var(--parasol-radius-8);
		background: transparent;
		color: var(--muted-foreground);
		font: inherit;
		font-size: var(--parasol-type-body);
		line-height: var(--parasol-leading-body);
		text-align: start;
		cursor: pointer;
	}
	/* On the right the marks keep to the outer edge: the row runs from the mark inward. */
	.parasol-toc.right :global(.parasol-toc-row) {
		flex-direction: row-reverse;
	}
	.parasol-toc-mark {
		flex: none;
		/* Nested marks are a little shorter but start at the same edge, and keep the same 18px
		   slot (the margin makes up the difference), so every title starts in one column. */
		width: calc(18px - (var(--depth) - 1) * 4px);
		margin-inline-end: calc((var(--depth) - 1) * 4px);
		height: 3px;
		border-radius: var(--parasol-radius-2);
		/* --wave (0–1, set from the pointer) stretches and darkens it; the ease makes the swell. */
		background: color-mix(in srgb, var(--foreground) calc(22% + var(--wave, 0) * 36%), transparent);
		transform: scaleX(calc(1 + var(--wave, 0) * 0.5));
		transform-origin: left center;
		transition:
			background-color var(--parasol-duration-page) ease,
			transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
	}
	.parasol-toc.right .parasol-toc-mark {
		margin-inline-end: 0;
		margin-inline-start: calc((var(--depth) - 1) * 4px);
		transform-origin: right center;
	}
	:global(.parasol-toc-row.current) > .parasol-toc-mark {
		background: var(--foreground-strong);
	}
	.parasol-toc-label {
		flex: 1;
		min-width: 0;
		/* Nested titles step in only a little (9px a level). */
		padding-left: calc((var(--depth) - 1) * 9px);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		opacity: 0;
		transition: opacity 0.1s ease;
	}

	/* Open: the titles show, on a popover's surface. */
	.parasol-toc:hover,
	.parasol-toc:focus-within {
		translate: 0 -50%;
		/* Past the box, so its shadow shows. */
		clip-path: inset(-24px);
		background: var(--popover);
		box-shadow: var(--parasol-elevation-popover-ring);
	}
	.parasol-toc:hover li,
	.parasol-toc:focus-within li {
		translate: 0 calc(-1 * var(--open-offset, 0px));
	}
	.parasol-toc:hover .parasol-toc-label,
	.parasol-toc:focus-within .parasol-toc-label {
		opacity: 1;
		transition: opacity 0.18s ease 0.06s;
	}
	.parasol-toc :global(.parasol-toc-row:focus-visible) {
		background: color-mix(in oklab, var(--foreground) 6%, transparent);
		color: var(--foreground);
	}
	@media (hover: hover) {
		.parasol-toc :global(.parasol-toc-row:hover:not(.current)) {
			background: color-mix(in oklab, var(--foreground) 6%, transparent);
			color: var(--foreground);
		}
	}
	.parasol-toc :global(.parasol-toc-row.current) {
		color: var(--foreground-strong);
	}
	.parasol-toc :global(.parasol-toc-row:focus-visible) {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: -2px;
	}
	@media (prefers-reduced-motion: reduce) {
		.parasol-toc,
		li,
		.parasol-toc-mark,
		.parasol-toc-label {
			transition: none !important;
		}
	}
</style>
