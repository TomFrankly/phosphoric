<!--
  An ActionBar over selected text: select text inside `within` and, once the selection settles (the
  mouse is up, then 200ms), a bar of actions shows centred above it (below it near the top of the
  window). It follows the selection as it changes and as the page scrolls, and hides when the
  selection goes or leaves `within`. Escape or running an action dismisses it until the selection
  changes. Pressing a button keeps the selection. For read-only text (a message, an article); a
  page editor has its own format bar.

    <div bind:this={thread}>…</div>
    <SelectionBar within={thread} label="Selected text" actions={(s) => [{ id: 'ask', label: 'Send to assistant', icon: 'lucide:sparkles', run: () => send(s.text) }]} />

  `actions` gets the selection (`text`, trimmed, and its `range`, to find where it came from), so
  an action can be bound to it; return [] to show nothing for this one. The bar is portaled to the
  app's floating layer.
-->
<script lang="ts" module>
	/** What is selected: its text (trimmed) and its range. */
	export type SelectedText = { text: string; range: Range }
</script>

<script lang="ts">
	import { Portal } from 'bits-ui'
	import { parasolPortalTo } from '../../portal'
	import ActionBar, { type BarAction } from './action-bar.svelte'

	let {
		within,
		label,
		actions,
		delay = 200,
		'data-testid': testid = 'selection-bar',
	}: {
		/** The text it works in: a selection must sit wholly inside it. */
		within: HTMLElement | null | undefined
		/** The toolbar's name: "Selected text". */
		label: string
		/** The bar's actions for this selection; [] shows no bar. */
		actions: (selection: SelectedText) => BarAction[]
		/** How long after the selection settles the bar shows (ms). */
		delay?: number
		/** The bar's test id. Default: 'selection-bar'. */
		'data-testid'?: string
	} = $props()

	const to = parasolPortalTo(() => undefined)

	type Shown = SelectedText & { x: number; y: number; below: boolean; list: BarAction[] }
	let shown = $state<Shown | null>(null)
	let bar = $state<HTMLElement>()

	/** The selection inside `within`, if there is one. */
	function selected(): SelectedText | null {
		const sel = document.getSelection()
		if (!within || !sel || sel.isCollapsed || !sel.rangeCount) return null
		const range = sel.getRangeAt(0)
		if (!within.contains(range.commonAncestorContainer)) return null
		const text = sel.toString().trim()
		return text ? { text, range } : null
	}
	/** Where a selection's bar goes: above its middle, or below it when it is near the window's top. */
	function spot(range: Range) {
		const r = typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null
		if (!r) return { x: 0, y: 0, below: false }
		const below = r.top < 48
		return { x: r.left + r.width / 2, y: below ? r.bottom + 6 : r.top - 6, below }
	}
	/** A selection dismissed with Escape or an action: no bar until it changes. */
	let quiet: string | null = null
	const keyOf = (s: SelectedText) => `${s.text}\u0000${s.range.startOffset}:${s.range.endOffset}`

	function show(): void {
		const s = selected()
		if (!s || keyOf(s) === quiet) {
			shown = null
			return
		}
		const list = actions(s)
		shown = list.length ? { ...s, ...spot(s.range), list } : null
	}

	let down = false
	let timer: ReturnType<typeof setTimeout> | undefined
	function settle() {
		clearTimeout(timer)
		const s = selected()
		if (!s) {
			quiet = null
			shown = null
			return
		}
		if (down) return
		// Once it shows it follows the selection at once; the first time it waits for the selection to settle.
		if (shown) show()
		else timer = setTimeout(show, delay)
	}

	$effect(() => {
		const doc = document
		const onDown = (e: PointerEvent) => {
			if (bar?.contains(e.target as Node)) return
			down = true
		}
		const onUp = () => {
			down = false
			settle()
		}
		const onKey = (e: KeyboardEvent) => {
			if (e.key !== 'Escape' || !shown) return
			quiet = keyOf(shown)
			shown = null
		}
		const onMove = () => {
			if (shown) shown = { ...shown, ...spot(shown.range) }
		}
		doc.addEventListener('selectionchange', settle)
		doc.addEventListener('pointerdown', onDown, true)
		doc.addEventListener('pointerup', onUp, true)
		doc.addEventListener('keydown', onKey)
		window.addEventListener('scroll', onMove, true)
		window.addEventListener('resize', onMove)
		return () => {
			clearTimeout(timer)
			doc.removeEventListener('selectionchange', settle)
			doc.removeEventListener('pointerdown', onDown, true)
			doc.removeEventListener('pointerup', onUp, true)
			doc.removeEventListener('keydown', onKey)
			window.removeEventListener('scroll', onMove, true)
			window.removeEventListener('resize', onMove)
		}
	})

	/** The actions, each dismissing the bar once it has run. */
	const bound = $derived(
		(shown?.list ?? []).map((a) => ({
			...a,
			run: () => {
				const was = shown
				a.run()
				if (was) quiet = keyOf(was)
				shown = null
			},
		})),
	)
</script>

{#if shown}
	<Portal to={to()}>
		<!-- A button pressed here keeps the selection: the bar never takes it. -->
		<div
			bind:this={bar}
			class="parasol-selection-bar"
			class:below={shown.below}
			style:left="{shown.x}px"
			style:top="{shown.y}px"
			role="presentation"
			onpointerdown={(e) => e.preventDefault()}>
			<ActionBar {label} place="float" fullFrom={0} actions={bound} data-testid={testid} />
		</div>
	</Portal>
{/if}

<style>
	.parasol-selection-bar {
		position: fixed;
		z-index: 50;
		transform: translate(-50%, -100%);
	}
	.parasol-selection-bar.below {
		transform: translate(-50%, 0);
	}
	@media print {
		.parasol-selection-bar {
			display: none;
		}
	}
</style>
