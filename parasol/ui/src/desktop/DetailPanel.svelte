<!--
  The pane that shows one item from a list: a bar with PrevNext (˄ ˅) to step through the
  list ("3 of 48"), its actions and a close button; a scrolling body with the item's title; an optional
  footer. Usually the end pane of a SplitPane or MasterDetail, beside a ListPane or DataTable. Use
  DetailFields for the item's label / value pairs and DetailSection for every other part of the
  body, so the sections keep one rhythm (rule 36).

  - `onback` + `backLabel`: a Back button at the bar's start (a stacked MasterDetail on a phone).
    The steps then move to the bar's end, without the position, the way a phone mail app does it.
  - `hero`: a snippet above the title (an image, a cover), part of the scrolling body.
  - `meta`: beside the subtitle (tags, a status).
  - `loading`: the pane keeps its place and its bar; the title becomes a skeleton, the body is
    aria-busy and shows the panel's own skeleton body (lines, label / value rows, meter rows) in
    place of `children`. A page whose body has another layout passes `skeleton`. The page never
    draws a loading state of its own, and never an EmptyState or "Loading…" (rule 48).
  - `focus()` focuses the body (a scroll region) when the pane opens (rule 32); `scrollToTop()`
    for a new item.
  - `compact` is for a narrow side pane: the inset at the sides, not the page gutter.

    <DetailPanel title={m.subject} subtitle={m.from} {loading} onback={stacked ? back : undefined} …>
      {#snippet hero()}<Media … />{/snippet}
      {#snippet meta()}<Tag hue="blue" label="Work" />{/snippet}
      …
    </DetailPanel>
-->
<script lang="ts">
	import ParasolIcon from '../icon.svelte'
	import DetailSkeleton from './DetailSkeleton.svelte'
	import Skeleton from './Skeleton.svelte'
	import { shellTooltip } from './shellTooltip.svelte'
	import PrevNext from './PrevNext.svelte'
	import { scrollStop } from './scrollStop'
	import type { Snippet } from 'svelte'

	let {
		title,
		subtitle,
		position,
		onprev,
		onnext,
		onclose,
		onback,
		backLabel = 'Back',
		stepKeys,
		actions,
		hero,
		meta,
		children,
		footer,
		skeleton,
		loading = false,
		compact = false,
	}: {
		/** The item's title, at the top of the scrolling body. */
		title: string
		/** A muted line under the title (a sender, a date). */
		subtitle?: string
		/** Where the item is in its list, e.g. "3 of 48". */
		position?: string
		/** Step to the previous item; the button is disabled without it. */
		onprev?: () => void
		/** Step to the next item; the button is disabled without it. */
		onnext?: () => void
		/** Shows a close button at the bar's end. */
		onclose?: () => void
		/** A Back button at the bar's start (a stacked layout). */
		onback?: () => void
		/** Back's label: the list's name ("Inbox"). */
		backLabel?: string
		/** The keys the page binds to Previous and Next, shown in their tooltips (['↑', '↓']). */
		stepKeys?: [string, string]
		/** Buttons for the item, in the bar before the close button. */
		actions?: Snippet
		/** Above the title, in the scrolling body. */
		hero?: Snippet
		/** Beside the subtitle: tags, a status. */
		meta?: Snippet
		/** The body: DetailFields and DetailSections, under the title. */
		children?: Snippet
		/** A bar fixed under the scrolling body. */
		footer?: Snippet
		/** The loading body when the default (lines, label / value rows, meter rows) isn't its layout. */
		skeleton?: Snippet
		/** The item is on its way: the title is a skeleton and the body is busy. */
		loading?: boolean
		/** A narrow side pane: the inset at the sides, not the page gutter. */
		compact?: boolean
	} = $props()

	let body = $state<HTMLElement | null>(null)
	/** The body scrolls and holds nothing focusable: Tab stops on it, so the arrows can scroll it. */
	let stop = $state(false)

	/** Focus the body, so the arrows scroll it (the pane just opened). */
	export function focus() {
		body?.focus({ preventScroll: true })
	}

	/** Back to the top (a new item). */
	export function scrollToTop() {
		if (body) body.scrollTop = 0
	}

	const stepsAtEnd = $derived(!!onback)
</script>

{#snippet steps()}
	<!-- At the bar's end (a stacked layout, Back at the start) there's no room for the position. -->
	<PrevNext position={stepsAtEnd ? undefined : position} {onprev} {onnext} keys={stepsAtEnd ? undefined : stepKeys} testid="detail" />
{/snippet}

<section class="parasol-detail" class:compact aria-label={loading ? 'Loading' : title} aria-busy={loading || undefined}>
	<div class="parasol-detail-bar">
		{#if onback}
			<button type="button" class="parasol-detail-back" onclick={onback}>
				<ParasolIcon name="lucide:chevron-left" class="size-4" />
				<span>{backLabel}</span>
			</button>
		{:else if onprev || onnext}
			{@render steps()}
		{/if}
		<div class="parasol-detail-bar-end">
			{#if actions}{@render actions()}{/if}
			{#if stepsAtEnd && (onprev || onnext)}{@render steps()}{/if}
			{#if onclose}
				<button type="button" class="parasol-detail-icon" aria-label="Close" {@attach shellTooltip('Close')} onclick={onclose}>
					<ParasolIcon name="lucide:x" class="size-4" />
				</button>
			{/if}
		</div>
	</div>
	<!-- A scroll region that takes focus when the pane opens, so the arrows scroll it; a Tab stop too
	     while it scrolls with nothing focusable inside (then it shows the ring, drawn inside). -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div class="parasol-detail-body parasol-scroll-inset" class:parasol-focus-inset={stop} tabindex={stop ? 0 : -1} data-focus-park={stop ? undefined : ''} bind:this={body} {@attach scrollStop((on) => (stop = on))}>
		{#if hero}<div class="parasol-detail-hero">{@render hero()}</div>{/if}
		<div class="parasol-detail-head">
			{#if loading}
				<span class="parasol-detail-title-skeleton"><Skeleton width="45%" height="1.375rem" /></span>
				<Skeleton width="25%" />
			{:else}
				<h2 class="parasol-detail-title">{title}</h2>
				{#if subtitle || meta}
					<div class="parasol-detail-sub">
						{#if subtitle}<span>{subtitle}</span>{/if}
						{#if meta}{@render meta()}{/if}
					</div>
				{/if}
			{/if}
		</div>
		{#if loading}
			{#if skeleton}{@render skeleton()}{:else}
				<DetailSkeleton />
			{/if}
		{:else}
			{@render children?.()}
		{/if}
	</div>
	{#if footer}<div class="parasol-detail-foot">{@render footer()}</div>{/if}
</section>

<style>
	.parasol-detail {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		min-height: 0;
		/* A pane: it shows the surface it sits on (look.css sets the fill on see-through ones). */
		background: var(--parasol-pane-fill, var(--background));
		--parasol-detail-pad: var(--parasol-gutter);
	}
	.parasol-detail.compact {
		--parasol-detail-pad: var(--parasol-inset);
	}
	.parasol-detail-bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-gap);
		flex: none;
		min-height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		padding: 0 calc(var(--parasol-detail-pad) - 0.375rem);
		box-shadow: inset 0 -1px 0 var(--border-subtle);
	}
	.parasol-detail-bar-end {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		margin-inline-start: auto;
	}
	.parasol-detail-icon,
	.parasol-detail-back {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: var(--parasol-control-h-md);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		background: transparent;
		@media (hover: hover) {
			&:hover:not(:disabled) {
				background: var(--parasol-icon-hover-bg);
				color: var(--foreground);
			}
		}
		&:disabled {
			color: var(--disabled-foreground);
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset-inset);
		}
	}
	.parasol-detail-icon {
		width: var(--parasol-control-h-md);
	}
	.parasol-detail-back {
		gap: 0.125rem;
		padding: 0 0.5rem 0 0.25rem;
		color: var(--foreground);
		font-weight: 500;
	}
	.parasol-detail-body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: none;
		scrollbar-gutter: stable;
		padding: var(--parasol-inset) var(--parasol-detail-pad) var(--parasol-section-gap);
	}
	.parasol-detail-hero {
		margin-bottom: var(--parasol-inset);
	}
	.parasol-detail-head {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
	}
	.parasol-detail-title-skeleton {
		display: block;
		padding: 0.125rem 0;
	}
	.parasol-detail-title {
		margin: 0;
		font-size: var(--parasol-type-heading);
		font-weight: 600;
		line-height: 1.3;
		color: var(--foreground-strong);
		overflow-wrap: anywhere;
	}
	.parasol-detail-sub {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.375rem var(--parasol-gap);
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
	/* The pane's bottom bar: the one pane foot height (rule 90), like PaneFoot beside it. */
	.parasol-detail-foot {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: var(--parasol-gap);
		flex: none;
		box-sizing: border-box;
		height: var(--parasol-pane-foot-h, calc(var(--parasol-control-h-sm) + var(--parasol-inset)));
		padding: 0 var(--parasol-detail-pad);
		box-shadow: inset 0 1px 0 var(--border-subtle);
	}
</style>
