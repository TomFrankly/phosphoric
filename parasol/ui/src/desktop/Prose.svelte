<!--
  A paragraph of running text in a detail pane or page (a flavour text, a description, a note):
  a readable measure, the body line-height and one colour role, so no app picks its own. `tone`
  is the text role (rule 2): `default` for the main text, `muted` for supporting text.

    <Prose>It can freely detach its tail to escape danger.</Prose>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'

	let { tone = 'default', children }: {
		/** The text role: `default` for the main text, `muted` for supporting text. Default: 'default'. */
		tone?: 'default' | 'muted'
		/** The paragraph's text. */
		children: Snippet
	} = $props()
</script>

<p class="parasol-prose" data-tone={tone}>{@render children()}</p>

<style>
	.parasol-prose {
		margin: 0;
		max-width: 38rem;
		font-size: var(--parasol-type-body);
		line-height: 1.55;
		color: var(--foreground);
		text-wrap: pretty;
	}
	.parasol-prose[data-tone='muted'] {
		color: var(--muted-foreground);
	}
</style>
