<!--
  A preview card for what a value points at (flourish 57, hover peek): rest the pointer on a
  linked row or a mention for half a second (PEEK_DELAY_MS) and a card shows what it is, without
  opening it. A pointer passing over shows nothing (hoverIntent: only a real move that stays). The
  card stays while the pointer moves onto it and goes when the pointer leaves both, on Esc, or when
  the value is pressed. It never takes the focus, so the keyboard stays where it was.

    <HoverPeek>
      <RefChip label="Launch plan" onopen={…} />
      {#snippet peek()}<strong>Launch plan</strong> · Project, 4 tasks{/snippet}
    </HoverPeek>
-->
<script lang="ts" module>
	/** How long the pointer rests on a value before its peek shows (ms). */
	export const PEEK_DELAY_MS = 500
	/** How long the card waits for the pointer to cross from the value onto it (ms). */
	export const PEEK_LEAVE_MS = 150
</script>

<script lang="ts">
	import type { Snippet } from 'svelte'
	import * as Popover from '../popover'
	import { hoverIntent } from '../../hover-intent'

	let {
		children,
		peek,
		delay = PEEK_DELAY_MS,
	}: {
		/** The value: a RefChip, a mention. */
		children: Snippet
		/** What the card shows. */
		peek: Snippet
		/** How long the pointer rests before it shows (ms). */
		delay?: number
	} = $props()

	let open = $state(false)
	/**
	 * The card's popover is made the first time the pointer rests here, not with the value: a page
	 * can draw thousands of refs (an artist with a thousand artworks), and a popover per value
	 * cost more than the values themselves. Once made it stays, so it closes with its animation.
	 */
	let made = $state(false)
	let anchor = $state<HTMLElement | null>(null)
	let closing: ReturnType<typeof setTimeout> | undefined

	const stay = () => clearTimeout(closing)
	const leave = () => {
		stay()
		closing = setTimeout(() => (open = false), PEEK_LEAVE_MS)
	}
	const intent = $derived(
		hoverIntent({
			delay,
			onenter: (node) => {
				stay()
				anchor = (node.firstElementChild as HTMLElement | null) ?? node
				made = true
				open = true
			},
			onleave: leave,
		}),
	)
	$effect(() => stay)
</script>

<!-- display: contents, so the value lays out as if unwrapped; the card is placed by the value itself.
     The press (caught on the way down, as a RefChip stops it) only closes the card. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<span class="parasol-peek-anchor" {@attach intent} onpointerdowncapture={() => (stay(), (open = false))}>{@render children()}</span>
{#if made}
<Popover.Root bind:open>
	<Popover.Content
		customAnchor={anchor}
		side="bottom"
		align="start"
		trapFocus={false}
		onOpenAutoFocus={(e) => e.preventDefault()}
		onCloseAutoFocus={(e) => e.preventDefault()}
		role="tooltip"
		class="w-64 gap-1.5"
		data-slot="hover-peek"
		onpointerenter={stay}
		onpointerleave={leave}
	>
		{@render peek()}
	</Popover.Content>
</Popover.Root>
{/if}

<style>
	.parasol-peek-anchor {
		display: contents;
	}
</style>
