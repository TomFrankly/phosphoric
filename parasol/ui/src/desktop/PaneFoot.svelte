<!--
  A pane's bottom bar: a footer of small buttons (Theme, search, settings) or a status bar (words,
  a timer). It is --parasol-pane-foot-h tall exactly, never a min-height a control can stretch, so the
  bottom bars of panes side by side share one top line (design rule 90). A hairline above it, the
  pane's own background, the controls in a row centred on it (`size="sm"` buttons fit).

    <PaneFoot label="Navigator">
      <ThemeMenu … /> <span class="flex-1"></span> <Button size="icon-sm" …/>
    </PaneFoot>
-->
<script lang="ts">
	import type { Snippet } from 'svelte'

	let {
		label,
		class: className = '',
		children,
	}: {
		/** Names the bar for a screen reader ("Status bar", "Navigator"). */
		label?: string
		/** Classes added to the bar. */
		class?: string
		/** The bar's controls (`size="sm"` buttons fit) or status text, in a row. */
		children: Snippet
	} = $props()
</script>

<footer class="parasol-pane-foot {className}" aria-label={label} data-pane-foot>
	{@render children()}
</footer>

<style>
	.parasol-pane-foot {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		flex: none;
		box-sizing: border-box;
		height: var(--parasol-pane-foot-h, calc(var(--parasol-control-h-sm) + var(--parasol-inset)));
		padding: 0 calc(var(--parasol-inset) / 2);
		box-shadow: inset 0 1px 0 var(--border);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		white-space: nowrap;
		overflow: hidden;
	}
</style>
