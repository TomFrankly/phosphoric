<!--
  Where something sits, as a row of links: each place above it (its icon and title), then itself,
  separated by chevrons (Notion's breadcrumbs over a page). A click on a place goes there (⌘-click
  and middle-click pass the event on, for a new tab); the last item is where you are and isn't a
  link. Titles show whole while there's room; when the row runs out, the places above shrink first,
  each down to a few letters, and the last is cut only when it's longer than the row allows. A cut
  title shows whole in a tooltip.

  With `onrename`, the last item is a button that renames it in place (Obsidian's title over a
  note): a click, a right-click, Enter or F2 opens a field with the name selected; Enter keeps it,
  Escape puts it back, and the focus returns to the item. Leaving the field keeps it too.

    <Breadcrumbs items={[{ id: 'home', label: 'Home', icon: 'lucide:house' }, { id: 'db', label: 'Reading' }]} onnavigate={(id, e) => go(id, e)} />
-->
<script lang="ts" module>
	import type { IconLike } from '../icon-value'

	/** A place: its id (what `onnavigate` gets), title and icon (a name, an emoji, a page's icon value). */
	export type Crumb = { id: string; label: string; icon?: IconLike }
</script>

<script lang="ts">
	import { tick } from 'svelte'
	import type { Attachment } from 'svelte/attachments'
	import { SvelteSet } from 'svelte/reactivity'
	import ParasolIcon from '../icon.svelte'
	import { Button } from '../components/button'
	import Icon from '../components/icon-picker/icon.svelte'
	import { InlineEdit } from '../components/inline-edit'
	import { isTruncated } from '../fade-truncate'
	import { shellTooltip } from './shellTooltip.svelte'

	let {
		items,
		onnavigate,
		onrename,
		label = 'Breadcrumbs',
		testid = 'breadcrumbs',
	}: {
		/** From the outermost place down to the current one (last). */
		items: readonly Crumb[]
		/** Go to a place above (every item but the last); the click's event says how (⌘, middle button). */
		onnavigate: (id: string, event: MouseEvent) => void
		/** Rename where you are: the last item opens a field for its name. Gets the trimmed new name; return false to keep the field open (a name that can't be used). */
		onrename?: (name: string) => void | boolean | Promise<void | boolean>
		/** The nav's accessible name. */
		label?: string
		/** The nav's test id; each item's is `${testid}-item`, the rename field's `${testid}-rename`. */
		testid?: string
	} = $props()

	/** The ids whose title is cut now: only those show it whole in a tooltip. */
	const cut = new SvelteSet<string>()
	const watchCut =
		(id: string): Attachment<HTMLElement> =>
		(el) => {
			const check = () => {
				if (isTruncated(el)) cut.add(id)
				else cut.delete(id)
			}
			check()
			const sized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check)
			sized?.observe(el)
			return () => {
				sized?.disconnect()
				cut.delete(id)
			}
		}

	let editing = $state(false)
	/** What was typed when a rename was turned down, so the reopened field keeps it. */
	let draft = $state<string | null>(null)
	let here = $state<HTMLButtonElement | null>(null)
	let refocus = false

	function startRename(e?: Event) {
		if (!onrename) return
		e?.preventDefault()
		draft = null
		editing = true
	}
	async function commit(text: string, enter?: KeyboardEvent) {
		const last = items[items.length - 1]
		refocus = !!enter
		if (text && last && text !== last.label && (await onrename?.(text)) === false) {
			draft = text
			editing = true
			return
		}
		await back()
	}
	async function back() {
		editing = false
		draft = null
		if (!refocus) return
		refocus = false
		await tick()
		here?.focus()
	}
</script>

