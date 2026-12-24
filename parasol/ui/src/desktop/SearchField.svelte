<!--
  A search field for a sidebar or a pane's toolbar: a magnifier and a borderless input in a
  subtle outline (no fill; the line darkens on focus, rule 8), one control tall, and a × once it has text (rules 9, 76). `value` is bindable; Esc clears
  it, then lets the key through. `placeholder` names what it searches (rule 43).

    <SearchField bind:value={query} placeholder="Find a state" />

  `collapsible` is for a crowded bar (rule 101): at rest it's just the magnifier, an icon button the
  bar's height; a click (or the app's `/`, through `focus()`) eases it open to a bare field, no box,
  with the caret in it. Empty, it closes again when focus leaves or on Esc. With text it stays open.

    <SearchField collapsible bind:this={search} bind:value={q} placeholder="Find rows" />
-->
<script lang="ts">
	import { tick } from 'svelte'
	import { cubicOut } from 'svelte/easing'
	import ParasolIcon from '../icon.svelte'
	import { shellTooltip } from './shellTooltip.svelte'

	let {
		value = $bindable(''),
		placeholder,
		label,
		disabled = false,
		collapsible = false,
		open = $bindable(false),
		testid,
	}: {
		/** The search text. Bindable; Esc clears it. */
		value?: string
		/** What it searches: "Find a state", never a bare "Search" (rule 43). */
		placeholder: string
		/** Turns off the field. */
		disabled?: boolean
		/** The input's accessible name (default: the placeholder). */
		label?: string
		/** At rest only the magnifier; opens to a bare field (see the header). */
		collapsible?: boolean
		/** Collapsible only: whether the field is open. */
		open?: boolean
		/** Collapsible only: the closed icon button's data-testid. */
		testid?: string
	} = $props()

	let input = $state<HTMLInputElement | null>(null)
	let icon = $state<HTMLButtonElement | null>(null)
	const shown = $derived(!collapsible || open || !!value)

	/** Opens a collapsible field (if closed) and puts the caret in it. */
	export async function focus() {
		open = true
		await tick()
		input?.focus()
	}

	async function close() {
		open = false
		await tick()
		icon?.focus()
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape' || event.isComposing) return
		if (value) {
			event.preventDefault()
			event.stopPropagation()
			value = ''
		} else if (collapsible) {
			event.preventDefault()
			event.stopPropagation()
			close()
		}
	}

	function onfocusout(event: FocusEvent) {
		const to = event.relatedTarget as Node | null
		if (collapsible && !value && !(to && (event.currentTarget as HTMLElement).contains(to))) open = false
	}

	/** Eases the field open from the icon's width to its own. */
	function grow(node: HTMLElement, on: boolean) {
		if (!on) return { duration: 0 }
		const to = node.offsetWidth
		const from = icon?.offsetWidth || node.offsetHeight
		const still = matchMedia('(prefers-reduced-motion: reduce)').matches
		return { duration: still ? 0 : 180, easing: cubicOut, css: (t: number) => `width: ${from + (to - from) * t}px; overflow: hidden` }
	}
</script>

{#if !shown}
	<button type="button" class="parasol-search-icon" bind:this={icon} aria-label={label ?? placeholder} data-testid={testid} {disabled} onclick={focus} {@attach shellTooltip({ text: placeholder })}>
		<ParasolIcon name="lucide:search" class="size-4" />
	</button>
{:else}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<label class={['parasol-search', collapsible && 'bare']} in:grow={collapsible} {onfocusout}>
		<ParasolIcon name="lucide:search" class={collapsible ? 'size-4' : 'size-3.5'} />
		<input type="search" bind:this={input} bind:value {placeholder} {disabled} autocomplete="off" spellcheck="false" aria-label={label ?? placeholder} {onkeydown} />
		{#if value && !disabled}
			<button
				type="button"
				class="parasol-search-clear"
				aria-label="Clear search"
				{@attach shellTooltip({ text: 'Clear', keys: 'esc' })}
				onpointerdown={(e) => e.preventDefault()}
				onclick={() => {
					value = ''
					input?.focus()
				}}
			>
				<ParasolIcon name="lucide:x" class="size-3.5" />
			</button>
		{/if}
	</label>
{/if}

<style>
	.parasol-search {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		/* In a bar, the bar's one control height (rule 101). */
		height: var(--parasol-bar-control-h, var(--parasol-control-h-md));
		padding: 0 0.5rem;
		/* A search field (design rule 8): no fill, a subtle line that darkens on hover, and on focus
		   the line alone turns to the 3:1 focus grey at 2px: no halo, no fill, no colour. */
		border: 1px solid var(--border-subtle);
		/* --parasol-search-radius: a place that shows the field on its own (SettingsDialog) rounds it more. */
		border-radius: var(--parasol-search-radius, var(--parasol-radius-6));
		background: transparent;
		color: var(--subtle-foreground);
		transition: border-color var(--parasol-duration-fast) ease-out;
		@media (hover: hover) {
			&:not(.bare):hover {
				border-color: var(--input-hover);
			}
		}
		/* Opened from the icon: no box, only the magnifier and the caret (rule 101's crowded bar). */
		&.bare {
			width: 100%;
			padding: 0 calc((var(--parasol-bar-control-h, var(--parasol-control-h-md)) - var(--parasol-space-4)) / 2);
			border-color: transparent;
			background: none;
			box-shadow: none;
			color: var(--muted-foreground);
		}
		&:not(.bare):focus-within {
			border-color: var(--input-focus);
			/* The second pixel of the 2px focus line, drawn inside so the text doesn't move. */
			box-shadow: inset 0 0 0 1px var(--input-focus);
		}
	}
	.parasol-search-icon {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: var(--parasol-bar-control-h, var(--parasol-control-h-md));
		height: var(--parasol-bar-control-h, var(--parasol-control-h-md));
		border: 0;
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		background: transparent;
		cursor: pointer;
		@media (hover: hover) {
			&:hover:not(:disabled) {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset-inset);
		}
	}
	.parasol-search-clear {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: var(--parasol-control-h-xs);
		height: var(--parasol-control-h-xs);
		margin-inline-end: -0.25rem;
		border: 0;
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		background: transparent;
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
	}
	input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		padding: 0;
		background: none;
		outline: none;
		font: inherit;
		font-size: var(--parasol-type-body);
		color: var(--foreground);
		&::placeholder {
			color: var(--subtle-foreground);
		}
		&::-webkit-search-cancel-button {
			display: none;
		}
		/* iOS zooms into a field under 16px when it takes focus (rule 76). */
		@media (pointer: coarse) {
			font-size: max(1rem, var(--parasol-type-body));
		}
	}
</style>
