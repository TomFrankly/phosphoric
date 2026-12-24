<!--
  A status in a table cell or a header: a dot and a word on a tint of the status colour.
  Each tone's text is its own token (--color-parasol-status-*), solved on this pill (12% of itself)
  on the page and on a hovered or selected row, so it keeps 4.5:1 (7:1 in High Contrast) in every
  theme (design rule 72; STATUS_TINT in packages/tokens/build/theme/textOnFill.ts, which a test
  keeps equal to the 12% below).
  Not colour alone (flourish 46): each tone's dot is its own shape (STATUS_SHAPE), so ok and error
  still read apart for someone who can't tell red from green, or under forced colours.
-->
<script lang="ts" module>
	export type StatusTone = 'ok' | 'warn' | 'error' | 'info' | 'neutral'
	/** The dot's shape per tone: a dot for ok, a triangle for a warning, a diamond for an error, a ring for info, a dash for neutral. */
	export const STATUS_SHAPE = { ok: 'dot', warn: 'triangle', error: 'diamond', info: 'ring', neutral: 'dash' } as const satisfies Record<StatusTone, string>
</script>

<script lang="ts">
	import type { Snippet } from 'svelte'

	let { tone = 'neutral', label, children, dot = true }: {
		/** The status: 'ok', 'warn', 'error', 'info' or 'neutral', each with its own color and dot shape. Default: 'neutral'. */
		tone?: StatusTone
		/** The word shown. */
		label?: string
		/** Content shown in place of `label`. */
		children?: Snippet
		/** Shows the tone's dot before the word. Default: true. */
		dot?: boolean
	} = $props()
</script>

<span class="parasol-status" data-tone={tone}>
	{#if dot}<span class="parasol-status-dot" data-shape={STATUS_SHAPE[tone] ?? 'dot'} aria-hidden="true"></span>{/if}
	{#if children}{@render children()}{:else}{label}{/if}
</span>

<style>
	.parasol-status {
		--tone: var(--color-parasol-status-neutral);
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		height: var(--parasol-control-h-xs);
		padding: 0 0.5rem;
		border-radius: var(--parasol-radius-full);
		background: color-mix(in oklab, var(--tone) 12%, transparent);
		color: var(--tone);
		font-size: var(--parasol-type-caption);
		font-weight: 500;
		line-height: 1;
		white-space: nowrap;
	}
	.parasol-status[data-tone='ok'] {
		--tone: var(--color-parasol-status-ok);
	}
	.parasol-status[data-tone='warn'] {
		--tone: var(--color-parasol-status-warn);
	}
	.parasol-status[data-tone='error'] {
		--tone: var(--color-parasol-status-error);
	}
	.parasol-status[data-tone='info'] {
		--tone: var(--color-parasol-status-info);
	}
	.parasol-status[data-tone='neutral'] {
		background: var(--muted);
	}
	/* An 8px box (one pixel past today's 6px dot on each side, taken back by the margin) that each
	   shape is cut from. forced-color-adjust keeps its fill: forced colours would paint it Canvas. */
	.parasol-status-dot {
		width: 8px;
		height: 8px;
		margin-inline: -1px;
		background: currentColor;
		flex: none;
		forced-color-adjust: none;
	}
	.parasol-status-dot[data-shape='dot'] {
		clip-path: circle(3px);
	}
	.parasol-status-dot[data-shape='triangle'] {
		clip-path: polygon(50% 0, 100% 90%, 0 90%);
	}
	.parasol-status-dot[data-shape='diamond'] {
		clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%);
	}
	.parasol-status-dot[data-shape='ring'] {
		mask: radial-gradient(circle, transparent 1.5px, #000 1.75px 3px, transparent 3.25px);
	}
	.parasol-status-dot[data-shape='dash'] {
		clip-path: inset(3px 1px round 1px);
	}
</style>
