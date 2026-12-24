<!--
  Several DetailFields lists whose labels line up: one label column, as wide as the longest label
  in any of them, so a pane of titled sections ("Address", "Summary") reads as one table. Alone, each
  DetailFields sizes its label column to its own labels.

      <DetailFieldsGroup>
          <DetailFields fields={main} />
          <DetailFields fields={address} title="Address" />
      </DetailFieldsGroup>

  Only DetailFields go directly inside. `gap` is the space between the lists (a CSS length).
  `labelMax` caps the label column (a CSS length, e.g. "8.5rem"): a longer label wraps instead of
  one long name ("Hide from search engines") taking the room from every value. Unset, the column
  is as wide as the longest label, as a single list's is.
-->
<script lang="ts">
	import type { Snippet } from 'svelte'

	let { children, gap, labelMax, class: klass = '' }: {
		/** The DetailFields lists, directly inside. */
		children: Snippet
		/** The space between the lists (a CSS length). */
		gap?: string
		/** The widest the shared label column gets (a CSS length, e.g. "8.5rem"); a longer label wraps. */
		labelMax?: string
		/** Classes added to the group. */
		class?: string
	} = $props()
</script>

<div class="parasol-fields-group {klass}">
	<div class="parasol-fields-group-grid" style:row-gap={gap} style:--parasol-fields-cols={labelMax ? `fit-content(${labelMax}) minmax(0, 1fr)` : undefined}>{@render children()}</div>
</div>

<style>
	/* The container the lists' narrow layout asks about (DetailFields' own, when it stands alone). */
	.parasol-fields-group {
		container: parasol-fields / inline-size;
	}
	.parasol-fields-group-grid {
		display: grid;
		grid-template-columns: var(--parasol-fields-cols, minmax(6rem, max-content) minmax(0, 1fr));
		column-gap: var(--parasol-gap);
	}
	@container parasol-fields (max-width: 24em) {
		.parasol-fields-group-grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
