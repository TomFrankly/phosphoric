<!--
  @component
  A find (and replace) bar, for any text an app shows: a page, a long list whose rows aren't all
  drawn (so the browser's ⌘F can't find them), a transcript. The bar is only the controls; the app
  finds the matches and says how many there are (`total`) and which one is current (`current`, from
  1), and places the bar where it belongs (a corner of the pane, floating or in a bar).

  A row to find (Show Replace when `replace`, the field, Match Case, the count, Previous, Next,
  Close) over a row to replace (the field, Replace, Replace All). Typing calls `onsearch` 80 ms
  after the last key (Match Case at once); Enter and ⇧Enter step; ⌘G and ⇧⌘G step from anywhere in
  the window while it shows (unless something took the key first); Enter in the replace field
  replaces, ⌘Enter replaces all; Escape or Close calls `onclose`. ⌘F in the bar selects the field's
  text. Pressing the bar's buttons leaves the focus where it was.

  Ported from @parasolui/editor's FindBar, which now draws this.
-->
<script lang="ts">
	import { onDestroy, tick } from 'svelte'
	import type { HTMLAttributes } from 'svelte/elements'
	import ParasolIcon from '../../icon.svelte'
	import { Button } from '../button'
	import { Input } from '../input'
	import { Toggle } from '../toggle'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { cn } from '../../utils.js'

	type Props = Omit<HTMLAttributes<HTMLDivElement>, 'onclose'> & {
		/** What to find. */
		query?: string
		/** Match Case. */
		caseSensitive?: boolean
		/** How many matches there are. */
		total?: number
		/** Which match is current, from 1 (0 for none). */
		current?: number
		/** Offer Replace and Replace All (the Show Replace toggle). */
		replace?: boolean
		/** The replace row is open. */
		replacing?: boolean
		/** What to replace a match with. */
		replacement?: string
		/** Find `query` (80 ms after the last key, or at once). */
		onsearch?: (query: string, caseSensitive: boolean) => void
		/** Go to the next (1) or previous (-1) match. */
		onstep?: (dir: 1 | -1) => void
		/** Replace the current match with `replacement` (and go on to the next). */
		onreplace?: (replacement: string) => void
		/** Replace every match. */
		onreplaceall?: (replacement: string) => void
		/** Escape or Close. */
		onclose?: () => void
		/** The bar's element. */
		ref?: HTMLDivElement | null
		/** The find field. */
		field?: HTMLInputElement | null
	}

	let {
		query = $bindable(''),
		caseSensitive = $bindable(false),
		total = 0,
		current = 0,
		replace = false,
		replacing = $bindable(false),
		replacement = $bindable(''),
		onsearch,
		onstep,
		onreplace,
		onreplaceall,
		onclose,
		ref = $bindable(null),
		field = $bindable(null),
		class: className,
		...rest
	}: Props = $props()

	/** How long after the last key the search runs. */
	const TYPING_MS = 80

	let replaceField = $state<HTMLInputElement | null>(null)
	let timer: ReturnType<typeof setTimeout> | undefined

	const mod = (e: KeyboardEvent) => (e.metaKey || e.ctrlKey) && !e.altKey

	/** Runs the search now (a typed query that hasn't been searched yet, or a new Match Case). */
	export function search() {
		clearTimeout(timer)
		timer = undefined
		onsearch?.(query, caseSensitive)
	}
	/** Puts the caret in the find field with its text selected. */
	export async function focus() {
		await tick()
		field?.focus()
		field?.select()
	}

	function typed() {
		clearTimeout(timer)
		timer = setTimeout(search, TYPING_MS)
	}
	function step(dir: 1 | -1) {
		// Typed but not yet searched: the search lands on the first match; that is the step.
		if (timer) return search()
		onstep?.(dir)
	}
	function replaceOne() {
		if (timer) search()
		onreplace?.(replacement)
	}
	function replaceEvery() {
		if (timer) search()
		onreplaceall?.(replacement)
	}
	async function toggleReplace() {
		replacing = !replacing
		await tick()
		if (replacing) replaceField?.focus()
		else field?.focus()
	}

	function barKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && !e.isComposing) {
			e.preventDefault()
			e.stopPropagation()
			clearTimeout(timer)
			timer = undefined
			onclose?.()
		} else if (mod(e) && e.key.toLowerCase() === 'f') {
			e.preventDefault()
			e.stopPropagation()
			void focus()
		}
	}
	function findKey(e: KeyboardEvent) {
		if (e.key !== 'Enter' || e.isComposing) return
		e.preventDefault()
		step(e.shiftKey ? -1 : 1)
	}
	function replaceKey(e: KeyboardEvent) {
		if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return
		e.preventDefault()
		if (mod(e)) replaceEvery()
		else replaceOne()
	}
	/** ⌘G and ⇧⌘G while the bar shows, wherever the focus is, unless something took the key first. */
	function windowKey(e: KeyboardEvent) {
		if (e.defaultPrevented || !mod(e) || e.key.toLowerCase() !== 'g') return
		e.preventDefault()
		step(e.shiftKey ? -1 : 1)
	}
	/** A press on a button leaves the focus where it is (the field, or the page). */
	const keepFocus = (e: MouseEvent) => {
		if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
	}

	onDestroy(() => clearTimeout(timer))

	const count = $derived(query ? (total ? `${current} of ${total}` : 'No results') : '')
