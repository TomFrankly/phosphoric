<!--
  How full the model's context window is: a
  small ring in the composer's tools line that fills as the chat grows (no number beside it), and a
  popover with the label, the count against the window, the percent and a bar. Green while there's plenty of room, yellow from 60%, red from 85% (usageHue),
  and the numbers always beside the colour. The app gives the count: the tokens the last request
  used, or an estimate (`estimateTokens`).

    <ChatContextMeter used={usage.tokens} limit={1_000_000} />
-->
<script lang="ts" module>
	/** About how many tokens a text is: four characters each (the usual rule of thumb). */
	export const estimateTokens = (text: string) => Math.ceil(text.length / 4)

	/** 1234 → "1.2k", 200000 → "200k", 1000000 → "1M". */
	export function formatTokens(n: number): string {
		if (n < 1000) return String(n)
		if (n < 10_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`
		if (n < 1_000_000) return `${Math.round(n / 1000)}k`
		return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
	}
</script>

<script lang="ts">
	import * as Popover from '../components/popover'
	import { Meter, usageHue } from '../components/meter'
	import { Button } from '../components/button'
	import { shellTooltip } from '../desktop/shellTooltip.svelte'

	let {
		used,
		limit,
		label = 'Context',
		approximate = false,
		class: cls = '',
	}: {
		/** Tokens in the context now. */
		used: number
		/** The model's context window, in tokens. */
		limit: number
		/** What the meter measures, shown in its tooltip and popover. Default: 'Context'. */
		label?: string
		/** The count is an estimate: it reads "About …". */
		approximate?: boolean
		/** Classes added to the ring's button. */
		class?: string
	} = $props()

	const share = $derived(Math.max(0, Math.min(1, used / (limit || 1))))
	const hue = $derived(usageHue(used, limit))
	const percent = $derived(share > 0 && share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`)
	const count = $derived(`${approximate ? '~' : ''}${formatTokens(used)} / ${formatTokens(limit)}`)
	const spoken = $derived(`${approximate ? 'About ' : ''}${formatTokens(used)} of ${formatTokens(limit)} tokens`)
	// The ring: a circle of radius 5.5, its stroke dashed to the share.
	const R = 5.5
	const LEN = 2 * Math.PI * R
</script>

<Popover.Root>
	<Popover.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				variant="ghost"
				size="icon-sm"
				class="shrink-0 text-muted-foreground {cls}"
				aria-label="{label}: {percent} used"
				data-chat-context-meter={hue}
				{@attach shellTooltip(`${label}: ${percent} used`)}>
				<svg
					class="size-4"
					viewBox="0 0 14 14"
					aria-hidden="true">
					<circle
						cx="7"
						cy="7"
						r={R}
						fill="none"
						stroke="currentColor"
						stroke-opacity="0.25"
						stroke-width="2" />
					<circle
						cx="7"
						cy="7"
						r={R}
						fill="none"
						stroke="var(--parasol-hue-{hue})"
						stroke-width="2"
						stroke-linecap="round"
						stroke-dasharray="{Math.max(share * LEN, share > 0 ? 1 : 0)} {LEN}"
						transform="rotate(-90 7 7)" />
				</svg>
			</Button>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content
		side="top"
		align="start"
		sideOffset={8}
		class="chat-meter-card w-72 gap-2 p-3"
		data-chat-context-card="">
		<div class="flex items-baseline justify-between gap-3 text-label">
			<span class="text-foreground">{label}</span>
			<span class="text-muted-foreground tabular-nums">{count}<span aria-hidden="true">{' · '}</span>{percent}</span>
		</div>
		<Meter
			value={used}
			max={limit}
			{label}
			{hue}
			valueText="{spoken}, {percent}" />
	</Popover.Content>
</Popover.Root>

<style>
	/* The bar under the row: full width at its own height (a Meter flexes along a row, and in this
	   column that would squash it to nothing), on the border's colour, since the popover's face is
	   the Meter's usual track colour. */
	:global(.chat-meter-card .parasol-meter) {
		flex: none;
		background: var(--border);
	}
</style>