{#if items.length}
	<nav class="parasol-crumbs" aria-label={label} data-testid={testid} style:--parasol-crumbs-above={items.length - 1}>
		{#each items as c, i (c.id)}
			{@const last = i === items.length - 1}
			{#if i > 0}<ParasolIcon name="lucide:chevron-right" class="parasol-crumb-sep" aria-hidden="true" />{/if}
			{#if last && onrename && editing}
				<span class="parasol-crumb-edit">
					<InlineEdit
						bind:editing
						value={draft ?? c.label}
						label="Name"
						size={Math.max(4, (draft ?? c.label).length + 1)}
						class="font-medium"
						fieldClass="w-auto min-w-24 max-w-full [field-sizing:content]"
						data-testid="{testid}-rename"
						oncommit={commit}
						oncancel={() => ((refocus = true), void back())}
					/>
				</span>
			{:else if last && onrename}
				<Button
					bind:ref={here}
					variant="ghost"
					size="xs"
					class="parasol-crumb"
					data-here=""
					aria-current="location"
					aria-keyshortcuts="F2"
					onclick={startRename}
					oncontextmenu={startRename}
					onkeydown={(e: KeyboardEvent) => {
						if (e.key === 'F2') startRename(e)
					}}
					data-testid="{testid}-item"
					data-crumb={c.id}
					{@attach shellTooltip(cut.has(c.id) ? { text: `${c.label}\nClick to rename`, keys: 'F2' } : { text: 'Rename', keys: 'F2' })}
				>
					{#if c.icon}<Icon value={c.icon} size="var(--parasol-space-3-5)" />{/if}
					<span class="parasol-crumb-text" {@attach watchCut(c.id)}>{c.label}</span>
				</Button>
			{:else}
				<Button
					variant="ghost"
					size="xs"
					class="parasol-crumb"
					disabled={last}
					aria-current={last ? 'location' : undefined}
					onclick={(e: MouseEvent) => onnavigate(c.id, e)}
					onauxclick={(e: MouseEvent) => {
						if (e.button === 1 && !last) onnavigate(c.id, e)
					}}
					data-testid="{testid}-item"
					data-crumb={c.id}
					{@attach shellTooltip(cut.has(c.id) ? c.label : '')}
				>
					{#if c.icon}<Icon value={c.icon} size="var(--parasol-space-3-5)" />{/if}
					<span class="parasol-crumb-text" {@attach watchCut(c.id)}>{c.label}</span>
				</Button>
			{/if}
		{/each}
	</nav>
{/if}

<style>
	.parasol-crumbs {
		/* The least a place above keeps: a few letters, or less on a row so narrow that the last
		   place would get under 4rem. Its chevron and the gaps round it come on top. */
		--parasol-crumb-least: min(var(--parasol-space-16), calc((100% - var(--parasol-space-16)) / max(1, var(--parasol-crumbs-above)) - var(--parasol-space-3) - var(--parasol-space-1)));
		--parasol-crumb-room: calc(100% - var(--parasol-crumbs-above) * (var(--parasol-crumb-least) + var(--parasol-space-3) + var(--parasol-space-1)));
		display: flex;
		align-items: center;
		gap: 2px;
		min-width: 0;
		overflow: hidden;
		font-size: var(--parasol-type-label);
	}
	/* The places above give way first. Flex shrinks by size times factor, so a factor alone would
	   still cut a long last title early: the last doesn't shrink, and stops at the room they leave. */
	.parasol-crumbs :global(.parasol-crumb) {
		min-width: var(--parasol-crumb-least);
		flex: 0 1 auto;
		font-weight: 500;
		color: var(--muted-foreground);
	}
	@media (hover: hover) {
		.parasol-crumbs :global(.parasol-crumb:hover) {
			color: var(--foreground);
		}
	}
	/* Where you are: not a link, in the text's color. */
	.parasol-crumbs :global(.parasol-crumb[aria-current]) {
		min-width: 0;
		flex-shrink: 0;
		max-width: var(--parasol-crumb-room);
		opacity: 1;
		color: var(--foreground);
	}
	.parasol-crumb-edit {
		display: flex;
		flex: none;
		min-width: 0;
		max-width: var(--parasol-crumb-room);
		padding-inline: var(--parasol-space-1);
	}
	.parasol-crumb-text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.parasol-crumbs :global(.parasol-crumb-sep) {
		flex: none;
		width: var(--parasol-space-3);
		height: var(--parasol-space-3);
		color: var(--muted-foreground);
		opacity: 0.6;
	}
</style>
