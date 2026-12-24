<!--
  An app's Settings: a layer over the screen you were on (it stays mounted behind, and focus goes
  back to where it was on close). A list of
  pages in groups, with a search over their names and the settings on them, and the open page.
  From SPLIT_AT (600px of dialog) the list sits beside the page, 240px wide, the open page lit;
  narrower, the list fills the dialog and a page replaces it, with Back (and Esc) to return.
  On a phone (a window below 720px, however wide the dialog) it is a screen of its own: the list, then a page that slides in over it, each with Back.
  The dialog keeps one height, so opening a page never moves its bottom edge. Each page is a
  column of SettingRows (a Select or a Switch on each, a description under it).

    <SettingsDialog bind:open bind:page {pages}>
      {#snippet content(page)}{#if page.id === 'appearance'}<AppearanceSettings {theme} {look} />{/if}{/snippet}
    </SettingsDialog>
-->
<script lang="ts" module>
	import type { IconName } from '../icons'

	export type SettingsPage = {
		id: string
		label: string
		icon?: IconName
		/** The group it's listed under ("App", "Workspace"); pages without one come first. */
		group?: string
		/** The names of the settings on it, so the search finds the page by them. */
		keywords?: string[]
	}

	/** Off a phone, the dialog's width from which the list sits beside the page; it stays split down to SPLIT_AT − SPLIT_HYSTERESIS. */
	export const SPLIT_AT = 600
	export const SPLIT_HYSTERESIS = 24
	export const splitFor = (width: number, was: boolean) => width >= SPLIT_AT - (was ? SPLIT_HYSTERESIS : 0)
</script>

<script lang="ts">
	import type { Snippet } from 'svelte'
	import * as Dialog from '../components/dialog'
	import { Button } from '../components/button'
	import ParasolIcon from '../icon.svelte'
	import ShortcutKeys from '../ShortcutKeys.svelte'
	import SearchField from './SearchField.svelte'
	import SidebarItem from './SidebarItem.svelte'
	import SidebarSection from './SidebarSection.svelte'
	import { shellTooltip } from './shellTooltip.svelte'
	import { listFade } from '../list-fade'
	import { tick } from 'svelte'
	import { quartOut } from 'svelte/easing'
	import { tokenMs } from '../motion/flip'
	import { focusSettingRow, settingRowToFocus, settingRows } from './setting-keys'
	import { searchSettings } from './setting-search'
	import { focusOnEntry } from '../initial-focus'
	import { viewport } from '../viewport.svelte'
	import { backLayer } from '../back-layer.svelte'

	let {
		open = $bindable(false),
		page = $bindable(null),
		pages,
		title = 'Settings',
		content,
	}: {
		/** The dialog is showing. Bindable. */
		open?: boolean
		/** The open page's id; null on the list (narrow) or the first page (split). */
		page?: string | null
		/** The pages, listed in their groups: each with an id, a label and an icon. */
		pages: SettingsPage[]
		/** The dialog's title. Default: 'Settings'. */
		title?: string
		/** Draws a page's rows. */
		content: Snippet<[SettingsPage]>
	} = $props()

	let width = $state(0)
	let wasSplit = false
	const split = $derived.by(() => (wasSplit = !viewport.phone && width > 0 && splitFor(width, wasSplit)))

	let query = $state('')
	const q = $derived(query.trim().toLowerCase())
	const matches = (p: SettingsPage) => !q || p.label.toLowerCase().includes(q) || (p.keywords ?? []).some((k) => k.toLowerCase().includes(q))
	const shownPages = $derived(pages.filter(matches))
	const groups = $derived.by(() => {
		const out: { name?: string; pages: SettingsPage[] }[] = []
		for (const p of shownPages) {
			const g = out.find((x) => x.name === p.group)
			if (g) g.pages.push(p)
			else out.push({ name: p.group, pages: [p] })
		}
		return out
	})

	/** The page shown: the chosen one, or (split) the first; while searching, split, the first page the search keeps if it hides the chosen one. */
	const current = $derived.by(() => {
		const chosen = pages.find((p) => p.id === page)
		if (split && q && shownPages.length && !(chosen && shownPages.includes(chosen))) return shownPages[0]
		return chosen ?? (split ? pages[0] : undefined)
	})
	const onList = $derived(!split && !current)
	/** A phone: the list stays under the page, which slides over it and away again. */
	const stacked = $derived(viewport.phone)
	/** The page's slide, by transform alone, so it runs apart from what the page is doing. No time at all with reduced motion, as the token has it. */
	function over(node: HTMLElement) {
		return { duration: stacked ? tokenMs(node, '--parasol-duration-page') : 0, easing: quartOut, css: (_t: number, u: number) => `transform: translateX(${u * 100}%)` }
	}
	/** Came to the page from the list, so Esc goes back to it before closing. */
	let fromList = $state(false)

	$effect(() => {
		if (!open) {
			query = ''
			fromList = false
		}
	})

	function go(p: SettingsPage) {
		page = p.id
		fromList = !split
		// The row pressed is out of reach under the page (inert): the keyboard and a screen reader go on from its Back.
		if (stacked) void tick().then(() => focusOnEntry(rootEl?.querySelector<HTMLElement>('.parasol-settings-page:not([inert]) [data-phone-back]')))
	}
	function back() {
		const id = current?.id
		page = null
		fromList = false
		if (stacked) void tick().then(() => focusOnEntry(pageRow(id)))
	}
	function close() {
		open = false
	}
	// On a phone the open page is a screen over the list: the browser's Back goes to the list, then closes.
	backLayer({ open: () => open && stacked && !!current, close: back })
	const escBacks = $derived(!split && !!current && fromList)

	let listEl = $state<HTMLElement | null>(null)
	let bodyEl = $state<HTMLElement | null>(null)
	const pageRows = () => [...(listEl?.querySelectorAll<HTMLElement>('.parasol-sidebar-item') ?? [])]
	/** The list's row for a page. */
	const pageRow = (id: string | undefined) => pageRows().find((r) => r.dataset.settingsPageRow === id)
	/**
	 * The list of pages: ↑ ↓ Home End move (and, split, show each page as you go),
	 * → or ↵ go into the page's settings, a page's first letter jumps to it.
	 */
	async function listKeys(e: KeyboardEvent) {
		const rows = pageRows()
		if (!rows.length || e.altKey || e.metaKey || e.ctrlKey) return
		const at = rows.indexOf(document.activeElement as HTMLElement)
		if (e.key === 'ArrowUp' && at === 0) {
			// ↑ from the first page goes back up to the search, as in the icon picker.
			e.preventDefault()
			searchInput()?.focus()
			return
		}
		if (e.key === 'ArrowRight' || (e.key === 'Enter' && at >= 0)) {
			e.preventDefault()
			const p = pages.find((x) => x.id === rows[at]?.dataset.settingsPageRow)
			if (p) await enter(p)
			return
		}
		if (e.key.length === 1 && /\S/.test(e.key) && at >= 0) {
			// A page's first letter jumps to it (again: the next one with that letter).
			const k = e.key.toLowerCase()
			const hit = [...rows.slice(at + 1), ...rows.slice(0, at + 1)].find((r) => r.textContent?.trim().toLowerCase().startsWith(k))
			if (!hit) return
			e.preventDefault()
			hit.focus()
			const p = split ? pages.find((x) => x.id === hit.dataset.settingsPageRow) : undefined
			if (p) go(p)
			return
		}
		if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
		const next = e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length
		e.preventDefault()
		rows[next]?.focus()
		if (split) {
			const p = pages.find((x) => x.id === rows[next]?.dataset.settingsPageRow)
			if (p) go(p)
		}
	}
	let searchEl = $state<HTMLElement | null>(null)
	const searchInput = () => searchEl?.querySelector<HTMLInputElement>('input') ?? null
	/**
	 * The search keeps the arrows, as the icon picker's does: the dialog opens with the caret in it,
	 * so typing searches at once, and ↓ ↑ go into the list of pages (on the open page, else the
	 * first or last), → or ↵ into the open page's settings (the first page the search kept, on the
	 * list). ← and ⌥ ⌘ with the arrows still move in the text.
	 */
	async function searchKeys(e: KeyboardEvent) {
		if (e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			const rows = pageRows()
			if (!rows.length) return
			e.preventDefault()
			const row = pageRow(split ? current?.id : undefined) ?? (e.key === 'ArrowDown' ? rows[0] : rows.at(-1))
			row?.focus()
			const p = split ? pages.find((x) => x.id === row?.dataset.settingsPageRow) : undefined
			if (p) go(p)
		} else if (e.key === 'ArrowRight' || e.key === 'Enter') {
			const p = current ?? shownPages[0]
			if (!p) return
			e.preventDefault()
			await enter(p)
		}
	}
	/** Opens a page with the keyboard on its settings (the one it was last on). */
	async function enter(p: SettingsPage) {
		go(p)
		await tick()
		// With its ring at once: → or ↵ was a key, so the keyboard is already being used (rule 32's
		// quiet entry is for a screen arrived on, not for a move the keys made).
		focusSettingRow(settingRowToFocus(bodyEl?.querySelector('[data-setting-rows]')))
	}
	/**
	 * Back to the window (another app, or the chat beside an embedded browser) while the dialog is
	 * open: the keys work at once, as just after opening. A browser that drops focus to the body
	 * (or an embedded one) gets it back on the row the keyboard was last on, else the open page's
	 * row in the list; the search field gives it up too, so typing doesn't search by surprise.
	 * Quietly, as on opening: no ring until a key. A click that brought the window back wins.
	 */
	let lastRow: HTMLElement | null = null
	let rootEl = $state<HTMLElement | null>(null)
	function rememberRow(e: FocusEvent) {
		const t = e.target
		if (t instanceof HTMLElement && (t.matches('.parasol-setting') || t.dataset.settingsPageRow !== undefined)) lastRow = t
	}
	function refocusTarget(): HTMLElement | null {
		if (lastRow?.isConnected && rootEl?.contains(lastRow)) return lastRow
		return pageRow(current?.id) ?? pageRows()[0] ?? null
	}
	$effect(() => {
		if (!open) {
			lastRow = null
			return
		}
		let pressed = false
		let wait = 0
		const onpointer = () => (pressed = true)
		const onfocus = () => {
			pressed = false
			cancelAnimationFrame(wait)
			// After the browser has put focus back (or not), and after a click's own focus.
			wait = requestAnimationFrame(() => {
				const a = document.activeElement
				const lost = !a || a === document.body || !rootEl?.contains(a)
				const inSearch = !!a && !!searchEl?.contains(a)
				if (pressed || !(lost || inSearch)) return
				const to = refocusTarget()
				if (to) focusOnEntry(to)
			})
		}
		window.addEventListener('focus', onfocus)
		window.addEventListener('pointerdown', onpointer, true)
		return () => {
			cancelAnimationFrame(wait)
			window.removeEventListener('focus', onfocus)
			window.removeEventListener('pointerdown', onpointer, true)
		}
	})
	// The search narrows the open page to the settings that have it and marks the words;
	// rows that render later (a page's content can load) are searched as they come.
	$effect(() => {
		const body = bodyEl
		const term = q
		void current?.id
		if (!body) return
		const run = () => searchSettings(body, term)
		run()
		const watch = new MutationObserver(run)
		watch.observe(body, { childList: true, subtree: true })
		return () => {
			watch.disconnect()
			searchSettings(body, '')
		}
	})
	/** ← from a setting: back to the page's row in the list (narrow: back to the list). */
	function leave(): boolean {
		const id = current?.id
		if (!split) back()
		tick().then(() => pageRow(id)?.focus())
		return true
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content
		look="surface"
		size="lg"
		showCloseButton={false}
		aria-label={title}
		class="parasol-settings-dialog"
		onEscapeKeydown={(e: KeyboardEvent) => {
			if (escBacks) {
				e.preventDefault()
				back()
			}
		}}>
		<div class="parasol-settings" class:split bind:clientWidth={width} bind:this={rootEl} onfocusin={rememberRow} data-settings-split={split || undefined}>
			{#if split || onList || stacked}
				<div class="parasol-settings-list" inert={(stacked && !!current) || undefined} data-under={(stacked && !!current) || undefined}>
					{#if viewport.phone}{@render phoneHead(title, `Close ${title}`, close)}{/if}
					<div class="parasol-settings-bar on-list">
						<div class="parasol-settings-search" bind:this={searchEl} onkeydown={searchKeys} role="none"><SearchField bind:value={query} placeholder="Search settings" /></div>
						{#if onList && !viewport.phone}{@render closeButton()}{/if}
					</div>
					<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
					<nav class="parasol-settings-pages" aria-label="{title} pages" bind:this={listEl} onkeydown={listKeys} {@attach listFade()}>
						{#each groups as g (g.name ?? '')}
							<SidebarSection label={g.name}>
								{#each g.pages as p (p.id)}
									<SidebarItem icon={p.icon} label={p.label} active={split && current?.id === p.id} push={false} onclick={() => go(p)} data-settings-page-row={p.id} trailing={split ? undefined : chevron} />
								{/each}
							</SidebarSection>
						{:else}
							<p class="parasol-settings-empty">No settings match “{query.trim()}”.</p>
						{/each}
					</nav>
				</div>
			{/if}
			{#if current}
				<div class="parasol-settings-page" data-settings-page={current.id} transition:over>
					{#if viewport.phone}
						{@render phoneHead(current.label, `Back to ${title}`, back)}
					{:else}
						<div class="parasol-settings-bar">
							<div class="parasol-settings-title">
								{#if !split}
									<Button variant="ghost" size="icon-sm" aria-label="Back to {title}" aria-keyshortcuts={escBacks ? 'Escape' : undefined} onclick={back} {@attach shellTooltip({ text: `Back to ${title}`, keys: escBacks ? 'esc' : undefined })}>
										<ParasolIcon name="lucide:chevron-left" />
									</Button>
									<nav class="parasol-settings-crumbs" aria-label="{title} path">
										<button type="button" class="parasol-settings-crumb" onclick={back}>{title}</button>
										<span class="parasol-settings-sep" aria-hidden="true">›</span>
										<span class="parasol-settings-here" role="heading" aria-level="1" aria-current="page">{current.label}</span>
									</nav>
								{:else}
									<span class="parasol-settings-here" role="heading" aria-level="1">{current.label}</span>
								{/if}
							</div>
							{@render closeButton()}
						</div>
					{/if}
					<div class="parasol-settings-body" bind:this={bodyEl} {@attach listFade()}>
						<div class="parasol-settings-column" {@attach settingRows(() => ({ onleave: leave }))}>{@render content(current)}</div>
					</div>
				</div>
			{/if}
		</div>
	</Dialog.Content>
</Dialog.Root>

{#snippet chevron()}<ParasolIcon name="lucide:chevron-right" class="size-4 text-muted-foreground" />{/snippet}

{#snippet phoneHead(name: string, label: string, onback: () => void)}
	<!-- A phone's screen: Back at the start, the screen's name across the middle. -->
	<div class="parasol-settings-phone-head">
		<Button variant="ghost" size="icon-sm" aria-label={label} onclick={onback} data-phone-back><ParasolIcon name="lucide:chevron-left" class="size-5" /></Button>
		<span class="parasol-settings-here" role="heading" aria-level="1">{name}</span>
	</div>
{/snippet}

{#snippet closeButton()}
	<!-- Close only closes; the search field has its own × for clearing. Its key caps are
	     hidden from a screen reader (aria-keyshortcuts says them), so its name holds the text it shows. -->
	<Button variant="ghost" size="sm" class="parasol-settings-close" aria-label="Close {title}" aria-keyshortcuts={escBacks ? undefined : 'Escape'} onclick={close}>
		Close
		{#if !escBacks}<ShortcutKeys keys="esc" aria-hidden="true" />{/if}
	</Button>
{/snippet}

<style>
	.parasol-settings {
		display: flex;
		flex: 1;
		width: 100%;
		height: 100%;
		min-height: 0;
		overflow: hidden;
	}
	.parasol-settings-list {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
	/* Two columns: the list on the sidebar colour beside the page, a line between. */
	.split .parasol-settings-list {
		flex: none;
		width: 240px;
		background: var(--sidebar);
		color: var(--sidebar-foreground);
		border-inline-end: 1px solid var(--border-subtle);
	}
	.parasol-settings-page {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}
	/* Each column's own bar, the same height (design rule 38). No line under it: the search and
	   the page title sit on the dialog's surface, as Notion's settings do. */
	.parasol-settings-bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		flex: none;
		height: var(--parasol-bar-h-chrome);
		padding-inline: var(--parasol-space-2);
	}
	.parasol-settings-phone-head {
		display: grid;
		flex: none;
		grid-template-columns: var(--parasol-touch-target) minmax(0, 1fr) var(--parasol-touch-target);
		align-items: center;
		justify-items: center;
		min-height: var(--parasol-space-12);
		padding-inline: var(--parasol-space-1);
	}
	/* A phone: the page is a screen over the list's, which gives way a little as it comes, as the
	   app's own screens do. */
	@media (max-width: 719.98px) {
		.parasol-settings:not(.split) {
			position: relative;
		}
		.parasol-settings:not(.split) > .parasol-settings-list {
			transition: transform var(--parasol-duration-page) var(--parasol-ease-sheet);
			will-change: transform;
		}
		.parasol-settings-list[data-under] {
			transform: translateX(-25%);
		}
		.parasol-settings:not(.split) > .parasol-settings-page {
			position: absolute;
			inset: 0;
			background: var(--background);
			will-change: transform;
		}
	}
	/* A standalone field at the top of the list, not a bar control: a little rounder than the rows
	   under it, as Notion's is. */
	.parasol-settings-search {
		flex: 1;
		min-width: 0;
		--parasol-search-radius: var(--parasol-radius-8);
	}
	.parasol-settings-pages {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: none;
		padding: var(--parasol-space-2);
	}
	.parasol-settings-empty {
		margin: 0;
		padding: var(--parasol-space-4) var(--parasol-space-2);
		color: var(--muted-foreground);
	}
	.parasol-settings-title {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		flex: 1;
		min-width: 0;
	}
	.split .parasol-settings-title {
		padding-inline-start: var(--parasol-space-2);
	}
	.parasol-settings-crumbs {
		display: flex;
		align-items: center;
		gap: 2px;
		min-width: 0;
		font-size: var(--parasol-type-title);
		font-weight: 600;
	}
	.parasol-settings-crumb {
		flex: 0 4 auto;
		min-width: 3.5em;
		padding: 2px 6px;
		margin-inline-start: -6px;
		border: none;
		border-radius: var(--parasol-radius-6);
		background: transparent;
		font: inherit;
		font-weight: 500;
		color: var(--subtle-foreground);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		cursor: pointer;
	}
	@media (hover: hover) {
		.parasol-settings-crumb:hover {
			color: var(--foreground);
			background: var(--parasol-tint-hover);
		}
	}
	.parasol-settings-crumb:focus-visible {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset);
	}
	.parasol-settings-sep {
		flex: none;
		padding: 0 2px;
		color: var(--subtle-foreground);
	}
	.parasol-settings-here {
		min-width: 0;
		font-size: var(--parasol-type-title);
		font-weight: 600;
		color: var(--foreground);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.parasol-settings :global(.parasol-settings-close) {
		flex: none;
		margin-inline-start: auto;
		color: var(--muted-foreground);
	}
	/* Never sideways: the column keeps its rows (and their rings) inside, and a page's sub-pixel
	   rounding would otherwise leave a 1px horizontal scroll. */
	.parasol-settings-body {
		flex: 1;
		min-height: 0;
		overflow-x: hidden;
		overflow-y: auto;
		overscroll-behavior-y: none;
		padding: var(--parasol-space-4);
	}
	/* The scrollbar's room is kept while it's away (scrollbars.css), so nothing moves sideways when
	   it comes and goes; the end padding gives the gutter back, so with no scrollbar it looks the same. */
	@supports selector(::-webkit-scrollbar) {
		.parasol-settings-body {
			scrollbar-gutter: stable;
			padding-inline-end: calc(var(--parasol-space-4) - var(--parasol-scrollbar-gutter));
		}
	}
	/* A phone's scrollbar takes no room, so there is none to give back: the same margin on both sides. */
	@media (max-width: 719.98px) {
		.parasol-settings-body {
			scrollbar-gutter: auto;
			padding-inline: var(--parasol-space-3);
		}
	}
	.parasol-settings-body :global([data-search-miss]) {
		display: none;
	}
	:global(::highlight(parasol-setting-match)) {
		background-color: var(--parasol-tint-active);
		color: inherit;
	}
	/* A page is one centred column, as in Notion's settings, so a control stays near its name. Its
	   inline padding is the room a SettingRow reaches past its text (for the keyboard's highlight),
	   so a lit row stays inside the page: never under the scrollbar, never scrolling sideways. */
	.parasol-settings-column {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		box-sizing: border-box;
		max-width: calc(680px + 2 * var(--parasol-space-2));
		margin-inline: auto;
		padding-inline: var(--parasol-space-2);
	}
</style>
