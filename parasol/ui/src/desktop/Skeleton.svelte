<!--
  A loading placeholder: one bar, or `lines` of text with the last one shorter. It pulses
  softly; with reduced motion it holds still.
-->
<script lang="ts">
	let {
		width = '100%',
		height = '0.75rem',
		lines = 1,
		radius = '0.25rem',
		class: className = '',
	}: {
		/** The placeholder's width, a CSS length. Default: '100%'. */
		width?: string
		/** One bar's height, a CSS length. Default: '0.75rem'. */
		height?: string
		/** How many bars, as lines of text; the last one is shorter. Default: 1. */
		lines?: number
		/** Each bar's corner radius, a CSS length. Default: '0.25rem'. */
		radius?: string
		/** Classes added to the placeholder's root element. */
		class?: string
	} = $props()
</script>

{#if lines > 1}
	<span class="parasol-skeleton-lines {className}" aria-hidden="true" style:width>
		{#each { length: lines }, i (i)}
			<span class="parasol-skeleton" style:height style:border-radius={radius} style:width={i === lines - 1 ? '60%' : '100%'}></span>
		{/each}
	</span>
{:else}
	<span class="parasol-skeleton {className}" aria-hidden="true" style:width style:height style:border-radius={radius}></span>
{/if}

<style>
	.parasol-skeleton {
		display: block;
		background: var(--muted);
		animation: parasol-skeleton-pulse 1.6s var(--parasol-ease-standard) infinite;
	}
	.parasol-skeleton-lines {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	@keyframes parasol-skeleton-pulse {
		50% {
			opacity: 0.5;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.parasol-skeleton {
			animation: none;
		}
	}
	/* And for the app's Disable animations (rule 74, @parasolui/ui/motion). */
	:global(:root[data-parasol-motion='reduced']) .parasol-skeleton {
		animation: none;
	}
</style>
