<!--
  The top of a page or pane: an optional leading control (back, an icon), the title with
  any badges beside it, a line under it, and the actions at the end.

  To rename the title in place, as Notion does, pass `heading` with an InlineEdit (look="quiet"):
  the text stays where it is and a click puts the caret in it.

  The actions fit themselves (rule 58): they measure the whole header with fitBar and step down
  instead of wrapping or clipping, so the title keeps its full width while the actions have a
  smaller form (Front's and Gorgias's headers): the kit parts in the actions step on their own,
  BarButton and SegmentedControl going to their `short` labels, then icons only (labels move to
  tooltips), then the switcher becomes a menu and a `primary` BarButton goes icon-only too. Only
  at the last step does the title give up its room (down to 8rem, or 5rem in a header under 22rem
  wide), and then it ellipsizes. The description line never makes the actions step. Nothing to wire up:

    <PageHeader title="Billing">
      {#snippet actions()}
        <SegmentedControl label="Period" bind:value options={periods} />
        <BarButton icon="lucide:download" label="Download invoices" short="Download" />
        <BarButton icon="lucide:sparkles" label="Upgrade" variant="default" primary />
      {/snippet}
    </PageHeader>

  Parts of your own read the step from the snippet's argument (`{#snippet actions(step)}`, see
  BAR_STEP) or `bind:step`; `steps` adds forms past the kit's three (rare actions into a ⋯ menu).
  The actions are a toolbar, one Tab stop (rovingToolbar, flourish 115): ← → move between them.
-->
<script lang="ts">
	import { untrack, type Snippet } from 'svelte'
	import MenuButton from './MenuButton.svelte'
	import SidebarToggle from './SidebarToggle.svelte'
	import { fitBar, refitBar } from '../fit-bar'
	import { barEdges } from '../bar-edges'
	import { rovingToolbar } from '../roving-toolbar'
	import { BAR_STEPS, provideBarStep } from './barStep'

	let {
		title,
		heading,
		description,
		leading,
		meta,
		actions,
		level = 1,
		compact = false,
		onmenu,
		sidebarToggle = false,
		step = $bindable(0),
		steps = BAR_STEPS,
	}: {
		/** The page's or pane's title, as its heading. */
		title: string
		/** Drawn in the heading in place of `title`'s text: an InlineEdit (look="quiet") to rename it where it stands. `title` still names the actions. */
		heading?: Snippet
		/** A muted line under the title. */
		description?: string
		/** Before the title: a back button, an icon. */
		leading?: Snippet
		/** Beside the title: a StatusBadge, a count. */
		meta?: Snippet
		/** At the end; gets the bar's step (0 full, 1 short labels, 2 icons, 3 menus: BAR_STEP). */
		actions?: Snippet<[number]>
		/** The heading level (1 for a page, 2 for a pane). */
		level?: 1 | 2 | 3
		/** A narrow side pane's header: the inset at the sides, not the page gutter. */
		compact?: boolean
		/** Shows the sidebar button before the title (a phone); the page opens its drawer. */
		onmenu?: () => void
		/** Shows a hidden Sidebar's button first (SidebarToggle): this is the main area's top header. */
		sidebarToggle?: boolean
		/** The actions' step, set as they fit (rule 58). */
		step?: number
		/** The actions' last step: the kit's three, or more for forms of your own. */
		steps?: number
	} = $props()

	provideBarStep(() => step)

	let header = $state<HTMLElement>()
	let bar = $state<HTMLElement>()
	// A new title (another item opened) needs another width: fit the actions to it again.
	$effect(() => {
		void title
		untrack(() => refitBar(bar))
	})
</script>

<header class="parasol-page-header" class:compact bind:this={header} {@attach barEdges()}>
	{#if sidebarToggle}<SidebarToggle />{/if}
	{#if onmenu}<div class="parasol-page-header-lead"><MenuButton onclick={onmenu} /></div>{/if}
	{#if leading}<div class="parasol-page-header-lead">{@render leading()}</div>{/if}
	<div class="parasol-page-header-text">
		<div class="parasol-page-header-row">
			<svelte:element this={`h${level}`} class="parasol-page-header-title">{#if heading}{@render heading()}{:else}{title}{/if}</svelte:element>
			{#if meta}{@render meta()}{/if}
		</div>
		{#if description}<p class="parasol-page-header-desc">{description}</p>{/if}
	</div>
	{#if actions}
		<div class="parasol-page-header-actions" role="toolbar" aria-label="{title} actions" data-step={step} bind:this={bar} {@attach rovingToolbar()} {@attach fitBar({ steps, step: () => step, set: (n) => (step = n), within: () => header })}>{@render actions(step)}</div>
	{/if}
</header>

<style>
	.parasol-page-header {
		display: flex;
		align-items: center;
		gap: var(--parasol-gap);
		flex: none;
		min-height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		/* The bar gutter, less what its first and last controls' padding hangs out (barEdges), so its
		   glyphs line up with the bars above and below it. */
		padding-block: calc(var(--parasol-inset) / 2);
		padding-inline: calc(var(--parasol-bar-gutter, var(--parasol-gutter)) - var(--parasol-bar-hang-start, 0px)) calc(var(--parasol-bar-gutter, var(--parasol-gutter)) - var(--parasol-bar-hang-end, 0px));
		box-shadow: inset 0 -1px 0 var(--border-subtle);
		container: parasol-page-header / inline-size;
	}
	.parasol-page-header.compact {
		gap: 0.5rem;
		padding-inline: var(--parasol-inset) calc(var(--parasol-inset) / 2);
	}
	.parasol-page-header-lead {
		display: flex;
		align-items: center;
		flex: none;
		margin-inline-start: -0.25rem;
	}
	/* The actions step down first (fitBar measures the whole header); at their last step it gives up
	   its room before they do (a far larger shrink), down to 8rem, then ellipsizes. */
	.parasol-page-header-text {
		flex: 0 1000 auto;
		min-width: min(8rem, 100%);
	}
	/* A phone-narrow header (a docs column, a narrow pane): the title goes down to 5rem, so the
	   actions' last form still fits beside it. */
	@container parasol-page-header (width < 22rem) {
		.parasol-page-header-text {
			min-width: min(5rem, 100%);
		}
	}
	.parasol-page-header-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
	}
	.parasol-page-header-title {
		margin: 0;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-title);
		font-weight: 600;
		line-height: 1.3;
		color: var(--foreground-strong);
	}
	/* Its width doesn't count when the actions fit (inline-size containment): only the title keeps its room. */
	.parasol-page-header-desc {
		contain: inline-size;
		margin: 0.0625rem 0 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	/* The room the title leaves: fitBar measures it and steps the actions down to fit (rule 58). */
	.parasol-page-header-actions {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		flex: 1 1 auto;
		min-width: 0;
	}
	/* At the end, and spilling past it rather than over the title if even the last form can't fit. */
	.parasol-page-header-actions > :global(:first-child) {
		margin-inline-start: auto;
	}
	.parasol-page-header-actions > :global(*) {
		flex-shrink: 0;
	}
</style>
