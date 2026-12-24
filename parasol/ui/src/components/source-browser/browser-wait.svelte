<!--
  A picker in a popover (the icon picker, the picture picker, the theme picker) while its code is on
  its way (`code`, a loadLater): its search field and grid at their place in the popover, so
  nothing moves when it arrives. What's typed meanwhile is kept (`typed`, with its caret in `caret`,
  for the picker's own search); while an input method is composing (`composing`) the owner keeps
  the wait drawn, so the composition isn't cut off. The grid's tiles show only once the wait has
  lasted `delay` (the spinner timing), and if the code doesn't load it says so, with Try again.
-->
<script lang="ts">
	import type { LoadLater } from '../../load-later.svelte'
	import { Button } from '../button'
	import ParasolIcon from '../../icon.svelte'
	import Skeleton from '../../desktop/Skeleton.svelte'
	import { BUSY_DELAY_MS, useDelayedBusy } from '../../delayed-busy.svelte'
	import type { WaitCaret } from './hand-over'

	let {
		code,
		typed = $bindable(''),
		label,
		search = true,
		caret = $bindable(null),
		composing = $bindable(false),
		delay = BUSY_DELAY_MS,
		'data-testid': testid = 'picker-wait',
	}: {
		/** The picker's code. */
		code: LoadLater<unknown>
		/** What's typed before the picker arrives. */
		typed?: string
		/** What's picked ("Icon", "Cover"): the search's name. */
		label: string
		/** Whether the picker opens on its search. Without it only the wait or the failure shows (the theme picker's Look page). */
		search?: boolean
		/** Where the search's caret was as the wait went (for handOver). */
		caret?: WaitCaret | null
		/** An input method is composing in the search: the owner keeps the wait drawn until it ends. */
		composing?: boolean
		/** ms before the grid's tiles show; 0 when the owner already waited before opening. */
		delay?: number
		'data-testid'?: string
	} = $props()

	let input = $state<HTMLInputElement>()
	// svelte-ignore state_referenced_locally
	const busy = useDelayedBusy(() => !code.error, { delay })
	/** As the search goes (the picker arrived), where its caret was; a composition it had is over. */
	const keepCaret = (field: HTMLInputElement) => () => {
		caret = [field.selectionStart ?? field.value.length, field.selectionEnd ?? field.value.length, field.selectionDirection ?? 'none']
		composing = false
	}
	$effect(() => code.preload())
</script>

<div class="parasol-picker-wait" aria-busy={!code.error} data-testid={testid}>
	{#if search}
		<label class="parasol-picker-wait-field">
			<ParasolIcon name="lucide:search" class="size-3.5 shrink-0 text-muted-foreground" />
			<!-- focus-ok: the field's own border shows focus (the label's focus-within), as the picker's search -->
			<!-- svelte-ignore a11y_autofocus -->
			<input bind:this={input} type="search" autocomplete="off" spellcheck="false" placeholder="Search {label.toLowerCase()}s" bind:value={typed} autofocus oncompositionstart={() => (composing = true)} oncompositionend={() => (composing = false)} {@attach keepCaret} data-testid="{testid}-search" />
			{#if typed}
				<button type="button" class="parasol-picker-wait-clear parasol-focus" aria-label="Clear the search" onclick={() => ((typed = ''), input?.focus())}><ParasolIcon name="lucide:x" class="size-3.5" /></button>
			{/if}
		</label>
	{/if}
	{#if code.error}
		<div class="parasol-picker-wait-failed" role="alert">
			<p>{code.name} didn't load.</p>
			<Button variant="outline" size="sm" onclick={() => void code.load()} disabled={code.loading} data-testid="{testid}-retry">Try again</Button>
		</div>
	{:else if busy.current}
		<div class="parasol-picker-wait-grid" aria-hidden="true">
			{#each { length: 24 }, i (i)}<Skeleton width="2rem" height="2rem" />{/each}
		</div>
	{/if}
</div>

<style>
	.parasol-picker-wait {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-3);
		height: 100%;
		padding: var(--parasol-space-2);
	}
	/* The picker's search field (source-grid's .parasol-source-field), so it doesn't move when the picker arrives. */
	.parasol-picker-wait-field {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		height: 2rem;
		padding: 0 var(--parasol-space-2);
		border: 1px solid var(--border-subtle);
		border-radius: var(--parasol-radius-6);
		&:focus-within {
			border-color: var(--input-focus);
			box-shadow: inset 0 0 0 1px var(--input-focus);
		}
		input {
			flex: 1;
			min-width: 0;
			background: transparent;
			outline: none;
			font-size: var(--parasol-type-body);
			&::placeholder {
				color: var(--muted-foreground);
			}
		}
	}
	/* The picker's clear button (source-grid's .parasol-source-clear). */
	.parasol-picker-wait-clear {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		margin-inline-end: calc(-1 * var(--parasol-space-1));
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		@media (hover: hover) {
			&:hover {
				color: var(--foreground);
				background: var(--parasol-tint-hover);
			}
		}
	}
	.parasol-picker-wait-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, 2rem);
		gap: var(--parasol-space-2);
	}
	.parasol-picker-wait-failed {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--parasol-space-2);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
	}
</style>
