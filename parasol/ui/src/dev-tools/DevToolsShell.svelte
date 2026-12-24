<!--
  An app's Dev tools: a list of tools
  in groups with a search, and the open tool's page beside it under a title row that holds the
  page's own toolbar (DevToolbar). The app owns the tools; the shell draws the list and the frame.
  It fills its container, so the same shell sits in DevToolsDialog over the app and alone in a
  window of its own.

    <DevToolsShell {tools} groups={['Inspect', 'Data']} bind:current remember="my-app" onclose={…} onpopout={…}>
      {#snippet page(tool)}<ToolPage id={tool.id} />{/snippet}
    </DevToolsShell>

  From DEV_TOOLS_SPLIT_AT (600px) the list sits beside the page, its width dragged on its edge and
  remembered with the last tool (`remember`); narrower, the list fills the shell and a tool replaces
  it, with Back (and Esc) to return. `lone` shows the page alone (one tool popped out). Keys as in
  SettingsDialog: ↓ from the search into the list, ↑ ↓ Home End move and show each tool, → or ↵ go
  into the page, a tool's first letter jumps to it.
-->
<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte'
	import { Button } from '../components/button'
	import ParasolIcon from '../icon.svelte'
	import ShortcutKeys from '../ShortcutKeys.svelte'
	import PageHeader from '../desktop/PageHeader.svelte'
	import SearchField from '../desktop/SearchField.svelte'
	import SidebarItem from '../desktop/SidebarItem.svelte'
	import SidebarSection from '../desktop/SidebarSection.svelte'
	import SplitPane from '../desktop/SplitPane.svelte'
	import { shellTooltip } from '../desktop/shellTooltip.svelte'
	import { listFade } from '../list-fade'
	import { DEV_TOOLS_LIST, DEV_TOOLS_SPLIT_AT, devToolsMemory, groupTools, type DevToolsEntry } from './dev-tools'
	import { provideDevToolbar } from './toolbar.svelte'

	let {
		tools,
		groups: order = [],
		current = $bindable(null),
		remember,
		title = 'Dev tools',
		lone = false,
		page,
		onpopout,
		onclose,
		escBack = $bindable(false),
	}: {
		/** The tools in the list: each with an id, a title, an icon and a group. */
		tools: DevToolsEntry[]
		/** The groups' order in the list; others follow. */
		groups?: string[]
		/** The open tool's id (null: the first, or the list when narrow). */
		current?: string | null
		/** Remembers the last tool and the list's width under this key. */
		remember?: string
		/** The Dev tools' name, used in the list's and buttons' accessible names ("Close Dev tools"). Default: 'Dev tools'. */
		title?: string
		/** Only the page, no list (a tool in a window of its own). */
		lone?: boolean
		/** Draws a tool's page. */
		page: Snippet<[DevToolsEntry]>
		/** Shows "Open in new window" in the title row: pops the tool (`id`) out. */
		onpopout?: (id: string) => void
		/** Shows Close (esc) in the title row. */
		onclose?: () => void
		/** Whether Esc should go back to the list (narrow, came from it) rather than close: a dialog reads it. */
		escBack?: boolean
	} = $props()

	const memory = untrack(() => devToolsMemory(remember))
	if (current === null) current = memory.tool()
	let listWidth = $state(memory.width() ?? DEV_TOOLS_LIST.default)

	let width = $state(0)
	let wasSplit = false
	const split = $derived.by(() => (wasSplit = !lone && width > 0 && width >= DEV_TOOLS_SPLIT_AT - (wasSplit ? 24 : 0)))

	let query = $state('')
	const grouped = $derived(groupTools(tools, query, order))
	const shown = $derived(grouped.flatMap((g) => g.tools))

	/** The tool on screen: the chosen one, else (split or lone) the first; while searching, split, the first kept if the search hides the chosen one. */
	const tool = $derived.by(() => {
		const chosen = tools.find((t) => t.id === current)
		if (split && query.trim() && shown.length && !(chosen && shown.includes(chosen))) return shown[0]
		return chosen ?? (split || lone ? (shown[0] ?? tools[0]) : undefined)
	})
	$effect(() => {
		if (tool) memory.setTool(tool.id)
	})

	let fromList = $state(false)
	$effect(() => {
		escBack = !split && !lone && !!tool && fromList
	})

	function go(t: DevToolsEntry) {
		current = t.id
		fromList = !split
	}
	function back() {
		current = null
		fromList = false
		void tick().then(() => listRow(undefined)?.focus())
	}

	const slot = provideDevToolbar()

	let listEl = $state<HTMLElement | null>(null)
	let bodyEl = $state<HTMLElement | null>(null)
	let searchEl = $state<HTMLElement | null>(null)
	const rows = () => [...(listEl?.querySelectorAll<HTMLElement>('[data-dev-tool-row]') ?? [])]
	const listRow = (id: string | undefined) => rows().find((r) => r.dataset.devToolRow === id) ?? rows()[0]
	const byRow = (r: HTMLElement | undefined) => tools.find((t) => t.id === r?.dataset.devToolRow)

	/** Into the page: its first control, else the page itself. */
	async function enter(t: DevToolsEntry) {
		go(t)
		await tick()
		const first = bodyEl?.querySelector<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')
		;(first ?? bodyEl)?.focus()
	}

	async function listKeys(e: KeyboardEvent) {
		const list = rows()
		if (!list.length || e.altKey || e.metaKey || e.ctrlKey) return
		const at = list.indexOf(document.activeElement as HTMLElement)
		if (e.key === 'ArrowUp' && at === 0) {
			e.preventDefault()
			searchEl?.querySelector('input')?.focus()
			return
		}
		if (e.key === 'ArrowRight' || (e.key === 'Enter' && at >= 0)) {
			const t = byRow(list[at])
			if (!t) return
			e.preventDefault()
			await enter(t)
			return
		}
		if (e.key.length === 1 && /\S/.test(e.key) && at >= 0) {
			const k = e.key.toLowerCase()
			const hit = [...list.slice(at + 1), ...list.slice(0, at + 1)].find((r) => r.textContent?.trim().toLowerCase().startsWith(k))
			if (!hit) return
			e.preventDefault()
			hit.focus()
			const t = byRow(hit)
			if (split && t) go(t)
			return
		}
		if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
		e.preventDefault()
		const next = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length
		list[next]?.focus()
		const t = byRow(list[next])
		if (split && t) go(t)
	}
	async function searchKeys(e: KeyboardEvent) {
		if (e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			const list = rows()
			if (!list.length) return
			e.preventDefault()
			const row = (split && tool ? list.find((r) => r.dataset.devToolRow === tool.id) : undefined) ?? (e.key === 'ArrowDown' ? list[0] : list.at(-1))
			row?.focus()
			const t = byRow(row)
			if (split && t) go(t)
		} else if (e.key === 'Enter') {
			const t = tool ?? shown[0]
			if (!t) return
			e.preventDefault()
			await enter(t)
		}
	}
</script>

{#snippet list()}
	<div class="parasol-dev-tools-list" data-testid="dev-tools-list">
		<div class="parasol-dev-tools-bar">
			<div class="parasol-dev-tools-search" bind:this={searchEl} onkeydown={searchKeys} role="none"><SearchField bind:value={query} placeholder="Find a tool" /></div>
			{#if !split && onclose}{@render closeButton()}{/if}
		</div>
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<nav class="parasol-dev-tools-nav" aria-label="{title} list" bind:this={listEl} onkeydown={listKeys} {@attach listFade()}>
			{#each grouped as g (g.name ?? '')}
				<SidebarSection label={g.name}>
					{#each g.tools as t (t.id)}
						<SidebarItem icon={t.icon} label={t.title} active={split && tool?.id === t.id} onclick={() => go(t)} data-dev-tool-row={t.id} data-testid="dev-tool-row-{t.id}" trailing={split ? undefined : chevron} />
					{/each}
				</SidebarSection>
			{:else}
				<p class="parasol-dev-tools-empty">{tools.length ? `No tools match “${query.trim()}”.` : 'No dev tools yet.'}</p>
			{/each}
		</nav>
	</div>
{/snippet}

{#snippet pageColumn(t: DevToolsEntry)}
	<div class="parasol-dev-tools-page" data-dev-tool={t.id} data-testid="dev-tool-page">
		<PageHeader title={t.title} level={2} compact bind:step={slot.step}>
			{#snippet leading()}
				{#if !split && !lone}
					<Button variant="ghost" size="icon-sm" aria-label="Back to {title}" onclick={back} {@attach shellTooltip({ text: `Back to ${title}`, keys: fromList ? 'esc' : undefined })}>
						<ParasolIcon name="lucide:chevron-left" />
					</Button>
				{:else if t.icon}
					<span class="parasol-dev-tools-icon" aria-hidden="true"><ParasolIcon name={t.icon} /></span>
				{/if}
			{/snippet}
			{#snippet actions(step)}
				<div class="parasol-dev-tools-toolbar">{#if slot.bar}{@render slot.bar(step)}{/if}</div>
				{#if onpopout}
					<Button variant="ghost" size="icon-sm" aria-label="Open in new window" onclick={() => onpopout?.(t.id)} data-testid="dev-tools-popout" {@attach shellTooltip({ text: 'Open in new window' })}>
						<ParasolIcon name="lucide:external-link" />
					</Button>
				{/if}
				{#if onclose && (split || lone)}{@render closeButton()}{/if}
			{/snippet}
		</PageHeader>
		<div class="parasol-dev-tools-body" bind:this={bodyEl} tabindex="-1" data-focus-park>
			{#key t.id}{@render page(t)}{/key}
		</div>
	</div>
{/snippet}

<div class="parasol-dev-tools" bind:clientWidth={width} data-split={split || undefined} data-lone={lone || undefined}>
	{#if lone}
		{#if tool}{@render pageColumn(tool)}{/if}
	{:else if split}
		<SplitPane bind:size={listWidth} defaultSize={DEV_TOOLS_LIST.default} min={DEV_TOOLS_LIST.min} max={DEV_TOOLS_LIST.max} endMin={320} label="{title} list width" onresize={(w) => memory.setWidth(w)}>
			{#snippet start()}{@render list()}{/snippet}
			{#snippet end()}
				{#if tool}{@render pageColumn(tool)}{/if}
			{/snippet}
		</SplitPane>
	{:else if tool}
		{@render pageColumn(tool)}
	{:else}
		{@render list()}
	{/if}
</div>

{#snippet chevron()}<ParasolIcon name="lucide:chevron-right" class="size-4 text-muted-foreground" />{/snippet}

{#snippet closeButton()}
	<Button variant="ghost" size="sm" class="parasol-dev-tools-close" aria-label="Close {title}" aria-keyshortcuts={escBack ? undefined : 'Escape'} onclick={onclose} data-testid="dev-tools-close">
		Close
		{#if !escBack}<ShortcutKeys keys="esc" aria-hidden="true" />{/if}
	</Button>
{/snippet}

<style>
	.parasol-dev-tools {
		display: flex;
		flex: 1;
		width: 100%;
		height: 100%;
		min-height: 0;
		min-width: 0;
		overflow: hidden;
	}
	.parasol-dev-tools > :global(.parasol-split) {
		flex: 1;
		min-width: 0;
	}
	.parasol-dev-tools-list {
		display: flex;
		flex-direction: column;
		flex: 1;
		height: 100%;
		min-width: 0;
		min-height: 0;
	}
	/* Split: the list on the sidebar color beside the page, as SettingsDialog's. */
	[data-split] .parasol-dev-tools-list {
		background: var(--sidebar);
		color: var(--sidebar-foreground);
	}
	.parasol-dev-tools-bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		flex: none;
		min-height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		padding-inline: var(--parasol-space-2);
		box-shadow: inset 0 -1px 0 var(--border-subtle);
	}
	.parasol-dev-tools-search {
		flex: 1;
		min-width: 0;
		--parasol-search-radius: var(--parasol-radius-8);
	}
	.parasol-dev-tools-nav {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: none;
		padding: var(--parasol-space-2);
	}
	.parasol-dev-tools-empty {
		margin: 0;
		padding: var(--parasol-space-4) var(--parasol-space-2);
		color: var(--muted-foreground);
	}
	.parasol-dev-tools-page {
		display: flex;
		flex-direction: column;
		flex: 1;
		height: 100%;
		min-width: 0;
		min-height: 0;
	}
	.parasol-dev-tools-icon {
		display: inline-flex;
		color: var(--muted-foreground);
		padding-inline-start: var(--parasol-space-1);
	}
	/*
	 * The page's toolbar takes the room the title leaves; Open in new window and Close stay at the end.
	 * It grows but never shrinks below its content (fitBar's rule for a bar's children): content that
	 * grows past the room resizes it, so the title row fits again (a count or a picker that loads late).
	 */
	.parasol-dev-tools-toolbar {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 0.375rem;
		flex: 1 0 auto;
	}
	.parasol-dev-tools :global(.parasol-dev-tools-close) {
		flex: none;
		margin-inline-start: auto;
		color: var(--muted-foreground);
	}
	/* The page fills it and scrolls itself. */
	.parasol-dev-tools-body {
		position: relative;
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
		min-width: 0;
		overflow: hidden;
	}
</style>
