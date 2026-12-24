<!--
  A CommandStack's history (flourish 114): what was done, oldest at the top as in Photoshop's
  History panel, each with its time; the latest one done is marked as where you are now, and
  what has been undone sits after it, dimmed, until something new is done. Click a row to go back
  (or forward) to just after it; Start undoes everything. Hovering a row (or focusing it) dims the
  rows that going there would undo, so you see what you'd lose before you click.

    <HistoryPanel stack={history} />

  `newestFirst` turns it over (most recent at the top, Start at the bottom), as Google Docs' and
  Figma's version lists read.
-->
<script lang="ts">
	import type { CommandStack, Done } from '../command-stack.svelte'

	let { stack, label = 'History', newestFirst = false }: {
		/** The CommandStack whose history it lists. */
		stack: CommandStack
		/** The list's accessible name. Default: 'History'. */
		label?: string
		/** The most recent entry at the top, Start at the bottom. Default: false (oldest at the top). */
		newestFirst?: boolean
	} = $props()

	/** Every entry in order: done, then undone (the next to redo first). */
	const rows = $derived([...stack.past, ...[...stack.future].reverse()])
	const now = $derived(stack.past.length)
	/** The row the pointer or focus is on (its place, 0 for Start): rows after it would be undone. */
	let aim = $state<number | null>(null)
	const time = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
	const go = (d: Done | null) => stack.jumpTo(d?.id ?? null)
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<ol class="parasol-history" aria-label={label} onpointerleave={() => (aim = null)} onfocusout={() => (aim = null)}>
	{#if newestFirst}
		{#each rows.map((d, i) => [d, i + 1] as const).reverse() as [d, place] (d.id)}
			{@render row(d, place)}
		{/each}
		{@render row(null, 0)}
	{:else}
		{@render row(null, 0)}
		{#each rows as d, i (d.id)}
			{@render row(d, i + 1)}
		{/each}
	{/if}
</ol>

{#snippet row(d: Done | null, place: number)}
	<li>
		<button
			type="button"
			class="parasol-history-row"
			aria-current={place === now ? 'step' : undefined}
			data-undone={place > now || undefined}
			data-would-undo={(aim !== null && place > aim && place <= now) || undefined}
			onpointerenter={() => (aim = place)}
			onfocus={() => (aim = place)}
			onclick={() => go(d)}>
			<span class="parasol-history-label">{d ? d.label : 'Start'}</span>
			{#if d}<time class="parasol-history-time" datetime={new Date(d.at).toISOString()}>{time(d.at)}</time>{/if}
		</button>
	</li>
{/snippet}

<style>
	.parasol-history {
		display: flex;
		flex-direction: column;
		gap: 1px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.parasol-history-row {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-3);
		width: 100%;
		height: var(--parasol-row-h);
		padding: 0 var(--parasol-space-2);
		border: 0;
		border-radius: var(--parasol-radius-6);
		background: transparent;
		color: var(--foreground);
		font: inherit;
		font-size: var(--parasol-type-body);
		text-align: start;
		@media (hover: hover) {
			&:hover:not([aria-current]) {
				background: var(--parasol-tint-hover);
			}
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: -2px;
		}
		&[aria-current] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
		/* Undone, or what going to the aimed row would undo. */
		&[data-undone],
		&[data-would-undo] {
			color: var(--subtle-foreground);
		}
		&[data-would-undo] .parasol-history-label {
			text-decoration: line-through;
		}
	}
	.parasol-history-label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.parasol-history-time {
		flex: none;
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
</style>
