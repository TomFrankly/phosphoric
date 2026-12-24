<!--
  Pick one thing from sources: the base IconPicker and PicturePicker are built on. A rail down the
  left lists the sources (plugins: @parasolui/ui/source-browser's BrowseSource), then Upload when the
  picker takes a file or an image's URL: drag a file in, choose one, or paste an image or its URL
  (⌘V, Ctrl+V off a Mac). The chosen source is searched in a SourceGrid beside
  the rail, a page at a time. The rail shows names where there's room (`names="auto"`, from 26rem)
  or only icons (`names="never"`), named in tooltips; it's left out when there's one tab.
  Keys stay in the search (SourceGrid has them): the arrows move across the grid in all four
  directions, and Shift+Tab goes straight back to the rail, whose ↑ ↓ change the source. ⌘[ and
  ⌘] (Ctrl off a Mac) go to the previous and next source from anywhere in it, search included.

    <SourceBrowser sources={mine} key={(it) => it.id} name={(it) => it.label} label="Icon"
      railLabel="Where the icon comes from" size={32} onpick={use}
      upload={{ about: 'PNG or SVG', onfile: store }} link={{ use: (address) => useAddress(address) }}>
      {#snippet tile(it)}<Icon value={it.value} />{/snippet}
    </SourceBrowser>

  Upload takes one file, or several at once when its rule allows more (`rule.maxFiles` above 1) and
  it has `onfiles`, which gets the clean files of one drop, paste or pick (a media library's); with
  `onfile` too, a single file still goes there.

  `remember` keeps the last tab on this device under that key; the browser opens on it. A file
  pasted anywhere in the browser goes to Upload; so does a URL pasted while Upload is open (outside
  a text field). Content only: put it in a host with a height.

  Every result has a menu: right-click it, press ⇧F10 or the context-menu key on the active one, or
  its ⋯ (`moreButton`); it closes back to where focus was. Its rows are actions (@parasolui/ui/source-browser's ItemAction): Look closer
  and Select, the picker's `actions`, the source's own `actions`, "Open on <source>" when the
  source has a `link` for it, and Copy attribution when it has a `credit`. Look closer is the
  picker's `onlook` (PicturePicker's lightbox), or else, with a `peek` snippet, a pane under the
  grid that shows the result large with its name, maker and licence. It stays open as the arrows
  move, so you can look along a row; Space or Escape close it, and the picker stays open.
-->
<script lang="ts" generics="T">
	import { tick, untrack, type Snippet } from 'svelte'
	import ParasolIcon from '../../icon.svelte'
	import * as Tabs from '../tabs'
	import { Button } from '../button'
	import SourceGrid from './source-grid.svelte'
	import { announce } from '../../announce'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { readPersisted } from '../../persisted.svelte'
	import { acceptOf, pasteHasFiles, rejectionMessage, takeFiles, type FileSource, type UploadRule } from '@parasolui/uploads'
	import * as ContextMenu from '../context-menu'
	import type { ContextMenuOpen } from '../context-menu'
	import { SvelteMap } from 'svelte/reactivity'
	import { isMacOs } from '../../shortcut-keys'
	import { kitHost } from '../../host'
	import { webHref } from '../value/fit'
	import { browse } from '../../source-browser/browse.svelte'
	import type { BrowseSource, BrowseView } from '../../source-browser/model'
	import * as DropdownMenu from '../dropdown-menu'
	import { actionRows, attribution, copyText, openLink, type ItemAction, type ItemActionContext, type ItemCredit } from '../../source-browser/actions'

	type Upload = {
		/** Under the drop zone: what files it takes. */
		about: string
		/** What files it takes, checked and cleaned by @parasolui/uploads. Default: one picture. */
		rule?: UploadRule
		/** Gets the file when one comes (a one-file rule keeps the first of several). */
		onfile?: (file: File) => void
		/** Gets the clean files of one drop, paste or pick when the rule takes more than one: always without `onfile`, only for two or more with it. */
		onfiles?: (files: File[]) => void
	}
	type Link = {
		/** Takes a pasted URL; throws, with a reason to show, when it won't do. */
		use: (address: string) => void | Promise<void>
		/** Under Upload's formats: what URLs work beyond an image's own. */
		about?: string
	}

	let {
		sources,
		source = $bindable(''),
		remember,
		names = 'auto',
		railLabel,
		upload = null,
		link = null,
		uploadFooter,
		onaddsource,
		key,
		name,
		chosen = null,
		onpick,
		tile,
		caption,
		size,
		columns,
		aspect,
		views,
		view = $bindable(),
		itemAspect,
		gap,
		pad,
		tooltips,
		label,
		noun = ['result', 'results'],
		autofocus = true,
		placeholder,
		emptyText,
		bar,
		failure,
		actions = [],
		moreButton = false,
		peek,
		onlook,
		'data-testid': testid = 'source-browser',
	}: {
		/** Where results come from, in the rail's order. */
		sources: BrowseSource<T>[]
		/** The rail's choice: a source's id, or 'upload'. The remembered one (or the first) when left out. */
		source?: string
		/** Keep the last tab on this device under this key. */
		remember?: string
		/** The rail shows names where there's room, or only icons. */
		names?: 'auto' | 'never'
		/** The rail's name for screen readers ("Where the icon comes from"). */
		railLabel: string
		/** Adds Upload to the rail: a drop zone that takes a file dropped, chosen or pasted, and what to do with it. Default: null (no Upload). */
		upload?: Upload | null
		/** Lets Upload take a pasted image URL too: what to do with it and which URLs work. */
		link?: Link | null
		/** Under Upload's drop zone: the uploaded or linked image in use, with Remove. */
		uploadFooter?: Snippet
		/** "Add a source…" under the rail. */
		onaddsource?: () => void
		/** A result's unique key: matched against `chosen`. */
		key: (item: T) => string
		/** A result's name: read out, and its tooltip. */
		name: (item: T) => string
		/** The key of the result in use: marked as chosen. */
		chosen?: string | null
		/** Called with the picked result and the source it came from. */
		onpick: (item: T, source: BrowseSource<T>) => void
		/** Draws a result inside its tile. */
		tile: Snippet<[T]>
		/** A line under each tile (a credit the source's terms ask to show): SourceGrid's `caption`. */
		caption?: Snippet<[T]>
		/** Tiles at least this wide (px): as many columns as fit, widened to fill the row. */
		size?: number
		/** Or this many columns, filling the width. */
		columns?: number
		/** A tile's width over its height. Default: 1. */
		aspect?: number
		/** Ways to lay out the results, in a View Options menu right of the search; the first is the default. */
		views?: readonly BrowseView[]
		/** The view in use: one of `views`' ids. Bindable. */
		view?: string
		/** A result's width over its height, for a masonry view. */
		itemAspect?: (item: T) => number | undefined
		/** Space between tiles (px). Default: 2. */
		gap?: number
		/** Space around the grid (px). Default: 8. */
		pad?: number
		/** Names each tile in a tooltip (icons); turn it off when tiles show their own names (pictures). Default: true. */
		tooltips?: boolean
		/** The grid's name: the listbox's label. */
		label: string
		/** What one result is called, for the count read out. */
		noun?: [string, string]
		/** Focuses the search when it mounts (not on touch screens). Default: true. */
		autofocus?: boolean
		/** The search's placeholder. Default: the source's hint, else "Search <name>". */
		placeholder?: (source: BrowseSource<T>) => string
		/** What shows for no results. Default: the source's `idle` for an empty search, else "No <noun> for “…”". */
		emptyText?: (source: BrowseSource<T>, query: string) => string
		/** Beside the search, at its height (Color, Remove). */
		bar?: Snippet<[BrowseSource<T>]>
		/** What shows when a source fails, in place of its message and Try again (a key to add). */
		failure?: Snippet<[Error, BrowseSource<T>, () => void]>
		/** The picker's own actions on a result, for every source (see @parasolui/ui/source-browser's ItemAction). */
		actions?: readonly ItemAction<T>[]
		/** A ⋯ on each tile (pointed at, or the active one) that opens its menu. For big tiles: pictures. */
		moreButton?: boolean
		/** A result drawn large, for the Look closer pane under the grid. */
		peek?: Snippet<[T]>
		/** Look closer done by the picker itself (a lightbox), in place of the pane. */
		onlook?: (item: T, tile: HTMLElement | null) => void
		/** Test id on the browser's root; its parts get it with a suffix (`-peek-select`). Default: 'source-browser'. */
		'data-testid'?: string
	} = $props()

	const viewNow = $derived(views?.find((v) => v.id === view) ?? views?.[0])
	const tabs = $derived([...sources.map((s) => s.id), ...(upload || link ? ['upload'] : [])])
	const rail = $derived(tabs.length > 1)
	// The remembered tab, else the first (once, as it opens).
	untrack(() => {
		if (source) return
		const last = remember ? readPersisted<string>(remember, '') : ''
		source = last && tabs.includes(last) ? last : (tabs[0] ?? '')
	})
	const tab = $derived(tabs.includes(source) ? source : (tabs[0] ?? ''))
	const current = $derived(sources.find((s) => s.id === tab))
	function choose(v: string) {
		if (v === source) return
		source = v
		query = ''
		if (!remember) return
		try {
			localStorage.setItem(remember, JSON.stringify(v))
		} catch {
			// Remembering is a convenience.
		}
	}

	/**
	 * ⌘[ and ⌘] (Ctrl off a Mac) go to the previous and next tab on the rail, wrapping, from
	 * anywhere in the browser; the search (or Upload's Choose a file…) takes focus.
	 */
	function switchKey(e: KeyboardEvent) {
		if (!rail || e.altKey || e.shiftKey || e.isComposing) return
		const mod = isMacOs(kitHost().os?.()) ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
		const step = e.code === 'BracketRight' || e.key === ']' ? 1 : e.code === 'BracketLeft' || e.key === '[' ? -1 : 0
		if (!mod || !step) return
		e.preventDefault()
		e.stopPropagation()
		const n = tabs.length
		const to = tabs[(tabs.indexOf(tab) + step + n) % n]
		choose(to)
		focusPane(to)
	}

	/** Puts focus where `to`'s pane starts: its search, or Upload's Choose a file…. */
	function focusPane(to: string) {
		void tick().then(() => {
			const target = to === 'upload' ? `${testid}-choose` : `${testid}-grid-search`
			root?.querySelector<HTMLElement>(`[data-testid="${target}"]`)?.focus({ preventScroll: true })
		})
	}

	/** A source clicked on the rail: its search takes focus, ready to type in (not on a touch screen,
	 *  where that would bring up the keyboard). The arrow keys move along the rail and leave focus there. */
	function clicked(e: MouseEvent, to: string) {
		if (e.detail === 0 || matchMedia('(pointer: coarse)').matches) return
		focusPane(to)
	}

	let query = $state('')
	const b = browse<T>({ source: () => current, query: () => query, key: (it) => key(it), chosen: () => chosen, noun: () => noun })
	/** Searches the source again from the top (its list changed: Recent). */
	export function refresh() {
		b.refresh()
	}

	let root = $state<HTMLElement | null>(null)
	/** The rail shows icons only: names go in tooltips. */
	let wideEnough = $state(false)
	const narrow = $derived(names === 'never' || !wideEnough)
	$effect(() => {
		if (!root || names === 'never') return
		const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
		const ro = new ResizeObserver(([e]) => (wideEnough = e.contentRect.width >= 26 * rem))
		ro.observe(root)
		return () => ro.disconnect()
	})

	// ── Upload: a file dropped, chosen or pasted, or a pasted image URL ──
	let fileInput = $state<HTMLInputElement | null>(null)
	let over = $state(false)
	let uploadError = $state<string | null>(null)
	const PICTURE: UploadRule = { kinds: ['image', 'svg'], maxFiles: 1 }
	const rule = $derived(upload?.rule ?? PICTURE)
	/** Several files at once: the rule takes more than one and the app takes a list. */
	const several = $derived(!!upload?.onfiles && (rule.maxFiles ?? Infinity) > 1)
	const pasteKeys = $derived(isMacOs(kitHost().os?.()) ? '⌘V' : 'Ctrl+V')
	const dropText = $derived(
		upload && link ? `Drag ${several ? 'files' : 'a file'} here, or paste an image or image URL with ${pasteKeys}` : upload ? `Drag ${several ? 'files' : 'a file'} here, or paste an image with ${pasteKeys}` : `Paste an image URL with ${pasteKeys}`,
	)
	async function useFile(from: FileSource) {
		if (!upload) return
		const { files, rejected } = await takeFiles(from, several ? rule : { ...rule, maxFiles: 1 })
		// One file: a turned-away one only matters when nothing came through (takeFile's way).
		uploadError = several || !files.length ? rejectionMessage(rejected) : null
		if (uploadError) announce(uploadError, { assertive: true })
		if (!files.length) return
		// One file goes to onfile when there is one (an app that picks what it uploaded), more to onfiles.
		if (files.length > 1 || !upload.onfile) upload.onfiles?.(files)
		else upload.onfile(files[0])
	}
	/** A URL in what was pasted: a link, its text, or a copied web image's address. */
	function pastedUrl(e: ClipboardEvent): string | null {
		const d = e.clipboardData
		if (!d) return null
		const uri = d.getData('text/uri-list').split(/\r?\n/).find((l) => l && !l.startsWith('#'))
		const text = (uri || d.getData('text/plain')).trim()
		if (/^[a-z][\w+.-]*:\/\/\S+$/i.test(text)) return text
		const src = /<img[^>]+src=["']([^"']+)["']/i.exec(d.getData('text/html'))?.[1]
		return src && /^https?:\/\//i.test(src) ? src : null
	}
	const editable = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
	function onpaste(e: ClipboardEvent) {
		if (upload && pasteHasFiles(e)) {
			e.preventDefault()
			void useFile(e)
			return
		}
		if (tab !== 'upload' || editable(e.target)) return
		const url = link ? pastedUrl(e) : null
		e.preventDefault()
		if (url) void useLink(url)
		else announce((uploadError = link ? 'Paste an image or an image URL' : 'Paste an image'), { assertive: true })
	}
	// While Upload is open, a paste outside the browser (focus left on the page) counts too.
	$effect(() => {
		if (tab !== 'upload') return
		const outside = (e: ClipboardEvent) => {
			if (!root?.contains(e.target as Node)) onpaste(e)
		}
		document.addEventListener('paste', outside)
		return () => document.removeEventListener('paste', outside)
	})
	let linking = $state(false)
	async function useLink(url: string) {
		if (!link) return
		uploadError = null
		linking = true
		try {
			await link.use(url)
		} catch (e) {
			uploadError = e instanceof Error ? e.message : 'That URL didn’t work.'
			announce(uploadError, { assertive: true })
		} finally {
			linking = false
		}
	}

	// ── A result's menu and Look closer ──
	const tileOf = (item: T) => root?.querySelector<HTMLElement>(`[data-testid="${testid}-grid-tile"][data-key="${CSS.escape(key(item))}"]`) ?? null
	let menuAt = $state<ContextMenuOpen | null>(null)
	let menuFor = $state<unknown>(undefined)
	/** Look closer went to the picker's own view (the lightbox): the closing menu leaves focus there. */
	let lookedAway = false
	let peeking = $state.raw<T | null>(null)
	const canLook = $derived(!!onlook || !!peek)
	function look(item: T, tile: HTMLElement | null = tileOf(item)) {
		if (onlook) {
			lookedAway = true
			onlook(item, tile)
		} else if (peek) peeking = item
	}
	// A new list (another search, another source) ends Look closer.
	$effect(() => {
		void b.version
		void current
		peeking = null
	})
	function openMenu(item: T, at: HTMLElement | { x: number; y: number }, keyboard: boolean) {
		lookedAway = false
		menuAt = { at, value: item, keyboard, returnTo: keyboard && document.activeElement instanceof HTMLElement ? document.activeElement : null }
		if (current) void creditOf(item, current)
	}

	/** What each result's source says about who made it; null once known to be nothing. */
	const credits = new SvelteMap<string, ItemCredit | null>()
	const creditKey = (item: T, s: BrowseSource<T>) => `${s.id} ${key(item)}`
	async function creditOf(item: T, s: BrowseSource<T>): Promise<ItemCredit | null> {
		const k = creditKey(item, s)
		if (credits.has(k)) return credits.get(k)!
		if (!s.credit) return null
		let c: ItemCredit | null = null
		try {
			const got = await s.credit(item)
			c = got ? { title: name(item), source: s.name, url: s.link?.(item), ...got } : null
		} catch {
			c = null
		}
		credits.set(k, c)
		return c
	}
	const knownCredit = (item: T, s: BrowseSource<T>) => credits.get(creditKey(item, s))
	// The pane shows the credit once it's known.
	$effect(() => {
		if (peeking && current) void creditOf(peeking, current)
	})

	const ctx = (s: BrowseSource<T>): ItemActionContext<T> => ({
		source: s,
		pick: (it) => onpick(it, s),
		look: (it) => look(it),
		refresh: () => b.refresh(),
		say: (text) => announce(text),
	})
	/** Look closer and Select, for every picker. */
	const pickerBuiltIns = $derived<ItemAction<T>[]>([
		...(canLook ? [{ id: 'browse.look', label: 'Look closer', icon: 'lucide:eye', keys: ['Space'], section: 'look' as const, run: (it: T) => look(it) }] : []),
		{ id: 'browse.select', label: 'Select', icon: 'lucide:check', section: 'pick', run: (it, c) => c.pick(it) },
	])
	/** "Open on Lucide" and Copy attribution, from what the source says about a result. */
	function sourceBuiltIns(s: BrowseSource<T>): ItemAction<T>[] {
		const out: ItemAction<T>[] = []
		if (s.credit)
			out.push({
				id: 'browse.credit',
				label: 'Copy attribution',
				icon: 'lucide:quote',
				section: 'copy',
				when: (it) => knownCredit(it, s) !== null,
				run: async (it, c) => {
					const credit = await creditOf(it, s)
					if (!credit) return c.say('There’s no attribution for this one')
					const { text, html } = attribution(credit)
					c.say((await copyText(text, html)) ? 'Attribution copied' : 'Couldn’t copy the attribution')
				},
			})
		if (s.link)
			out.push({
				id: 'browse.link',
				label: (it) => `Open on ${(typeof s.linkName === 'function' ? s.linkName(it) : s.linkName) ?? s.name}`,
				icon: 'lucide:external-link',
				section: 'open',
				when: (it) => !!s.link!(it),
				run: (it) => openLink(s.link!(it)!),
			})
		return out
	}
	const menuItem = $derived(menuFor as T | undefined)
	const rows = $derived(menuItem !== undefined && current ? actionRows(menuItem, pickerBuiltIns, actions, sourceBuiltIns(current), current.actions) : [])
	let menuOpen = $state(false)
	/** Space is Look closer's key, as the menu shows: it runs from anywhere in the menu, with or without a row highlighted. */
	function spaceLooks(e: KeyboardEvent) {
		if (e.key !== ' ' || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !canLook || menuItem === undefined) return
		if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
		e.preventDefault()
		e.stopPropagation()
		const it = menuItem
		menuOpen = false
		look(it)
	}
	function runRow(a: ItemAction<T>) {
		if (menuItem === undefined || !current) return
		void a.run(menuItem, ctx(current))
	}

	const emptyFor = (s: BrowseSource<T>) => emptyText?.(s, query.trim()) ?? (query.trim() ? `No ${noun[1]} for “${query.trim()}”` : (s.idle ?? `No ${noun[1]}`))
	const placeholderFor = (s: BrowseSource<T>) => placeholder?.(s) ?? s.hint ?? `Search ${s.name}`
</script>

<ContextMenu.Root bind:open={menuOpen} bind:value={menuFor} onOpenChange={(open) => !open && (menuAt = null)}>
	<ContextMenu.Open at={menuAt} />
	<ContextMenu.Content class="min-w-56" data-testid="{testid}-menu" onCloseAutoFocus={(e: Event) => lookedAway && e.preventDefault()} onkeydowncapture={spaceLooks}>
		{#each rows as row, i (('action' in row ? row.action.id : '-') + i)}
			{#if 'action' in row}
				<ContextMenu.Item data-action={row.action.id} variant={row.action.danger ? 'destructive' : 'default'} onSelect={() => runRow(row.action)}>
					{#if row.icon}<ParasolIcon name={row.icon} />{/if}{row.label}{#if row.action.keys?.length}<ContextMenu.Shortcut keys={row.action.keys} />{/if}
				</ContextMenu.Item>
			{:else}
				<ContextMenu.Separator />
			{/if}
		{/each}
	</ContextMenu.Content>
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div bind:this={root} class="parasol-source-browser" class:names={names === 'auto'} data-testid={testid} {onpaste} onkeydown={switchKey}>
	<Tabs.Root look="parasol" value={tab} onValueChange={choose} orientation="vertical" class="parasol-source-body">
		{#if rail}
			<div class="parasol-source-rail">
				<Tabs.List look="parasol" class="parasol-source-tabs" aria-label={railLabel}>
					{#each sources as s (s.id)}
						<Tabs.Trigger look="parasol" value={s.id} class="parasol-source-tab parasol-focus-inset" aria-label={s.name} data-testid="{testid}-source-{s.id}" onclick={(e: MouseEvent) => clicked(e, s.id)} {@attach narrow && shellTooltip(s.name)}>
							<ParasolIcon name={s.icon} />{#if names === 'auto'}<span class="parasol-source-tab-name">{s.short ?? s.name}</span>{/if}
						</Tabs.Trigger>
					{/each}
					{#if upload || link}<div class="parasol-source-rail-line" aria-hidden="true"></div>
						<Tabs.Trigger look="parasol" value="upload" class="parasol-source-tab parasol-focus-inset" aria-label="Upload" data-testid="{testid}-tab-upload" onclick={(e: MouseEvent) => clicked(e, 'upload')} {@attach narrow && shellTooltip('Upload')}>
							<ParasolIcon name="lucide:upload" />{#if names === 'auto'}<span class="parasol-source-tab-name">Upload</span>{/if}
						</Tabs.Trigger>
					{/if}
				</Tabs.List>
				{#if onaddsource}
					<button type="button" class="parasol-source-tab parasol-source-add parasol-focus-inset" aria-label="Add a source" onclick={onaddsource} data-testid="{testid}-add-source" {@attach narrow && shellTooltip('Add a source')}>
						<ParasolIcon name="lucide:plus" />{#if names === 'auto'}<span class="parasol-source-tab-name">Add a source…</span>{/if}
					</button>
				{/if}
			</div>
		{/if}

		{#if current}
			<!-- One pane for whichever source is chosen: the grid stays, its results change. -->
			<!-- Not a Tab stop of its own: Shift+Tab from the search goes straight to the rail. -->
			<Tabs.Content value={current.id} class="parasol-source-pane" tabindex={-1}>
				<SourceGrid
					groups={b.groups}
					version={b.version}
					{key}
					{name}
					{chosen}
					onpick={(it) => current && onpick(it, current)}
					{tile}
					{caption}
					{size}
					{columns}
					aspect={viewNow?.aspect ?? aspect}
					masonry={!!viewNow?.masonry}
					{itemAspect}
					{gap}
					{pad}
					{tooltips}
					bind:query
					placeholder={placeholderFor(current)}
					searchLabel={placeholderFor(current) === `Search ${current.name}` ? undefined : `Search ${current.name}`}
					{label}
					{autofocus}
					busy={b.busy}
					more={b.more}
					loadingMore={b.loadingMore}
					error={failure ? null : (b.error?.message ?? null)}
					moreError={b.moreError}
					onretry={b.retry}
					onmore={b.next}
					emptyText={emptyFor(current)}
					empty={failure && b.error ? failed : undefined}
					bar={bar || (views && views.length > 1) ? barHere : undefined}
						menu={moreButton ? more : undefined}
						onmenu={openMenu}
						onlook={canLook ? (it, tile) => look(it, tile) : undefined}
						looking={!!peeking}
						onlookend={() => (peeking = null)}
						onactive={(it) => peeking && (peeking = it)}
						footer={peeking && peek ? peekPane : undefined}
						data-testid="{testid}-grid" />
			</Tabs.Content>
		{/if}

		{#if upload || link}
			<Tabs.Content value="upload" class="parasol-source-pane parasol-source-pad" tabindex={-1}>
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					class="parasol-source-drop"
					class:over
					data-testid="{testid}-drop"
					ondragover={(e) => upload && (e.preventDefault(), (over = true))}
					ondragleave={() => (over = false)}
					ondrop={(e) => {
						if (!upload) return
						e.preventDefault()
						over = false
						void useFile(e)
					}}>
					<ParasolIcon name={linking ? 'lucide:loader-circle' : 'lucide:upload'} class="size-5 text-muted-foreground {linking ? 'animate-spin' : ''}" />
					<span>{linking ? 'Getting the image…' : dropText}</span>
					{#if upload}
						<Button size="sm" onclick={() => fileInput?.click()} data-testid="{testid}-choose">{several ? 'Choose files…' : 'Choose a file…'}</Button>
						<input bind:this={fileInput} type="file" multiple={several} accept={acceptOf(rule.kinds)} hidden onchange={(e) => void useFile(e)} data-testid="{testid}-file" />
					{/if}
				</div>
				{#if uploadError}<p class="parasol-source-about text-destructive-text" role="alert" data-testid="{testid}-upload-error">{uploadError}</p>{/if}
				{#if upload?.about}<p class="parasol-source-about">{upload.about}</p>{/if}
				{#if link?.about}<p class="parasol-source-about">{link.about}</p>{/if}
				{#if uploadFooter}{@render uploadFooter()}{/if}
			</Tabs.Content>
		{/if}
	</Tabs.Root>
</div>
</ContextMenu.Root>

{#snippet failed()}
	{#if failure && b.error && current}{@render failure(b.error, current, b.retry)}{/if}
{/snippet}
{#snippet more(it: T)}
	<ContextMenu.Grip label="{name(it)} actions" icon="lucide:ellipsis" value={it} tabindex={-1} class="parasol-source-more" data-testid="{testid}-more" onclick={() => ((lookedAway = false), current && void creditOf(it, current))} />
{/snippet}
{#snippet peekPane()}
	{#if peeking && peek && current}
		{@const it = peeking}
		{@const credit = knownCredit(it, current)}
		<div class="parasol-source-peek" role="region" aria-label="Look closer" data-testid="{testid}-peek">
			<div class="parasol-source-peek-art">{@render peek(it)}</div>
			<div class="parasol-source-peek-text">
				<div class="parasol-source-peek-name" aria-live="polite">{name(it)}</div>
				<div class="parasol-source-peek-meta" data-testid="{testid}-peek-credit">
					{#if credit?.author}{#if webHref(credit.authorUrl)}<a href={webHref(credit.authorUrl)} target="_blank" rel="noopener noreferrer">{credit.author}</a>{:else}{credit.author}{/if}{:else}{credit?.source ?? current.name}{/if}{#if credit?.license}{' · '}{#if webHref(credit.licenseUrl)}<a href={webHref(credit.licenseUrl)} target="_blank" rel="noopener noreferrer">{credit.license}</a>{:else}{credit.license}{/if}{/if}
				</div>
				<div class="parasol-source-peek-hint">Space to close · arrows to look along</div>
			</div>
			<div class="parasol-source-peek-buttons">
				<Button size="sm" variant="outline" onpointerdown={(e: PointerEvent) => e.preventDefault()} onclick={() => current && onpick(it, current)} data-testid="{testid}-peek-select">Select</Button>
				<button type="button" class="parasol-source-peek-close parasol-focus" aria-label="Close" onpointerdown={(e) => e.preventDefault()} onclick={() => (peeking = null)} data-testid="{testid}-peek-close" {@attach shellTooltip('Close (Space)')}><ParasolIcon name="lucide:x" class="size-3.5" /></button>
			</div>
		</div>
	{/if}
{/snippet}
{#snippet barHere()}
	{#if bar && current}{@render bar(current)}{/if}
	{#if views && views.length > 1 && viewNow}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<button {...props} type="button" class="parasol-source-side parasol-focus" aria-label="View Options" data-testid="{testid}-views" {@attach shellTooltip('View Options')}>
						<ParasolIcon name="lucide:sliders-horizontal" class="size-4" />
					</button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="min-w-44" data-testid="{testid}-views-menu">
				<DropdownMenu.Label>Layout</DropdownMenu.Label>
				<DropdownMenu.RadioGroup value={viewNow.id} onValueChange={(v) => (view = v)}>
					{#each views as v (v.id)}
						<DropdownMenu.RadioItem value={v.id} data-testid="{testid}-view-{v.id}">{v.label}</DropdownMenu.RadioItem>
					{/each}
				</DropdownMenu.RadioGroup>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/if}
{/snippet}

<style>
	/* Beside the search, at its height: a search field's border, as the icon picker's Color. */
	.parasol-source-side {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 2rem;
		height: 2rem;
		border: 1px solid var(--border-subtle);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		cursor: pointer;
		&[aria-expanded='true'] {
			border-color: var(--input-hover);
			background: var(--parasol-tint-hover);
			color: var(--foreground);
		}
		@media (hover: hover) {
			&:hover {
				border-color: var(--input-hover);
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
	}
	.parasol-source-browser {
		display: flex;
		flex-direction: column;
		min-height: 0;
		height: 100%;
		width: 100%;
		container-type: inline-size;
	}
	.parasol-source-browser :global(.parasol-source-body) {
		display: flex;
		flex: 1;
		min-height: 0;
	}
	/* The rail: sources, then Upload and Link, with the switchers' fills (rule 82). */
	.parasol-source-rail {
		display: flex;
		flex: none;
		flex-direction: column;
		gap: 1px;
		width: 2.75rem;
		padding: var(--parasol-space-2) var(--parasol-space-1);
		overflow-y: auto;
		overscroll-behavior-y: none;
		box-shadow: inset -1px 0 0 var(--border-subtle);
	}
	.names .parasol-source-rail {
		width: 9rem;
		padding-inline: var(--parasol-space-1-5);
	}
	.parasol-source-browser :global(.parasol-source-tabs) {
		display: flex;
		flex-direction: column;
		gap: 1px;
		width: 100%;
		height: auto;
		padding: 0;
	}
	.parasol-source-browser :global(.parasol-source-tab) {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		gap: var(--parasol-space-2);
		width: 100%;
		height: var(--parasol-control-h-md);
		padding: 0;
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		text-align: start;
		white-space: nowrap;
		cursor: pointer;
	}
	.names :global(.parasol-source-tab) {
		justify-content: flex-start;
		padding: 0 var(--parasol-space-2);
	}
	@media (hover: hover) {
		.parasol-source-browser :global(.parasol-source-tab:hover:not([data-state='active'])) {
			background: var(--parasol-tint-hover);
			color: var(--foreground);
		}
	}
	.parasol-source-browser :global(.parasol-source-tab[data-state='active']) {
		background: var(--parasol-tint-active);
		color: var(--foreground);
	}
	.parasol-source-browser :global(.parasol-source-tab svg) {
		flex: none;
		width: 1rem;
		height: 1rem;
	}
	.parasol-source-tab-name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.parasol-source-rail-line {
		flex: none;
		height: 1px;
		margin: var(--parasol-space-1) var(--parasol-space-2);
		background: var(--border-subtle);
	}
	/* Narrow: icons only, named in tooltips. */
	@container (width < 26rem) {
		.names .parasol-source-rail {
			width: 2.75rem;
			padding-inline: var(--parasol-space-1);
		}
		.parasol-source-tab-name {
			display: none;
		}
		.names :global(.parasol-source-tab) {
			justify-content: center;
			padding: 0;
		}
	}
	.parasol-source-browser :global(.parasol-source-pane) {
		display: flex;
		flex: 1;
		min-width: 0;
		flex-direction: column;
		min-height: 0;
	}
	.parasol-source-browser :global(.parasol-source-pad) {
		gap: var(--parasol-space-2);
		padding: var(--parasol-space-2);
	}
	.parasol-source-drop {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--parasol-space-2);
		min-height: 9rem;
		padding: var(--parasol-space-4);
		border-radius: var(--parasol-radius-8);
		text-align: center;
		text-wrap: balance;
		background: var(--parasol-tint-hover);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		&.over {
			background: var(--parasol-tint-active);
			color: var(--foreground);
		}
	}
	/* A tile's ⋯: top right on a picture, with a popover's fill so it shows on any picture. */
	.parasol-source-browser :global(.parasol-source-more) {
		width: 1.5rem;
		height: 1.5rem;
		border: 1px solid var(--border);
		background: var(--popover);
		color: var(--muted-foreground);
		box-shadow: var(--parasol-elevation-popover);
	}
	/* Look closer: the result large under the grid, with its name, maker and licence. */
	.parasol-source-peek {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--parasol-space-3);
		padding: var(--parasol-space-2) var(--parasol-space-2) var(--parasol-space-2) var(--parasol-space-3);
		box-shadow: inset 0 1px 0 var(--border-subtle);
	}
	.parasol-source-peek-art {
		display: grid;
		flex: none;
		place-items: center;
		width: 4.5rem;
		height: 4.5rem;
		border-radius: var(--parasol-radius-8);
		background: var(--parasol-tint-hover);
		overflow: hidden;
	}
	.parasol-source-peek-text {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		font-size: var(--parasol-type-label);
		> div {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		a {
			color: inherit;
			text-decoration: underline;
			text-decoration-color: var(--border);
			@media (hover: hover) {
				&:hover {
					color: var(--foreground);
				}
			}
		}
	}
	.parasol-source-peek-name {
		color: var(--foreground);
		font-size: var(--parasol-type-body);
		font-weight: 500;
	}
	.parasol-source-peek-meta {
		color: var(--muted-foreground);
	}
	.parasol-source-peek-hint {
		color: var(--subtle-foreground);
	}
	/* A narrow picker: a smaller picture, the credit on two lines, no hint (Close's tooltip says Space). */
	@container (width < 20rem) {
		.parasol-source-peek {
			gap: var(--parasol-space-2);
		}
		.parasol-source-peek-art {
			width: 3.5rem;
			height: 3.5rem;
		}
		.parasol-source-peek-text > .parasol-source-peek-meta {
			display: -webkit-box;
			-webkit-box-orient: vertical;
			-webkit-line-clamp: 2;
			line-clamp: 2;
			white-space: normal;
		}
		.parasol-source-peek-hint {
			display: none;
		}
	}
	.parasol-source-peek-buttons {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--parasol-space-1);
		align-self: flex-start;
	}
	.parasol-source-peek-close {
		display: grid;
		place-items: center;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		cursor: pointer;
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
	}
	.parasol-source-about {
		margin: 0;
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
</style>
