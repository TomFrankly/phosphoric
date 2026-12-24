<!--
  The body of a detail pane that is still loading: two lines of text, a block of label / value
  rows and a block of meter rows, in the layout the loaded body has (rule 12). DetailPanel shows
  it when `loading`; use it directly when the title is already known and only the body is on its
  way (a list row's name shows at once, the rest loads).
-->
<script lang="ts">
	import Skeleton from './Skeleton.svelte'
</script>

<div class="parasol-detail-skeleton" aria-hidden="true">
	<Skeleton lines={2} />
	<div class="parasol-detail-skeleton-group">
		<Skeleton width="4rem" height="0.625rem" />
		{#each { length: 4 }, i (i)}
			<div class="parasol-detail-skeleton-row"><Skeleton width="5rem" /><Skeleton width="{40 + ((i * 17) % 30)}%" /></div>
		{/each}
	</div>
	<div class="parasol-detail-skeleton-group">
		<Skeleton width="4rem" height="0.625rem" />
		{#each { length: 6 }, i (i)}
			<div class="parasol-detail-skeleton-row"><Skeleton width="5rem" /><Skeleton height="0.375rem" /></div>
		{/each}
	</div>
</div>

<style>
	.parasol-detail-skeleton {
		display: flex;
		flex-direction: column;
		margin-top: var(--parasol-inset);
	}
	.parasol-detail-skeleton-group {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin-top: var(--parasol-section-gap);
	}
	.parasol-detail-skeleton-row {
		display: grid;
		grid-template-columns: 6rem 1fr;
		align-items: center;
		gap: var(--parasol-gap);
	}
</style>