</script>

<svelte:window onkeydown={windowKey} />

<!-- Escape and ⌘F from either field or any button reach the bar's own handler. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	bind:this={ref}
	class={cn('parasol-find-bar flex w-80 max-w-full flex-col gap-0.5 rounded-md border border-parasol-menu-border bg-parasol-menu-bg p-0.5 text-foreground', className)}
	role="search"
	aria-label={replace ? 'Find and Replace' : 'Find'}
	onkeydown={barKey}
	onmousedown={keepFocus}
	data-testid="find-bar"
	{...rest}
>
	<div class="flex items-center gap-0.5">
		{#if replace}
			<Button
				variant="ghost"
				size="icon-xs"
				class="text-muted-foreground"
				aria-label={replacing ? 'Hide Replace' : 'Show Replace'}
				aria-expanded={replacing}
				onclick={toggleReplace}
				data-testid="find-toggle-replace"
				{@attach shellTooltip({ text: replacing ? 'Hide Replace' : 'Show Replace' })}
			>
				<ParasolIcon name="lucide:chevron-right" class="transition-transform {replacing ? 'rotate-90' : ''}" />
			</Button>
		{/if}
		<!-- clear-ok: a find bar; Escape closes the bar, as TextEdit's and VS Code's do. -->
		<!-- field-ok: the find bar's own control height, 24 like its toggles and buttons (rule 101), as VS Code's find widget. -->
		<Input bind:ref={field} bind:value={query} class="h-6 min-w-0 flex-1 px-1.5 text-label" placeholder="Find" aria-label="Find" spellcheck="false" autocomplete="off" oninput={typed} onkeydown={findKey} data-testid="find-input" />
		<Toggle size="sm" class="h-6 min-w-6 px-0 text-muted-foreground" bind:pressed={() => caseSensitive, (v) => ((caseSensitive = v), search())} aria-label="Match Case" data-testid="find-case" {@attach shellTooltip({ text: 'Match Case' })}>
			<ParasolIcon name="lucide:case-sensitive" />
		</Toggle>
		<span class="min-w-16 px-1 text-center text-label tabular-nums {query && !total ? 'text-destructive' : 'text-muted-foreground'}" aria-live="polite" data-testid="find-count">{count}</span>
		<Button variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label="Previous Match" disabled={!total} onclick={() => step(-1)} data-testid="find-prev" {@attach shellTooltip({ text: 'Previous Match', keys: '⇧⌘G' })}>
			<ParasolIcon name="lucide:arrow-up" />
		</Button>
		<Button variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label="Next Match" disabled={!total} onclick={() => step(1)} data-testid="find-next" {@attach shellTooltip({ text: 'Next Match', keys: '⌘G' })}>
			<ParasolIcon name="lucide:arrow-down" />
		</Button>
		<Button variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label="Close" onclick={() => { clearTimeout(timer); timer = undefined; onclose?.() }} data-testid="find-close" {@attach shellTooltip({ text: 'Close', keys: 'Esc' })}>
			<ParasolIcon name="lucide:x" />
		</Button>
	</div>
	{#if replace && replacing}
		<div class="flex items-center gap-0.5">
			<span class="size-6 shrink-0" aria-hidden="true"></span>
			<!-- field-ok: the find bar's own control height (rule 101). -->
			<Input bind:ref={replaceField} bind:value={replacement} class="h-6 min-w-0 flex-1 px-1.5 text-label" placeholder="Replace" aria-label="Replace With" spellcheck="false" autocomplete="off" onkeydown={replaceKey} data-testid="replace-input" />
			<Button variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label="Replace" disabled={!total} onclick={replaceOne} data-testid="replace-one" {@attach shellTooltip({ text: 'Replace', keys: '↵' })}>
				<ParasolIcon name="lucide:replace" />
			</Button>
			<Button variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label="Replace All" disabled={!total} onclick={replaceEvery} data-testid="replace-all" {@attach shellTooltip({ text: 'Replace All', keys: '⌘↵' })}>
				<ParasolIcon name="lucide:replace-all" />
			</Button>
		</div>
	{/if}
</div>

<style>
	.parasol-find-bar {
		box-shadow: var(--parasol-elevation-popover);
	}
</style>
