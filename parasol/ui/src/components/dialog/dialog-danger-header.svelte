<!--
  Parasol UI: the header of a danger confirm: a warning icon beside the title and what
  goes. Dialog.Danger uses it, and so does a host's own confirm() for a danger confirm that
  can't be undone (ConfirmDialogBody), so both read the same.
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import Header from './dialog-header.svelte'
	import Title from './dialog-title.svelte'
	import Description from './dialog-description.svelte'

	let { title, description }: {
		/** The heading beside the warning icon. */
		title?: string
		/** A line under the heading. */
		description?: string
	} = $props()
</script>

<Header class="parasol-danger-header">
	<span
		class="parasol-danger-icon"
		aria-hidden="true"
		><ParasolIcon name="lucide:triangle-alert" /></span>
	<div class="parasol-danger-heading">
		{#if title}<Title>{title}</Title>{/if}
		{#if description}<Description>{description}</Description>{/if}
	</div>
</Header>

<style>
	:global(.parasol-danger-header[data-slot='dialog-header']) {
		flex-direction: row;
		align-items: flex-start;
		gap: 0.625rem;
		padding-inline-end: var(--parasol-modal-padding);
	}
	.parasol-danger-icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--destructive) 12%, transparent);
		color: var(--destructive);
	}
	.parasol-danger-icon :global(svg) {
		width: 0.9375rem;
		height: 0.9375rem;
	}
	.parasol-danger-heading {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		min-width: 0;
		padding-top: 0.25rem;
	}
</style>
