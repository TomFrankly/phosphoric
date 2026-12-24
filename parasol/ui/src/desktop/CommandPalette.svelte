<!--
  The command palette: every action in the app's ActionRegistry (actions.ts) that can run now,
  searchable, with its shortcut beside it, and the lists the app provides (`actions.provide`, asked
  for each time the palette opens) searched along with them. ⌘K is the usual way in; the app
  registers that action itself and binds `open`. Extra `items` are listed after the actions.
  `finds` are too many to list (every entry of a catalog): they show only once something is typed,
  after the rest, at most FIND_LIMIT of them.

  A real combobox (rule 26): focus stays in the field, ↑ ↓ move the highlight, ↵ runs it, Esc
  clears what's typed, then steps back out of a page, then closes. An action that can't run now is
  left out. The pointer highlights a row only after it really moves (rule 21, pointerIntent).
  The field has focus the moment the palette is drawn (in the same turn as ⌘K, not a frame later),
  so keys typed straight after ⌘K go into it, never into the page behind.
  Focus goes back to where it was when the palette closes; closing has no exit animation, so the
  palette is gone the moment a command runs.

  Search (palette-search.ts): every word must match; the name itself ranks first, then an alias
  that is the search ("publish" finds Publish, then Go live), then a name that starts with it, then
  a word that does or the name's initials ("rm" finds Reader mode), then inside a word (from three
  letters: one letter finds only word starts), then group or alias matches, then
  names that have the typed letters in order ("mvf" finds Move to flow; flourish 108). Rows that
  match as well go by how often they were run from here (`<remember>:uses`), a `suggested` action
  before them, and an action marked `searchLast` (a Settings page), or a row found on a page (a
  theme), after the commands you can run. The letters that matched are bold.
  While provided lists or a search page's answer are still coming after 300ms, a quiet loading row
  ("Loading…", "Searching…") sits at the list's end; the last answer stays until the next comes,
  and "Nothing matches" waits until there is an answer. From the commands a search is one
  flat list with each row's group (where it lives) muted on the right, and it finds what is on
  every page too, by the item's own name. A row found only by an alias shows that word. A search
  that finds nothing offers the registry's no-match rows (`actions.provideNoMatch`).

  What leads: `first` items, then with something selected (the registry's `context`) its actions
  under its name, otherwise the `suggested` actions under Suggested and the last three things run from here (`remember` names where they are
  kept; without it there is no Recent). A pick on a page is remembered as `<page action>/<item>`.
  Opening a page, a no-match row and an action marked `noRecent` aren't remembered. With
  `leadWith="used"` the three run most often lead instead, under Frequently used (macOS's name for
  it in the Character Viewer); a tie goes to the one run more lately. The counts are kept beside
  the recent ids (`<remember>:uses`), so switching between the two loses nothing.

  Pages: an action with a `page` opens its items in place of the commands (a chevron marks it).
  The field's placeholder becomes the page's name, a back button replaces the search icon, and the
  field searches the page. Items with a `preview` show the highlighted one's in a pane on the right
  (PalettePreview.svelte; hidden while the palette is narrower than 40rem, so the list keeps its
  room): drawn pictures are drawn 70ms after the highlight rests, kept while the palette is open,
  the last picture stays until the new one is ready, and the rows either side are drawn ahead in
  idle time. A preview's `load` (a page's text from a server) is asked for the highlighted row at
  once and the three rows either side in idle time, kept while the palette is open, and never
  waited on: the pane draws what it has and the rest fills in after it. On a search page the words
  typed are bold in the rows' names and the preview's text. A page with `pageView: 'tiles'` is a grid of pictures instead: ← →
  step a tile, ↑ ↓ go to the nearest tile in the row above or below, and pictures fill in during
  idle time, the tiles in view first. `pageView: 'gallery'` is the same grid as GalleryPicker's
  cards in their groups: the action's `card` draws each one's picture (ThemeSwatch's `themeCard`),
  with the item's icon, name and a check on the `current` one. An item marked `wide` is a plain row
  across the grid (Set theme…'s Customize look).

  One bar for everything: a page can be a picker whose rows try themselves while
  highlighted (`Item.live`, for something calm to try; never a theme on the whole window, which
  flashes as the highlight moves), opening on the row in force
  (`current`, checked) and put back by the action's `restore` when it is left without a choice.
  A page can be a search (`Action.search`): what's typed is answered by the app (documents by
  their text), with `page`'s rows shown before anything is typed. `at` opens the palette straight
  on a page, so ⌘⇧F (Search documents) and Set theme… keep the one bar rather than a bar of their
  own. `query` opens it with text in the field as if typed (with `at`, in that page's field once it
  shows), so a no-match row's "Search documents for “…”" carries what was typed. ThemeState's
  `themeAction` is the kit's Set theme… page. `searchIn` names a search page that a search among
  the commands leads into: its last row is "Search workspace for “…”", which opens the page with
  the text carried over (and is offered when nothing matches); with a low `findLimit` the app's
  `finds` are then a few top hits above it. A search page's `page` rows (where it starts) are left
  out of a search among the commands with `pageSearched: false`.

  The list follows rule 20: its ends fade while rows are clipped there (listFade), and a row picked
  with the keys is kept the fade's height plus a row from the edge it moves toward, headings or not
  (revealRow; a row of tiles scrolls as one); hover never scrolls. Keys are list-keys.ts: PageUp /
  PageDown move by the rows that fit less one, ⌘↑ / ⌘↓ (Ctrl on Windows and Linux) go to the first and last row, and so
  do Home / End while the field is empty (or with Ctrl). Typing puts the highlight and the list back
  at the top. A footer of key chips says what ↵ and Esc do now, and ⌘↵ when the highlighted row has
  another way to run (`Item.alt`: a found document's Open in new tab; ⌘-click does the same). A long list draws only the lines
  near the view (rule 86, virtual.ts's `windowOfTops`; a line is a heading, a row or a row of
  tiles), and a key that moves to a row not drawn yet scrolls to it from the numbers (`revealSpan`).

  Intent: an action's or item's `prepare` is called when the highlight comes to its
  row, so the app gets ready to run it (Paper mode loads its desk picture) before it is chosen.

  Category colors: an action's or item's `hue`, or its group's in `hues`
  (a group → hue map, or a function), draws its icon in the hue's text color on a small tile of the
  hue's tint (@parasolui/tokens/hues, so it holds in every theme). Only the commands and the app's lists
  are colored; a page's rows (found documents, themes) keep their own icons. While any row is
  colored, every row's icon takes the tile's width, so names line up, and a search's group follows
  the name (an alias or hint stays at the right). Without hues, rows look as they always have.

  Inside a container: by default the scrim covers the window and the palette is centered on it.
  With `container` (an element, or 'parent' for the element the palette is placed in) both are
  drawn inside that element instead, sized and centered to it, and the page around it keeps
  scrolling: an app shown in a frame on a larger page gets its palette over the app, not the page.
  The container must be positioned (`position: relative` or the like) and clip its content.

  A phone's search screen (`screen`): the same search, filling its container (or the window) with
  the field at the top and Cancel at its end, as iOS's and Notion's search screens are; no scrim,
  no previews and no footer of key chips. Open it from a TabBar's Search tab or DesktopShell's
  `onsearch` field on a narrow shell.

  A row shows its shortcut as key caps, and a second shortcut after a small "or". Key tips:
  with `tips` (a Tips, @parasolui/ui/tips), running a command from here that has a shortcut shows its
  keys once in a toast ("Bold has a shortcut ⌘B"), once per command; the tip is PALETTE_KEY_TIP in
  the app's list of every tip (TipList).

    <CommandPalette bind:open bind:at {actions} placeholder="Search commands and pages" remember="app:palette-recent" />
-->
<script lang="ts">
	import { untrack } from 'svelte'
	import { Dialog as DialogPrimitive } from 'bits-ui'
	import DialogPortal from '../components/dialog/dialog-portal.svelte'
	import { dialogScrollLock } from '../root-hold'
	import { resultsAnnouncer } from '../announce'
	import { backLayer } from '../back-layer.svelte'
	import ParasolIcon from '../icon.svelte'
	import Icon from '../components/icon-picker/icon.svelte'
	import type { IconValue } from '../icon-value/value'
	import ShortcutKeys from '../ShortcutKeys.svelte'
	import { bindingKeys, labelOf, type Action, type ActionRegistry, type Item as ListItem, type Page } from '../actions'
	import { pointerIntent } from '../pointer-intent'
	import { LIST_FADE_PX, listFade, revealRow } from '../list-fade'
	import { revealSpan, windowOfTops, WINDOW_FROM } from '../virtual'
	import { searchScrollsToTop } from '../search-scroll'
	import { isMacOs } from '../shortcut-keys'
	import { kitHost } from '../host'
	import { forgetSearch, markRuns, mostUsedIds, noteRecent, noteUse, recentIds, search, useCounts, type SearchOptions } from '../palette-search'
	import { listKey, rowsPerPage as pageOf, type GridKey } from '../list-keys'
	import { shellTooltip } from './shellTooltip.svelte'
	import { PALETTE_KEY_TIP, type Tips } from '../tips.svelte'
	import PalettePreview from './PalettePreview.svelte'
	import { PreviewLoads, wordRanges } from './palette-preview.svelte'
	import type { Hue } from '@parasolui/tokens/hues'
	import { hueVar } from '../css-value'
	import { keepScrollGutter } from '../scroll-gutter'

	type Item = ListItem &
		Pick<Action, 'pageView' | 'card' | 'noRecent' | 'search' | 'restore'> & {
			page?: Page
			/** Its name in another state, which a search finds it by too. */
			also?: string
			/** The id it is remembered by, for a row that stands in for another (a Recent one). */
			of?: string
			/** A page's row a search among the commands doesn't find (its action's `pageSearched` is false). */
			unsearched?: boolean
			/** Opens its page with what's typed carried into the page's field (`searchIn`'s row). */
			carry?: boolean
			/** The page's name once it opens, when that isn't the row's label (`searchIn`'s row). */
			title?: string
		}

	/** How many recent rows lead the list, and how many of the selection's actions. */
	const RECENT_ROWS = 3
	const CONTEXT_ROWS = 6
	const FIND_LIMIT = 50
	/** How long something may take to come before the loading row shows (no flash for a quick one). */
	const LOADING_MS = 300
	/** A tile's picture, px on its longer side: a third of the palette, at two device pixels each. */
	const TILE_PX = 440

	let {
		open = $bindable(false),
		actions,
		items: extra = [],
		finds = [],
		placeholder = 'Search commands',
		label = 'Command palette',
		remember,
		leadWith = 'recent',
		at = $bindable(null),
		query: handed = $bindable(null),
		tips,
		hues,
		findLimit = FIND_LIMIT,
		searchIn,
		suggested = [],
		container = null,
		screen = false,
	}: {
		/** A phone's search screen: fills the container (or the window), field at the top with Cancel; no scrim, previews or key footer. */
		screen?: boolean
		/**
		 * Draws the scrim and the palette inside this element (sized and centered to it) instead of
		 * over the whole window; 'parent' is the element the palette is placed in. The element must be
		 * positioned. Without it (the default) the palette covers the window.
		 */
		container?: HTMLElement | 'parent' | null
		/** At most this many `finds` in a search among the commands (50). */
		findLimit?: number
		/**
		 * A search page's action id (Search workspace): a search among the commands ends with a row
		 * "<its name> for “…”" that opens the page with what's typed, and offers it when nothing else
		 * matches. The app's `finds` (with a low `findLimit`) are then a few top hits, the page the
		 * place for the rest.
		 */
		searchIn?: string
		/**
		 * Category colors: a group's hue (`{ Document: 'teal', App: 'blue' }`, or a function of the
		 * group). An action's or item's own `hue` wins. Commands and the app's lists only.
		 */
		hues?: Partial<Record<string, Hue>> | ((group: string) => Hue | undefined)
		/** One-time tips: a command run from here that has a shortcut shows its keys once (PALETTE_KEY_TIP). */
		tips?: Tips
		/** The palette is showing. Bindable: the app's ⌘K action sets it. */
		open?: boolean
		/**
		 * The id of a page's action to open on (Search documents on ⌘⇧F, Set theme…): the palette goes
		 * straight to that page, opening if it isn't open. Set back to null once it is there.
		 */
		at?: string | null
		/**
		 * Text to open with in the field, as if typed (a no-match row's "Search documents for “…”"):
		 * the palette opens if it isn't, and with `at` the text goes into that page's field once it is
		 * showing. Set back to null once it is there. Null or '' hands in nothing.
		 */
		query?: string | null
		/** The app's ActionRegistry: every action that can run now is listed, with its shortcut. */
		actions: ActionRegistry
		/** More things to find: pages, records. Listed after the actions (`first` ones before). */
		items?: Item[]
		/** Searched only while something is typed, after the rest (too many to list on open). */
		finds?: Item[]
		/** Names what is searched (rule 43). "Search commands" unless it finds more: "Search commands and pages". */
		placeholder?: string
		/** The palette's accessible name. Default: 'Command palette'. */
		label?: string
		/** The localStorage key the ids last run from here are kept under; without it, no Recent. */
		remember?: string
		/** What leads with nothing typed (needs `remember`): the last things run (Recent), or the ones run most often (Frequently used). */
		leadWith?: 'recent' | 'used'
		/**
		 * Action ids that lead under Suggested with nothing typed, before Recent (Raycast's and
		 * Spotlight's name for it): those that can run now, in this order. In a search they come
		 * first among rows that match as well.
		 */
		suggested?: string[]
	} = $props()
	keepScrollGutter()

	/** Marks where the palette is placed, for `container="parent"`. */
	let anchor = $state<HTMLElement | null>(null)
	/** The element the palette is drawn inside, or null for the whole window. */
	const inside = $derived(container === 'parent' ? (anchor?.parentElement ?? null) : container)

	let query = $state('')
	/** Handed-in text (`query`) waiting for `at`'s page to open, which empties the field. */
	let pending: string | null = null
	/** A page is opening (its rows are being asked for). */
	let entering = false
	let active = $state(0)
	let list = $state<HTMLElement | null>(null)
	let field = $state<HTMLInputElement | null>(null)
	const mac = $derived(isMacOs(kitHost().os?.()))

	/** The app's provided lists, asked for each time the palette opens. */
	let provided = $state.raw<Item[]>([])
	/** What's on every page, so a search among the commands finds those too, under the page's name. */
	let deep = $state.raw<Item[]>([])
	/** The page open over the commands, if any. */
	let page = $state.raw<{ id: string; title: string; items: Item[]; tiles: boolean; gallery: boolean; card?: Item['card']; search?: Item['search']; restore?: () => void } | null>(null)
	/** Opens a page: an action with a `page` or a `search`. */
	const opens = (i: Item | undefined) => !!(i?.page || i?.search)
	/** What the open page's `search` found for what's typed (null while the first answer is coming). */
	let searched = $state.raw<Item[] | null>(null)
	/** The open picker page's `restore`, until a row is chosen. */
	let undo: (() => void) | null = null
	function putBack() {
		const u = undo
		undo = null
		u?.()
	}
	let recent = $state.raw<string[]>([])
	/** How often each id was run from here, for `leadWith="used"`. */
	let uses = $state.raw<Record<string, number>>({})
	/** The provided lists (and what's on every page) are still coming. */
	let listing = $state(false)
	/** The open search page's answer for what's typed now is still coming. */
	let asking = $state(false)
	/** Something is still coming after LOADING_MS: a quiet loading row says so (flourish 108). */
	let slow = $state(false)
	$effect(() => {
		if (!(listing || asking)) return void (slow = false)
		const wait = setTimeout(() => (slow = true), LOADING_MS)
		return () => clearTimeout(wait)
	})

	/** A row's category hue: its own, else its group's in `hues`. */
	const hueOf = (i: Pick<Item, 'hue' | 'group'>): Hue | undefined =>
		i.hue ?? (i.group === undefined || !hues ? undefined : typeof hues === 'function' ? hues(i.group) : hues[i.group])
	/** An action as a row, under its name for what it will do now (rule 94); its plain label still finds it. */
	const row = (a: Action): Item => ({ ...a, label: labelOf(a), also: a.labelNow ? a.label : undefined, hue: hueOf(a) })
	const listed = $derived([...provided, ...extra].map((i) => ({ ...i, hue: hueOf(i) })))
	const root: Item[] = $derived(open ? [...listed.filter((i) => i.first), ...actions.list().filter((a) => !a.hidden && actions.isEnabled(a)).map(row), ...listed.filter((i) => !i.first)] : [])
	const firsts = $derived(root.filter((i) => i.first).length)
	const deepIds = $derived(new Set(deep.map((i) => i.id)))
	const typed = $derived(!!query.trim())

	/** What leads the commands: the selection's actions, else the last things run from here that can run now. */
	const lead: Item[] = $derived.by(() => {
		if (!open || page || typed) return []
		const context = actions.context()
		if (context) return context.actions.slice(0, CONTEXT_ROWS).map((a) => ({ ...row(a), id: `lead:${a.id}`, of: a.id, group: context.label }))
		const byId = new Map([...root, ...deep].map((i) => [i.id, i]))
		const used = leadWith === 'used'
		const tops = suggested
			.map((id) => byId.get(id))
			.filter((i): i is Item => !!i && !i.first)
			.map((i) => ({ ...i, id: `suggest:${i.id}`, of: i.id, group: 'Suggested' }))
		const topIds = new Set(suggested)
		return [
			...tops,
			...(used ? mostUsedIds(uses, recent) : recent)
				.filter((id) => !topIds.has(id))
				.map((id) => byId.get(id))
				.filter((i): i is Item => !!i && !i.first)
				.slice(0, RECENT_ROWS)
				.map((i) => ({ ...i, id: `lead:${i.id}`, of: i.id, group: used ? 'Frequently used' : 'Recent', hint: deepIds.has(i.id) ? i.group : i.hint })),
		]
	})
	/** A search page answers what's typed itself, ranked: the palette doesn't filter it again. */
	const asked = $derived(!!page?.search && typed)
	const all: Item[] = $derived(page ? (asked ? (searched ?? []) : page.items) : typed ? [...root, ...deep.filter((i) => !i.unsearched)] : [...root.slice(0, firsts), ...lead, ...root.slice(firsts)])
	/** The lists searched while open: what the search keeps for them is let go of once the palette closes. */
	const searchedLists = new Set<readonly Item[]>()
	function searchList(list: Item[], options: SearchOptions<Item>) {
		const got = search(list, query, options)
		// Closed (or closing), nothing is kept: the next key may be days away.
		if (open) searchedLists.add(list)
		else forgetSearch(list)
		return got
	}
	function forgetSearched() {
		for (const list of searchedLists) forgetSearch(list)
		searchedLists.clear()
	}
	$effect(() => {
		if (open) return forgetSearched
	})
	// What's on a page is found by its own name; the page's name finds the page.
	const hits = $derived.by(() => {
		if (asked) return all.map((item) => ({ item, via: undefined as string | undefined }))
		const counted = (item: Item) => uses[item.of ?? (page ? `${page.id}/${item.id}` : item.id)] ?? 0
		// A suggested action first among rows that match as well, then the more used.
		const used = page ? counted : (item: Item) => (suggested.includes(item.of ?? item.id) ? 1e9 : 0) + counted(item)
		// What's on a page (a theme on Set theme…) goes after the commands that match as well.
		const got = searchList(all, { byName: (item) => deepIds.has(item.id), uses: used, after: (item) => !!item.searchLast || (!page && deepIds.has(item.id)) })
		if (page || !typed) return got
		return [...got, ...searchList(finds, { byName: () => true, uses: used, limit: findLimit })]
	})
	const sayResults = resultsAnnouncer()
	$effect(() => sayResults(open ? query.trim() : '', hits.length, { waiting: asking || listing }))
	/** `searchIn`'s row: its page, with what's typed carried in. */
	const searchRow: Item | null = $derived.by(() => {
		if (!searchIn || page || !typed) return null
		const a = actions.get(searchIn)
		if (!a || !opens(a) || !actions.isEnabled(a)) return null
		return { ...row(a), id: `search-in:${a.id}`, of: a.id, label: `${labelOf(a)} for “${query.trim()}”`, also: undefined as string | undefined, keys: undefined as string[] | undefined, carry: true, title: labelOf(a) }
	})
	/** The alias that found a row, by the row's id. */
	const via = $derived(new Map(hits.flatMap((h) => (h.via ? [[h.item.id, h.via] as const] : []))))
	/** The letters of each row's name that matched, by the row's id, drawn bold (flourish 108). */
	const marks = $derived(new Map(hits.flatMap((h) => ('marks' in h && h.marks ? [[h.item.id, h.marks] as const] : []))))
	/** A search among the commands that found nothing still leads somewhere: the registry's rows for it. */
	const fallback: Item[] = $derived(!page && typed && !hits.length ? [...actions.noMatch(query.trim()), ...(searchRow ? [searchRow] : [])] : [])
	const found: Item[] = $derived(hits.length ? [...hits.map((h) => h.item), ...(searchRow ? [searchRow] : [])] : fallback)
	/** A search among the commands is one list, best first, each row saying where it lives. */
	const flat = $derived(!page && typed && hits.length > 0)
	const tiles = $derived(!!page?.tiles)
	/** Some row in this list has a category hue: every row's icon takes the tile's width, so names line up. */
	const tinted = $derived((page ? page.items : root).some((i) => i.hue))
	/** A page of cards in groups (GalleryPicker's look): a tile with the page's `card`, icon, name and check. */
	const gallery = $derived(!!page?.gallery)
	/** Under their group headings, in the order the groups first appear. */
	const groups = $derived.by(() => {
		const out: { name: string; rows: { item: Item; index: number }[] }[] = []
		const sorted: Item[] = []
		const none = fallback.length && !hits.length ? `Nothing matches “${query.trim()}”` : null
		for (const item of found) {
			// `searchIn`'s row alone (nothing else matched) needs no heading: it says what it does.
			const name = flat || (!hits.length && item === searchRow) ? '' : (none ?? item.group ?? '')
			let g = out.find((x) => x.name === name)
			if (!g) out.push((g = { name, rows: [] }))
			g.rows.push({ item, index: 0 })
		}
		for (const g of out) for (const r of g.rows) r.index = sorted.push(r.item) - 1
		return { out, sorted }
	})

	// Rule 86: the list is lines (a group heading, a row, or on a page of tiles a row of them, which
	// scrolls as one), and a long one draws only the lines near the view, the rest kept as padding.
	type Row = { item: Item; index: number }
	type Line = { key: string; head: string; rows?: undefined } | { key: string; head?: undefined; rows: Row[] }
	/** Tiles across, read from the grid. */
	let cols = $state(3)
	const lines = $derived.by(() => {
		const out: Line[] = []
		const per = tiles ? cols : 1
		for (const g of groups.out) {
			if (g.name) out.push({ key: `head:${g.name}`, head: g.name })
			// A `wide` item is a plain row across the grid, on its own line.
			let run: Row[] = []
			const flush = () => {
				if (run.length) out.push({ key: `row:${run[0].item.id}`, rows: run })
				run = []
			}
			for (const r of g.rows) {
				if (r.item.wide) {
					flush()
					out.push({ key: `row:${r.item.id}`, rows: [r] })
				} else if (run.push(r) === per) flush()
			}
			flush()
		}
		return out
	})
	/** The line each row is on, by its index. */
	const lineOf = $derived.by(() => {
		const at: number[] = []
		lines.forEach((l, i) => l.rows?.forEach((r) => (at[r.index] = i)))
		return at
	})
	/** Layout px, measured from drawn lines once the list is long enough to window (estimates till then). */
	let sizes = $state({ head: 28, row: 32, tile: 160, gap: 4, pad: 6 })
	const measured = new Set<string>()
	let measuredWidth = -1
	let scrollTop = $state(0)
	let viewport = $state(0)
	let width = $state(0)
	const windowed = $derived(lines.length > WINDOW_FROM)
	const gapOf = $derived(tiles ? sizes.gap : 0)
	/** Each line's top, from the first line's; one more entry than lines, the last where they end. */
	const tops = $derived.by(() => {
		const t = [0]
		for (const l of lines) t.push(t[t.length - 1] + (l.head !== undefined ? sizes.head : tiles && !l.rows[0].item.wide ? sizes.tile : sizes.row) + gapOf)
		return t
	})
	// Three lines either side, not eight: each keystroke can redraw every drawn row (count budget palette-typing).
	const win = $derived(windowOfTops(scrollTop - sizes.pad, viewport, tops, 3))
	const shown = $derived(lines.slice(win.start, win.end))
	/** The undrawn lines above and below, as spacers (with the grid's gap, on tiles, after and before them). */
	const skipTop = $derived(tops[win.start])
	const skipBottom = $derived(tops[lines.length] - tops[win.end])
	/** Whether the highlighted row is drawn, so aria-activedescendant names an element that's there. */
	const activeDrawn = $derived(!windowed || (lineOf[active] >= win.start && lineOf[active] < win.end))
	$effect(() => {
		void shown
		const w = width
		if (!list) return
		untrack(() => {
			if (w !== measuredWidth) {
				measured.clear()
				measuredWidth = w
			}
			const next = { ...sizes }
			if (tiles && !measured.has('grid')) {
				const style = getComputedStyle(list!)
				next.gap = parseFloat(style.rowGap) || 0
				cols = style.gridTemplateColumns.split(' ').length || 3
				measured.add('grid')
			}
			if (windowed) {
				const first = list!.firstElementChild as HTMLElement | null
				if (first && !measured.has('pad')) {
					// The top spacer or the first line: either way at the list's padding.
					next.pad = first.offsetTop
					measured.add('pad')
				}
				const kind = tiles ? 'tile' : 'row'
				const el = !measured.has(kind) && list!.querySelector<HTMLElement>(tiles ? '.parasol-palette-tile' : '.parasol-palette-row')
				if (el) {
					next[kind] = el.offsetHeight
					measured.add(kind)
				}
				const head = !measured.has('head') && list!.querySelector<HTMLElement>('.parasol-palette-group')
				if (head) {
					next.head = head.offsetHeight
					measured.add('head')
				}
			}
			if ((Object.keys(next) as (keyof typeof next)[]).some((k) => next[k] !== sizes[k])) sizes = next
		})
	})
	/**
	 * Scrolls a row of a windowed list clear of the fades, its lead from the edge (`revealSpan`), worked
	 * out from the line tops because it may not be drawn yet (list-fade.ts's `revealRow` for a drawn list).
	 */
	function reveal(index: number) {
		const at = lineOf[index]
		if (!list || at === undefined) return
		let before = at - 1
		while (before >= 0 && !lines[before].rows) before--
		let after = at + 1
		while (after < lines.length && !lines[after].rows) after++
		const end = Math.max(0, list.scrollHeight - list.clientHeight)
		const to =
			before < 0
				? 0
				: after >= lines.length
					? end
					: revealSpan({ top: sizes.pad + tops[at], bottom: sizes.pad + tops[at + 1] - gapOf, scrollTop: list.scrollTop, viewport: list.clientHeight, fade: LIST_FADE_PX, max: end })
		if (to !== null && to !== list.scrollTop) list.scrollTop = scrollTop = to
	}

	/** What had focus as the palette opened, which gets it back when it closes (if still in the page). */
	let opener: HTMLElement | null = null
	// Before the palette is drawn: its field takes focus the moment it is.
	$effect.pre(() => {
		if (!open) return
		const had = untrack(() => document.activeElement)
		opener = had instanceof HTMLElement && had !== document.body ? had : null
	})
	/**
	 * Focus back to the opener as the palette leaves, unless something else has it now (a command
	 * that moved it) or the opener has left the page. Bits UI's own return goes to the field, which
	 * had focus before its focus scope began, so it is replaced.
	 */
	function giveBack(event: Event) {
		event.preventDefault()
		const to = opener
		opener = null
		const now = document.activeElement
		const lost = !now || now === document.body || now === document.documentElement || !now.isConnected || !!now.closest('.parasol-palette')
		if (to?.isConnected && lost) to.focus({ preventScroll: true })
	}

	$effect(() => {
		if (!open) return
		untrack(() => {
			query = ''
			active = 0
			scrollTop = 0
			page = null
			recent = remember ? recentIds(globalThis.localStorage, remember) : []
			uses = remember ? useCounts(globalThis.localStorage, remember) : {}
		})
		let live = true
		listing = true
		const pages = untrack(() => actions.list().filter((a) => a.page && !a.hidden && actions.isEnabled(a)))
		// Read once as it opens, untracked: a provider that reads app state (the open document's
		// actions) would otherwise start the palette over when that state changes, losing what's typed.
		const lists = untrack(() => actions.items()).then((got) => live && (provided = got))
		const deeps = Promise.all(untrack(() => pages.map(async (a) => (await a.page!()).map((i) => ({ ...i, id: `${a.id}/${i.id}`, group: a.label, unsearched: a.pageSearched === false }))))).then(
			(got) => live && (deep = got.flat()),
			() => {},
		)
		void Promise.all([lists, deeps]).then(() => live && (listing = false))
		return () => {
			live = false
			listing = false
			provided = []
			deep = []
			putBack()
			page = null
			at = null
			pending = null
		}
	})
	// Straight to a page (`at`), opening the palette if need be; after the reset above.
	$effect(() => {
		const id = at
		const isOpen = open
		if (!id) return
		untrack((): void => {
			if (!isOpen) return void (open = true)
			at = null
			const a = actions.get(id)
			if (a && opens(a) && actions.isEnabled(a)) void enter(row(a))
			else typeIn()
		})
	})
	// Handed-in text (`query`), after the reset; with `at`, once its page has opened (enter).
	$effect(() => {
		const text = handed
		const isOpen = open
		// Empty is nothing to hand in, so a `query` bound to a fresh '' doesn't open the palette.
		if (!text) return
		untrack((): void => {
			if (!isOpen) return void (open = true)
			handed = null
			pending = text
			// `at`'s page empties the field as it opens, so the text waits for it.
			if (!entering && !at) typeIn()
		})
	})
	/** Puts the handed-in text in the field, as if typed. */
	function typeIn() {
		if (pending == null) return
		query = pending
		pending = null
		toTop()
	}
	// A search page asks again on every change; only the latest answer shows.
	$effect(() => {
		const ask = page?.search
		const q = query.trim()
		if (!ask || !q) {
			asking = false
			return void (searched = null)
		}
		let latest = true
		asking = true
		// The last answer stays until this one comes, so the rows don't jump while it is asked.
		void Promise.resolve()
			.then(() => ask(q))
			.then(
				(got: Item[]): void => {
					if (latest) searched = got
				},
				(): void => {
					if (latest) searched = []
				},
			)
			.finally(() => latest && (asking = false))
		return () => {
			latest = false
		}
	})

	/** Highlights a row from the keyboard, and scrolls it clear of the fades once it's drawn. */
	function move(to: number) {
		active = to
		requestAnimationFrame(() => {
			const el = list?.querySelector<HTMLElement>(`[data-index="${active}"]`)
			if (el?.matches(':hover')) return
			if (windowed) return reveal(active)
			if (!tiles || !list || !el) return revealRow(list, el)
			// Tiles scroll by the row they sit in: the first tile of each row stands for it.
			const first = lines[lineOf[active]]?.rows?.[0]
			revealRow(list, first && list.querySelector(`[data-index="${first.index}"]`), '[data-row-start]')
		})
	}
	/** The tile beside the highlighted one, or the nearest by x in the row above or below. */
	function tileToward(key: GridKey): number {
		const n = groups.sorted.length
		if (key === 'ArrowLeft') return (active - 1 + n) % n
		if (key === 'ArrowRight') return (active + 1) % n
		const at = lineOf[active]
		const here = lines[at]?.rows
		if (!here) return 0
		// The same column in the next row of tiles that way (a group's short last row: its last tile).
		const step = key === 'ArrowDown' ? 1 : -1
		let i = at + step
		while (i >= 0 && i < lines.length && !lines[i].rows) i += step
		const there = lines[i]?.rows
		return there ? there[Math.min(active - here[0].index, there.length - 1)].index : active
	}
	/** The rows that fit less one; on tiles, that many rows of tiles. */
	function rowsPerPage(): number {
		const rows = pageOf(list)
		return tiles ? rows * cols : rows
	}
	/** A new search or page starts at its top. */
	function toTop() {
		active = 0
		scrollTop = 0
		if (list) list.scrollTop = 0
	}

	async function enter(item: Item) {
		entering = true
		let got: Item[]
		try {
			got = item.page ? await item.page() : []
		} finally {
			entering = false
		}
		if (!open) return
		putBack()
		page = { id: item.of ?? item.id, title: item.title ?? item.label, items: got, tiles: !!item.pageView, gallery: item.pageView === 'gallery', card: item.card, search: item.search, restore: item.restore }
		undo = item.restore ?? null
		searched = null
		query = ''
		toTop()
		// A picker opens on what's in force now (its place among the grouped rows).
		const now = groups.sorted.findIndex((i) => i.current)
		if (now > 0) move(now)
		typeIn()
		field?.focus()
	}
	function back() {
		putBack()
		page = null
		query = ''
		toTop()
		field?.focus()
	}

	// On a phone the browser's Back closes it, a picker's page first.
	backLayer({ open: () => open, close: () => (open = false) })
	backLayer({ open: () => open && !!page, close: back })

	// The highlighted item's preview.
	const current = $derived(groups.sorted[active])
	// A picker page tries the highlighted row (`live`); with none to try, what was there comes back.
	$effect(() => {
		const item = current
		const restore = page?.restore
		if (!page) return
		untrack(() => {
			if (item?.live) item.live()
			else if (restore && undo) restore()
		})
	})
	// Intent: the highlighted row gets ready to run (`prepare`), once each time the highlight comes
	// to it (the rows are made again as the list changes, so by id).
	let prepared: string | null = null
	$effect(() => {
		const item = open ? current : undefined
		const id = item ? `${page?.id ?? ''}/${item.of ?? item.id}` : null
		if (id === prepared) return
		prepared = id
		if (item?.prepare) untrack(() => item.prepare!())
	})
	const preview = $derived(current?.preview)
	// Only a page shows previews: among the commands the pane would be empty for nearly every row.
	// A search page's answer counts too, not only the rows it shows before anything is typed.
	const hasPreviews = $derived(!screen && !!page && !tiles && (page.items.some((i) => i.preview) || !!searched?.some((i) => i.preview)))
	let picture = $state<string | null>(null)
	/** Pictures drawn while the palette is open, by item and size, so going back to one is instant. */
	const drawn = new Map<string, string | null>()
	/** What previews' `load` gave, by page and row, while the palette is open. */
	const loads = new PreviewLoads()
	$effect(() => {
		if (open) return
		drawn.clear()
		untrack(() => loads.clear())
	})
	const loadKey = (item: Item) => `${page?.id ?? ''}/${item.id}`
	/** What the highlighted row's `load` gave, once it has. */
	const more = $derived(current?.preview?.load ? loads.get(loadKey(current)) : undefined)
	// The highlighted row's rest is asked for at once (never waited on: the pane draws what it has),
	// the rows either side while nothing else is happening, so the next step has it ready.
	$effect(() => {
		if (!hasPreviews) return
		const rows = groups.sorted
		const at = active
		const ask = (r: Item | undefined) => {
			const load = r?.preview?.load
			if (r && load) loads.ask(loadKey(r), load)
		}
		untrack(() => ask(rows[at]))
		const spare = idle(() => untrack(() => [1, -1, 2, -2, 3, -3].forEach((d) => ask(rows[at + d]))))
		return () => cancelIdle(spare)
	})
	const drawKey = (item: Item, max?: number) => `${item.id}@${max ?? ''}`
	const isDrawn = (item: Item, max?: number) => drawn.has(drawKey(item, max))
	function draw(item: Item, max?: number): string | null {
		const key = drawKey(item, max)
		if (drawn.has(key)) return drawn.get(key) ?? null
		const image = item.preview?.image
		let got: string | null = null
		try {
			if (typeof image === 'function') got = image(max)
		} catch {
			// The preview goes without a picture.
		}
		drawn.set(key, got)
		return got
	}
	const idle = (fn: () => void): number => (typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, { timeout: 400 }) : window.setTimeout(fn, 60))
	const cancelIdle = (id: number) => (typeof cancelIdleCallback === 'function' ? cancelIdleCallback(id) : clearTimeout(id))

	// A page of tiles shows every picture. Stored ones show at once; drawn ones fill in while nothing
	// else is happening, the tiles in view first, then outward from the highlighted one.
	let pictures = $state<Record<string, string>>({})
	$effect(() => {
		if (!page?.tiles) return void (pictures = {})
		const rows = page.items
		const made: string[] = []
		const next: Record<string, string> = {}
		for (const item of rows) {
			const image = item.preview?.image
			if (typeof image === 'string') next[item.id] = image
			else if (image instanceof Blob) made.push((next[item.id] = URL.createObjectURL(image)))
			else if (isDrawn(item, TILE_PX)) {
				const got = draw(item, TILE_PX)
				if (got) next[item.id] = got
			}
		}
		pictures = next
		let spare = 0
		const waiting = (r: Item | undefined): r is Item => !!r && typeof r.preview?.image === 'function' && !isDrawn(r, TILE_PX)
		const pick = (): Item | undefined => {
			const shown = groups.sorted
			if (list) {
				const box = list.getBoundingClientRect()
				for (const t of list.querySelectorAll<HTMLElement>('[data-index]')) {
					const r = t.getBoundingClientRect()
					const item = shown[Number(t.dataset.index)]
					if (r.bottom > box.top && r.top < box.bottom && waiting(item)) return item
				}
			}
			for (let d = 0; d < shown.length; d++) for (const i of [active + d, active - d]) if (waiting(shown[i])) return shown[i]
			return rows.find(waiting)
		}
		const more = () => {
			const item = untrack(pick)
			if (!item) return
			spare = idle(() => {
				const got = draw(item, TILE_PX)
				if (got) pictures[item.id] = got
				more()
			})
		}
		more()
		return () => {
			cancelIdle(spare)
			for (const url of made) URL.revokeObjectURL(url)
		}
	})
	// The preview pane's picture.
	$effect(() => {
		if (tiles) return void (picture = null)
		const rows = groups.sorted
		const at = active
		const item = rows[at]
		const image = item?.preview?.image
		if (!item || !image) return void (picture = null)
		if (typeof image === 'string') return void (picture = image)
		if (typeof image === 'function') {
			let wait = 0
			let spare = 0
			// The rows either side are drawn ahead while nothing else is happening, nearest first, so
			// the next step has its picture ready.
			const ahead = () => {
				const next = [1, -1, 2, -2, 3, -3, 4].map((d) => rows[at + d]).find((r) => r && typeof r.preview?.image === 'function' && !isDrawn(r))
				if (!next) return
				spare = idle(() => {
					draw(next)
					ahead()
				})
			}
			if (isDrawn(item)) {
				picture = draw(item)
				ahead()
			} else {
				// The last picture stays until this one is drawn, so the pane never blinks empty. Drawn
				// once the highlight rests, so holding an arrow key doesn't draw every row it passes.
				wait = window.setTimeout(() => {
					picture = draw(item)
					ahead()
				}, 70)
			}
			return () => {
				clearTimeout(wait)
				cancelIdle(spare)
			}
		}
		const url = URL.createObjectURL(image)
		picture = url
		return () => URL.revokeObjectURL(url)
	})

	function run(item: Item | undefined, apart = false): void {
		if (!item) return
		if (opens(item)) {
			if (item.carry) pending = query.trim()
			return void enter(item)
		}
		// ⌘↵ or a ⌘-click: the row's other way to run (Item.alt), when it has one.
		const go = apart && item.alt ? item.alt.run : item.run
		// Chosen: what the page tried stays.
		undo = null
		// Remembered for next time, by the id the commands list it under.
		if (remember && !item.first && !item.noRecent && !fallback.length) {
			const id = item.of ?? (page ? `${page.id}/${item.id}` : item.id)
			recent = noteRecent(globalThis.localStorage, remember, id)
			uses = noteUse(globalThis.localStorage, remember, id)
		}
		open = false
		const tip = keyTip(item)
		// After the palette has closed and focus is back, so an action that moves focus keeps it.
		requestAnimationFrame(() => {
			go()
			tip?.()
		})
	}
	$effect(() => {
		tips?.register(PALETTE_KEY_TIP)
	})
	/** The one-time tip for a command run from here that has a shortcut: its keys, once. */
	function keyTip(item: Item): (() => void) | null {
		if (!tips || page) return null
		const id = item.of ?? item.id
		const action = actions.get(id)
		const binding = action?.browserKeys ? undefined : action?.keys?.[0]
		if (!action || !binding || tips.seen(PALETTE_KEY_TIP.id, id)) return null
		const label = labelOf(action)
		return () => tips.show(PALETTE_KEY_TIP.id, { id: `tip:${PALETTE_KEY_TIP.id}`, title: `${label} has a shortcut`, keys: bindingKeys(binding, mac), duration: 6000 }, id)
	}
	function onkeydown(event: KeyboardEvent) {
		const got = listKey(event, { active, count: groups.sorted.length, typed: !!query, mac, pageRows: rowsPerPage, grid: tiles ? tileToward : undefined })
		if (!got) return
		event.preventDefault()
		if ('to' in got) move(got.to)
		else run(groups.sorted[active], got.choose === 'apart')
	}
	function onEscapeKeydown(event: KeyboardEvent) {
		// Esc clears what's typed, then steps back out of a page, then closes the palette.
		if (!query && !page) return
		event.preventDefault()
		if (!query) return back()
		query = ''
		toTop()
	}
</script>

<!-- A row's icon: a name from the app's icon module, or a thing's own icon (an emoji, a set icon in its color, a picture). -->
{#snippet glyph(icon: string | IconValue, cls: string)}{#if typeof icon === 'string'}<ParasolIcon name={icon} class={cls} />{:else}<Icon value={icon} size={cls === 'parasol-palette-tile-icon' ? '0.875rem' : '1rem'} class={cls} />{/if}{/snippet}
{#snippet named(item: Item)}{#each markRuns(item.label, marks.get(item.id) ?? (asked ? wordRanges(item.label, query) : undefined)) as run, i (i)}{#if run.hit}<b class="parasol-palette-mark">{run.text}</b>{:else}{run.text}{/if}{/each}{/snippet}

{#if container === 'parent'}<span bind:this={anchor} hidden></span>{/if}
<DialogPrimitive.Root bind:open>
	<!-- A container that isn't there yet (the parent before it mounts) draws nothing, never the window's palette. -->
	{#if !container || inside}
	<DialogPortal to={inside ?? undefined}>
		{#if !screen}<DialogPrimitive.Overlay class="parasol-palette-scrim" data-contained={inside ? '' : undefined} />{/if}
		<DialogPrimitive.Content class="parasol-palette" data-contained={inside ? '' : undefined} data-screen={screen || undefined} preventScroll={!inside && dialogScrollLock()} aria-label={label} {onEscapeKeydown} onOpenAutoFocus={(e) => (e.preventDefault(), field?.focus())} onCloseAutoFocus={giveBack}>
			<DialogPrimitive.Title class="sr-only">{label}</DialogPrimitive.Title>
			<div class="parasol-palette-field">
				{#if page}
					<button type="button" class="parasol-palette-back" aria-label="Back to commands" {@attach shellTooltip({ text: 'Back to commands', keys: 'esc' })} onclick={back}>
						<ParasolIcon name="lucide:chevron-left" />
					</button>
				{:else}
					<ParasolIcon name="lucide:search" class="parasol-palette-glass" />
				{/if}
				<!-- svelte-ignore a11y_autofocus -->
				<input
					bind:this={field}
					{@attach (el) => el.focus()}
					bind:value={query}
					placeholder={page ? page.title : placeholder}
					role="combobox"
					aria-expanded="true"
					aria-controls="parasol-palette-list"
					aria-autocomplete="list"
					aria-activedescendant={groups.sorted.length && activeDrawn ? `parasol-palette-${active}` : undefined}
					aria-label={page ? page.title : placeholder}
					autocomplete="off"
					spellcheck="false"
					autofocus
					oninput={() => {
						// Typing starts the highlight at the top (Esc, pages and opening do it in toTop).
						scrollTop = 0
						active = 0
					}}
					{onkeydown}
				/>
				{#if screen}
					<button type="button" class="parasol-palette-cancel" onclick={() => (open = false)}>Cancel</button>
				{/if}
			</div>
			<div class="parasol-palette-body" data-previews={hasPreviews || undefined}>
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					bind:this={list}
					id="parasol-palette-list"
					class="parasol-palette-list"
					class:parasol-palette-tiles={tiles}
					role="listbox"
					tabindex="-1"
					aria-label={page ? page.title : label}
					data-view={gallery ? 'gallery' : tiles ? 'tiles' : flat ? 'flat' : 'grouped'}
					bind:clientHeight={viewport}
					bind:clientWidth={width}
					onscroll={() => (scrollTop = list?.scrollTop ?? 0)}
					{@attach listFade()}
					{@attach searchScrollsToTop(query)}
					{@attach pointerIntent({ resetOn: query, onhover: (el) => (active = Number(el.dataset.index)) })}
				>
					{#if skipTop > 0}<div class="parasol-palette-skip" style:height="{skipTop - gapOf}px" aria-hidden="true"></div>{/if}
					{#each shown as line (line.key)}
						{#if line.head !== undefined}<div class="parasol-palette-group" role="presentation">{line.head}</div>{:else}
						{#each line.rows as { item, index }, j (item.id)}
							<!-- svelte-ignore a11y_click_events_have_key_events -->
							<div
								id="parasol-palette-{index}"
								class={tiles && !item.wide ? 'parasol-palette-tile' : 'parasol-palette-row'}
								role="option"
								tabindex="-1"
								aria-selected={index === active}
								data-index={index}
								data-id={item.id}
								data-active={index === active || undefined}
								data-row-start={(tiles && j === 0) || undefined}
								data-wide={(tiles && item.wide) || undefined}
								data-card={(gallery && !item.wide) || undefined}
								data-tinted={(tinted && !(tiles && !item.wide)) || undefined}
								onclick={(e) => run(item, mac ? e.metaKey : e.ctrlKey)}
							>
								{#if tiles && !item.wide}
									{#if gallery && page?.card}
										<span class="parasol-palette-card" aria-hidden="true">{@render page.card(item)}</span>
									{:else}
										<div class="parasol-palette-tile-picture" data-drawn={pictures[item.id] ? '' : undefined}>{#if pictures[item.id]}<img src={pictures[item.id]} alt="" />{/if}</div>
									{/if}
									<span class="parasol-palette-tile-name">
										{#if gallery && item.icon}{@render glyph(item.icon, 'parasol-palette-tile-icon')}{/if}
										<span class="parasol-palette-label">{@render named(item)}</span>
										{#if item.hint}<span class="parasol-palette-hint">{item.hint}</span>{/if}
										{#if item.current}<ParasolIcon name="lucide:check" class="parasol-palette-tile-icon" data-part="current" />{/if}
									</span>
								{:else}
									{#if tinted}
										<span class="parasol-palette-hue" data-hue={item.hue} style:--hue-tint={item.hue && hueVar(item.hue, 'tint')} style:--hue-text={item.hue && hueVar(item.hue, 'text')} aria-hidden="true">
											{#if item.icon}{@render glyph(item.icon, 'parasol-palette-icon')}{/if}
										</span>
									{:else if item.icon}{@render glyph(item.icon, 'parasol-palette-icon')}{:else}<span class="parasol-palette-icon"></span>{/if}
									<span class="parasol-palette-label">{@render named(item)}</span>
									{#if tinted && flat && item.group}<span class="parasol-palette-hint" data-part="where" {@attach shellTooltip({ text: item.group, truncated: true })}>{item.group}</span>{/if}
									{#if tinted}<span class="parasol-palette-push"></span>{/if}
									{#if via.get(item.id) && via.get(item.id) !== item.hint}<span class="parasol-palette-hint" data-part="via">{via.get(item.id)}</span>{/if}
									{#if item.hint}<span class="parasol-palette-hint" data-part="hint" {@attach shellTooltip({ text: item.hint, truncated: true })}>{item.hint}</span>{/if}
									{#if !tinted && flat && item.group}<span class="parasol-palette-hint" data-part="where" {@attach shellTooltip({ text: item.group, truncated: true })}>{item.group}</span>{/if}
									{#if item.keys?.[0]}<span class="parasol-palette-keys">
											<ShortcutKeys keys={bindingKeys(item.keys[0], mac)} />
											{#if item.keys[1]}<span class="parasol-palette-or">or</span><ShortcutKeys keys={bindingKeys(item.keys[1], mac)} />{/if}
										</span>{/if}
									{#if item.current}<ParasolIcon name="lucide:check" class="parasol-palette-icon" data-part="current" />{/if}
									{#if opens(item)}<ParasolIcon name="lucide:chevron-right" class="parasol-palette-icon" data-part="opens" />{/if}
								{/if}
							</div>
						{/each}
						{/if}
					{:else}
						{#if !(asking || listing)}<p class="parasol-palette-none">{query ? `Nothing matches “${query}”.` : page?.search ? 'Type to search.' : 'Nothing here yet.'}</p>{/if}
					{/each}
					{#if skipBottom > 0}<div class="parasol-palette-skip" style:height="{skipBottom - gapOf}px" aria-hidden="true"></div>{/if}
					{#if slow}
						<div class="parasol-palette-loading" role="status">
							<ParasolIcon name="lucide:loader-circle" class="parasol-palette-icon parasol-palette-spin" />{asking ? 'Searching…' : 'Loading…'}
						</div>
					{/if}
				</div>
				{#if hasPreviews}<PalettePreview {preview} {more} {picture} query={asked ? query : ''} />{/if}
			</div>
			{#if !screen}
			<div class="parasol-palette-foot" aria-hidden="true">
				<span><ShortcutKeys keys={tiles ? ['←', '→', '↑', '↓'] : ['↑', '↓']} />Select</span>
				<span><ShortcutKeys keys={['↵']} />{opens(current) || page?.search ? 'Open' : page ? 'Choose' : 'Run'}</span>
				{#if current?.alt}<span data-part="alt"><ShortcutKeys keys={[mac ? '⌘' : 'Ctrl', '↵']} />{current.alt.label}</span>{/if}
				<span class="parasol-palette-foot-end"><ShortcutKeys keys={['esc']} />{query ? 'Clear' : page ? 'Back' : 'Close'}</span>
			</div>
			{/if}
		</DialogPrimitive.Content>
	</DialogPortal>
	{/if}
</DialogPrimitive.Root>

<style>
	:global(.parasol-palette-scrim) {
		position: fixed;
		inset: 0;
		z-index: 50;
		background: var(--parasol-dialog-scrim, rgb(0 0 0 / 0.4));
		animation: parasol-palette-fade var(--parasol-duration-base) var(--parasol-ease-standard);
	}
	/* Fixed proportions, and one steady size: the same width and height on the commands and on
	   every page (a gallery of themes, a search), whatever is listed, so it never jumps as you go in
	   and out of a page or type; what doesn't fit scrolls inside. An app can pick its own size with
	   --parasol-palette-width and --parasol-palette-height (kept within the window). */
	:global(.parasol-palette) {
		position: fixed;
		top: min(20vh, 10rem);
		left: 50%;
		z-index: 51;
		display: flex;
		flex-direction: column;
		width: min(var(--parasol-palette-width, 42.5rem), calc(100vw - 2rem));
		height: min(70vh, var(--parasol-palette-height, 38.75rem));
		transform: translateX(-50%);
		border-radius: var(--parasol-dialog-radius, 0.75rem);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--parasol-dialog-shadow, 0 24px 48px -12px rgb(0 0 0 / 0.4));
		overflow: hidden;
		outline: none;
		animation: parasol-palette-in var(--parasol-duration-base) var(--parasol-ease-enter, ease-out);
	}
	/* Inside a container: the same, measured from the container rather than the window. */
	:global(.parasol-palette-scrim[data-contained]) {
		position: absolute;
	}
	:global(.parasol-palette[data-contained]) {
		position: absolute;
		top: min(20%, 10rem);
		width: min(var(--parasol-palette-width, 42.5rem), calc(100% - 2rem));
		height: min(70%, var(--parasol-palette-height, 38.75rem), calc(100% - 2rem));
	}
	/* No exit animation: the palette is gone the moment a command runs. */
	:global(.parasol-palette[data-state='closed']),
	:global(.parasol-palette-scrim[data-state='closed']) {
		animation: none;
	}
	@keyframes parasol-palette-fade {
		from {
			opacity: 0;
		}
	}
	@keyframes parasol-palette-in {
		from {
			opacity: 0;
			transform: translateX(-50%) scale(0.98);
		}
	}
	/* A phone's search screen: the whole container, the field at its top in a rounded well with
	   Cancel after it (iOS's), shown without a pop. */
	:global(.parasol-palette[data-screen]) {
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		max-height: none;
		transform: none;
		border-radius: 0;
		box-shadow: none;
		background: var(--background);
		animation: parasol-palette-fade var(--parasol-duration-base) var(--parasol-ease-standard);
	}
	:global(.parasol-palette[data-screen][data-contained]) {
		top: 0;
		width: 100%;
		max-height: none;
	}
	:global(.parasol-palette[data-screen]) .parasol-palette-field {
		height: auto;
		gap: 0.5rem;
		padding: var(--parasol-space-2) var(--parasol-space-3);
		padding-top: max(var(--parasol-space-2), env(safe-area-inset-top, 0px));
		& :global(.parasol-palette-glass) {
			/* Inside the field's well, over its start. */
			position: relative;
			z-index: 1;
			margin-inline: 0.625rem -2rem;
		}
		& input {
			height: var(--parasol-control-h-lg);
			padding: 0 0.625rem 0 2.125rem;
			border-radius: var(--parasol-radius-8);
			background: var(--parasol-tint-hover);
			/* 16px: a smaller field makes iOS zoom the page in as it takes focus. */
			font-size: max(1rem, var(--parasol-type-body));
		}
	}
	:global(.parasol-palette[data-screen][data-contained]) .parasol-palette-field {
		padding-top: var(--parasol-space-2);
	}
	/* A phone's row has room for the name and one hint: the command it runs ("Open conversation…") goes. */
	:global(.parasol-palette[data-screen]) .parasol-palette-hint[data-part='where'] {
		display: none;
	}
	/* The name keeps most of the row; a hint gives way to it, cut short. */
	:global(.parasol-palette[data-screen]) .parasol-palette-hint {
		max-width: 38%;
	}
	.parasol-palette-cancel {
		flex: none;
		height: var(--parasol-control-h-lg);
		padding: 0 var(--parasol-space-1);
		border-radius: var(--parasol-radius-6);
		background: transparent;
		color: var(--foreground);
		font-size: var(--parasol-type-body);
		font-weight: 500;
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset);
		}
	}
	.parasol-palette-field {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		flex: none;
		height: 2.75rem;
		padding: 0 0.875rem;
		border-bottom: 1px solid var(--border-subtle);
		& :global(.parasol-palette-glass) {
			flex: none;
			width: 1rem;
			height: 1rem;
			color: var(--subtle-foreground);
		}
		& input {
			flex: 1;
			min-width: 0;
			border: 0;
			/* focus-ok: the palette's one field shows focus with its caret, as Spotlight's, Notion's and
			   Linear's ⌘K fields do; it has focus whenever the palette is open. */
			outline: none;
			background: transparent;
			color: var(--foreground-strong);
			font: inherit;
			font-size: var(--parasol-type-title);
			&::placeholder {
				color: var(--subtle-foreground);
			}
		}
	}
	.parasol-palette-back {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.75rem;
		height: 1.75rem;
		/* Out to both sides by the button's padding: its arrow sits where the magnifier does, and a
		   page's text starts where the commands' does. */
		margin-inline: -0.375rem;
		border: 0;
		border-radius: var(--parasol-radius-6);
		background: transparent;
		color: var(--muted-foreground);
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset);
		}
		& :global(svg) {
			width: 1rem;
			height: 1rem;
		}
	}
	.parasol-palette-body {
		display: flex;
		flex: 1 1 auto;
		min-height: 0;
		/* The preview pane hides when this is narrow (PalettePreview's container query). */
		container-type: inline-size;
	}
	.parasol-palette-list {
		flex: 1;
		min-width: 0;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: none;
		/* Positioned, so a line's offsetTop is from the list. */
		position: relative;
		/* Roomy: rows sit apart from the field and the surface's edges. */
		padding: var(--parasol-palette-list-pad, 0.625rem 0.5rem 0.75rem);
		/* The thumb stops short of the surface's rounded bottom corner, so it is never clipped. */
		&::-webkit-scrollbar-track {
			margin-block: 0.25rem var(--parasol-dialog-radius, 0.75rem);
		}
	}
	.parasol-palette-group {
		padding: 0.625rem 0.625rem 0.375rem;
		font-size: var(--parasol-type-caption);
		font-weight: 500;
		color: var(--subtle-foreground);
	}
	.parasol-palette-row {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		/* Taller than a list's row (42px), so the bar reads as airy, not dense. */
		height: var(--parasol-palette-row-h, 2.625rem);
		/* A finger's row: 44px (the list measures its rows, so the window follows). */
		@media (pointer: coarse) {
			height: max(var(--parasol-palette-row-h, 2.625rem), var(--parasol-touch-target));
		}
		padding: 0 0.625rem;
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		cursor: default;
		&[data-active] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
		& :global(.parasol-palette-icon) {
			flex: none;
			width: 1rem;
			height: 1rem;
			color: var(--muted-foreground);
		}
	}
	/* The name barely shrinks beside a hint's 1000 (parasol-palette-hint): it gives way only once the hints are gone. */
	.parasol-palette-label {
		flex: 1 0.001 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* Category colors: the icon on a 24px tile of its hue's tint, drawn in the
	   hue's text color (4.5:1 on the tint in every theme, hues.test.ts). A row without a hue keeps
	   its plain icon in the same width, so every name starts at the same place. The group follows
	   the name; an alias, a hint and the keys stay at the right. */
	.parasol-palette-row[data-tinted] {
		& .parasol-palette-label {
			flex: 0 0.001 auto;
		}
		& .parasol-palette-push {
			flex: 1;
		}
	}
	.parasol-palette-hue {
		display: grid;
		place-items: center;
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
		border-radius: var(--parasol-radius-6);
		&[data-hue] {
			background: var(--hue-tint);
			& :global(.parasol-palette-icon) {
				width: 0.875rem;
				height: 0.875rem;
				color: var(--hue-text);
			}
		}
	}
	/* The letters a search matched (flourish 108): heavier and full strength, so the eye finds why a
	   row is there. Visual only: the option's name is still the whole label. */
	.parasol-palette-mark {
		font-weight: 600;
		color: var(--foreground-strong);
	}
	/* A quiet row at the list's end while results are still coming. */
	.parasol-palette-loading {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		height: var(--parasol-row-h);
		padding: 0 0.5rem;
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
		& :global(.parasol-palette-spin) {
			flex: none;
			width: 1rem;
			height: 1rem;
			/* It keeps turning under reduced motion: it is the status, not decoration (rule 74). */
			animation: parasol-palette-spin 0.9s linear infinite;
		}
	}
	.parasol-palette-tiles > .parasol-palette-loading {
		grid-column: 1 / -1;
	}
	@keyframes parasol-palette-spin {
		to {
			rotate: 360deg;
		}
	}
	.parasol-palette-keys {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		flex: none;
	}
	.parasol-palette-or {
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	/* A hint (where a result sits, the command it runs) gives way before the name and never takes
	   more than half the row. Cut, it shows whole in a tooltip. */
	.parasol-palette-hint {
		flex: 0 1000 auto;
		min-width: 0;
		max-width: 50%;
		overflow: hidden;
		text-overflow: ellipsis;
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		white-space: nowrap;
	}
	/* The whole picture, whatever its shape: definite tracks, so a tall one can't stretch the box and get cut off. */
	.parasol-palette-tile-picture {
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		aspect-ratio: 4 / 3;
		border-radius: var(--parasol-radius-6);
		background: var(--muted);
		overflow: hidden;
		& img {
			display: block;
			width: 100%;
			height: 100%;
			min-height: 0;
			object-fit: contain;
		}
	}
	.parasol-palette-tile-picture {
		border-radius: var(--parasol-radius-4);
	}
	/* A page of tiles, three across (two on a phone), each a picture with its name under it. */
	.parasol-palette-tiles {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.25rem;
		align-content: start;
		& .parasol-palette-group,
		& .parasol-palette-skip,
		& .parasol-palette-none {
			grid-column: 1 / -1;
		}
	}
	@media (max-width: 560px) {
		.parasol-palette-tiles {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	/* A gallery's cards: as many across as fit at 9rem or more, from the width the list has (four in
	   the palette's own width, two on a phone), not from the window. */
	.parasol-palette-tiles[data-view='gallery'] {
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr));
	}
	.parasol-palette-tile {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
		min-width: 0;
		padding: 0.375rem 0.375rem 0.4375rem;
		border-radius: var(--parasol-radius-8);
		font-size: var(--parasol-type-body);
		cursor: default;
		&[data-active] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
	}
	/* A gallery page (GalleryPicker's look): the app's card picture, then icon, name, check. */
	.parasol-palette-card {
		display: block;
		pointer-events: none;
	}
	.parasol-palette-tile[data-card] {
		gap: 0.3125rem;
	}
	/* A plain row across a grid of tiles or cards ("Customize look"). */
	.parasol-palette-tiles > .parasol-palette-row[data-wide] {
		grid-column: 1 / -1;
		margin-top: 0.25rem;
	}
	.parasol-palette-tile-name :global(.parasol-palette-tile-icon) {
		flex: none;
		width: 0.875rem;
		height: 0.875rem;
		color: var(--muted-foreground);
		align-self: center;
	}
	.parasol-palette-tile-name :global(.parasol-palette-tile-icon[data-part='current']) {
		margin-left: auto;
		color: var(--foreground);
	}
	.parasol-palette-tile-name {
		display: flex;
		align-items: baseline;
		gap: 0.375rem;
		min-width: 0;
		padding: 0 0.125rem;
	}
	.parasol-palette-foot {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		flex: none;
		height: 2.25rem;
		padding: 0 0.875rem;
		border-top: 1px solid var(--border-subtle);
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		white-space: nowrap;
		overflow: hidden;
		& span {
			display: inline-flex;
			align-items: center;
			gap: 0.375rem;
		}
	}
	.parasol-palette-foot-end {
		margin-left: auto;
	}
	.parasol-palette-none {
		margin: 0;
		padding: 1.25rem 0.5rem;
		text-align: center;
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
</style>
