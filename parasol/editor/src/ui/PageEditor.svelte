<!--
  @component
  A page of rich text: a ProseMirror editor with its two floating menus, the format bar over a selection and the `/` block menu.
  It holds no storage of its own: `doc` is the saved JSON it opens with, and `onchange` gets the
  new JSON (null when the page is empty) a moment after typing stops, and when it closes. `doc`
  can also be a ProseMirror document already made (`fromMarkdown(text, schema)` with this editor's
  schema): it's taken as it is, without a round trip through JSON.
  Change `doc` from outside (another row) with a {#key} around it; a new `doc` without one is
  taken as an edit made elsewhere to the same page, and comes in around the caret (core/reload.ts).
  What was typed here and isn't in it yet stays: blocks changed on either side are both kept, and a
  block changed on both keeps this side's words and offers the other's (`onconflict`, or a notice
  under the page; until it's answered, what is handed back holds both). An earlier save coming back late changes nothing. Undo goes on working.
  `initialDoc` in place of `doc` is read once and never followed: the app needn't keep the
  page's JSON alive for the editor's life, and opens another version with a {#key}.

  A data view row's page (a journal entry's notes) keeps the doc as the row's body, never in a text
  field: `doc={source.body(id)}` and `onchange={(doc, id) => source.setBody(id, doc)}`; persistSource
  saves bodies with the rows (ViewHost's row-page recipe).

  A saved page is read with `readPage` (model/read.ts): blocks this editor doesn't have (another
  app's tables, toggles) show as unsupported blocks and go back into `onchange`'s JSON untouched.
  If something can't be kept at all, the page opens read-only with a note, and `onchange` isn't
  called for it: nothing is saved over it.

  - `readOnly`: the page can be read, selected and copied, not changed (a page in the Trash, a
    snapshot being previewed). Its menus and grips don't show.
  - `onready` hands over the editor once it's made: its ProseMirror `view`, `history`, the
    editor's own undo stack as a list (steps with a summary, `depth`, `goTo(n)`; history.svelte.ts),
    `flush()`, which hands typing still in its 400 ms pause to `onchange` at once (call it before
    publishing or previewing), and `reveal(target)`, which scrolls to a position, `{ block: n }` or `{ href, nth }` and marks it
    for a moment (extensions/scroll/reveal.ts; `revealIn(element, target)` without the handle).
    `editLink()` opens the link field as ⌘K does, on the selected text or the link the caret is in
    (false when there's nothing to link), and `canEditLink()` says whether it would: for an app's
    command palette's Insert link. Both are also the component's exports, as `pick` and `focus`.
  - `services.uploads.choose(kind)`: the app's media chooser, asked before the file picker by the
    `/` menu's Image and Video and by `pick()` (extensions/media/choose.ts).
  - Undo from outside: the editor registers with `@parasolui/ui/undo`, so in an app that installs
    the router ⌘Z with focus outside any field (the sidebar, a theme menu) undoes the page when it
    was the last thing changed, and puts the caret at the change (undo-surface.ts).
  - `section`: show one heading's section ([{ level, text }, …], outermost heading first; section.ts).
    The page keeps the whole document, so `onchange` hands back the whole page and undo is one
    history; the rest is hidden and can't be reached or changed by this person (a collaborator's
    change still comes in, and the section is found again after it). `onsectiongone` says the
    section isn't in the page (any more), and the whole page shows; `onsection` gets its new path
    when one of its headings is renamed. Showing a section never changes the document. With a
    section shown, the title above is its heading: `renameSection(text)` changes it, and the keys
    between the title and the text go to the section's first line. `addLineAtEnd()` is a click
    below the text: a new last line in the page, or in the section.

  In a page shell (PageShell) the editor is the body under the page's title: the keys go between
  them (ui/title-flow.ts). The title stays the host's; it is never part of the document.

  In a scroll of your own (no PageShell), do as PageShell's does: give the scroll
  `scrollbar-gutter: stable` and `padding-inline-start: var(--parasol-end-gutter, 0px)`, with
  `{@attach gutterVariable()}` (@parasolui/ui/scroll-area) setting that variable to the scrollbar's
  room (0 with overlay scrollbars). A centered column then stays in the middle with classic
  scrollbars, the page doesn't move sideways when it starts to scroll, and a full-bleed child (a
  cover) can take the padding back (`margin-inline-start: calc(-1 * var(--parasol-end-gutter, 0px))`)
  and reach the scroll's start edge, which `stable both-edges` wouldn't let it: nothing draws in a
  gutter. To lay something over the scroll that stops short of its scrollbar, `endGutter(scroller)`
  is the scrollbar's side only.

  Moved to ui/ in the restructure and split: the format bar (FormatBar.svelte), the
  `/` and `@` menus (SlashMenu.svelte) and the block menu (BlockMenu.svelte), then the
  right-click menu (EditorMenu.svelte) and the Paste as menu after a pasted address (UrlPasteMenu.svelte). Extensions' own UI
  (`ui` components) is drawn after them, each given `{ view }`.
-->
<script module lang="ts">
	import { lazy, whenIdle } from '@parasolui/ui/lazy'
	import { touchLater, whenTouched } from '@parasolui/ui/overlay'

	/** The card under a hovered link, only for a page that shows it (`linkPreview`). */
	const linkCard = lazy(() => import('./LinkHoverCard.svelte'), 'The link card', { pick: (m) => m.default })

	/** The right-click menu, loaded once the page has shown: until then the browser's own opens. */
	const editorMenu = lazy(() => import('./EditorMenu.svelte'), 'The right-click menu', { pick: (m) => m.default })

	/** The block menu, loaded once the page has shown; one asked for before then opens as soon as it's in. */
	const blockMenuCode = lazy(() => import('./BlockMenu.svelte'), 'The block menu', { pick: (m) => m.default })

	/** The menu under a pasted address, loaded once someone types or pastes. */
	const pasteMenu = lazy(() => import('./UrlPasteMenu.svelte'), 'The paste menu', { pick: (m) => m.default })

	/** What makes one page of two (the page changed somewhere else while someone types here), loaded once the page has shown. */
	const merging = lazy(() => import('./changed-elsewhere'), 'The code that joins two versions of a page')

	/** The keyboard toolbar and the held block's card are a touch screen's, so they load apart from the page. */
	const touchTools = whenTouched(() => import('./touch-tools'))
</script>

<script lang="ts">
	import { onDestroy, onMount, tick, untrack, type Component } from 'svelte'
	import type { Node } from 'prosemirror-model'
	import type { EditorView } from 'prosemirror-view'
	import type { Transaction } from 'prosemirror-state'
	import { isHistoryTransaction } from 'prosemirror-history'
	import { setHemingway, type HemingwayOptions } from '../extensions/hemingway'
	import { CODE_DEFAULTS, setCodeDefaults, type CodeBlockDefaults } from '../extensions/code'
	import { setBrokenLinks, type BrokenLinks, type LinkOpener } from '../extensions/link'
	import { JUST_LEFT, keepCaret, restoreCaret } from './caret-keep'
	import { announce } from '@parasolui/ui/a11y'
	import { Button } from '@parasolui/ui/button'
	import { Notice } from '@parasolui/ui/notice'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { insertLine } from '@parasolui/ui/drag'
	import { keyLabel } from './keys'
	import { revealRow } from '@parasolui/ui/list'
	import type { Extension, SlashItem } from '../core/extension'
	import { runtimeOf, servicesOf, uiOf } from '../core/runtime'
	import type { MentionHit, Services } from '../core/services'
	import { initBoxSelect } from '../extensions/box-select'
	import { ACCEPT, chooseMedia, hasChooser, insertFiles } from '../extensions/media'
	import { registerRevealable, reveal } from '../extensions/scroll'
	import { loadNaturalDates, mentionHits } from '../extensions/mention'
	import { barState, runMention, sameBar, runSlash, showFormatBar, slashMatches, type BarState, type MenuState, type SlashState, type UrlMenuState } from '../extensions/menus'
	import { addLineAtEnd as addLine, findSection, renameSection as rename, showSection, type SectionStep } from '../extensions/section'
	import { registerEditor } from './editor-registry'
	import { enterFromTitle, firstLineAt, startOfPage } from '../extensions/page-title'
	import { getTitleFlow } from './title-flow'
	import { isEmptyDoc, pageExtensionsWith, readPage, schema } from '../presets/page'
	import { docJSON, isNode, readDoc, readNode, type ReadResult } from '../model/read'
	import { handedDoc, handedRaw, markHanded } from '../model/handed'
	import { buildSchema } from '../core/schema'
	import { createEditor, reloadDoc, pageEditorExtensions } from '../presets/page-editor'
	import { KnownPages } from './known-pages'
	import { bothPages, sameBlock } from '../core/reload'
	import { directiveViews, type DirectiveViews } from './directive-view.svelte'
	import { EditorHistory } from './history.svelte'
	import type { PageConflict, PageEditorHandle } from './editor-handle'
	import { editLink as linkCommand } from '../extensions/link'
	import { editorUndoSurface } from './undo-surface'
	import { onPageLeave, type PageLeaveReason } from '@parasolui/ui/unsaved'
	import { endStep } from '../extensions/history'
	import type { Conflict } from './changed-elsewhere'
	import type BlockMenu from './BlockMenu.svelte'
	import type { EditorMenuItem } from './editor-menu-item'
	import FormatBar from './FormatBar.svelte'
	import type { LinkSearch } from '../extensions/link'
	import SlashMenu from './SlashMenu.svelte'
	import { touchScreen } from './touch-dock.svelte'
	import { keyboardToolbarHost } from './keyboard-host.svelte'
	import { blockActionsAt } from './block-actions'
	import { releaseBlockMenu, type BlockMenuOpen } from '../extensions/block-handles'
	import { findExtensions } from './find-ui'
	import { emojiExtensions, type EmojiSearch } from './emoji-ui'
	import { toggleHeadings as toggleHeadingsExt } from '../extensions/toggle-heading'
	import { tableTools as tableToolsExt } from '../extensions/table-tools'
	import { onWordCount, wordCount, type WordCount } from '../extensions/word-count'
	import { WEB_SEARCH_URL } from './web-search'

	let {
		id = '',
		doc,
		initialDoc,
		placeholder = 'Write, or type / for blocks',
		label = 'Page',
		onchange,
		onexit,
		onconflict,
		readOnly = false,
		section = null,
		onsectiongone,
		onsection,
		onready,
		services,
		linkOptions = false,
		linkPreview = false,
		linkOpener,
		linkSearch,
		directives,
		htmlComments = false,
		hemingway = null,
		output = 'json',
		find = false,
		onwords,
		codeBlocks,
		pictureBar = false,
		brokenLinks = null,
		footnotes = false,
		emoji = false,
		toggleHeadings = false,
		tableTools = false,
		markdownText = true,
		webSearch = false,
		menuItems,
		keyboardToolbar = true,
		extensions: appExtensions,
	}: {
		/** What the page belongs to, handed back with each save: the last save comes after the page has moved on. */
		id?: string
		/** The page, followed: a new one later is an edit made elsewhere, and comes in around the caret. */
		doc?: unknown
		/**
		 * The page, read once when the editor is made and never again, in place of `doc`: the
		 * app needn't keep it (set its copy to null once `onready` fires) and remounts the editor,
		 * with a {#key}, to open another version. JSON or a document already made, as `doc`.
		 */
		initialDoc?: unknown
		/** The line an empty page shows. Default: 'Write, or type / for blocks'. */
		placeholder?: string
		/** The editor's accessible name, usually the page's title; it updates when the title changes. Default: 'Page'. */
		label?: string
		/** Gets the page's new JSON (null when it's empty) and `id`, a moment after typing stops and when the editor closes. */
		onchange: (doc: unknown | null, id: string) => void
		/**
		 * The page may be going away (a reload, the tab closing, the tab hidden) with typing not yet handed back. An app
		 * whose save is a request should send one the browser finishes after the page is gone
		 * (fetch with keepalive). Without it, `onchange` gets it, which may not finish.
		 * `reason` says which: `'closing'` (pagehide, beforeunload) or `'hidden'` (the tab
		 * hidden, often only another tab in front: the page is still there, so the app's ordinary
		 * save works and keeps its bookkeeping, e.g. a document's revision; keep keepalive for closing).
		 */
		onexit?: (doc: unknown | null, id: string, reason: PageLeaveReason) => void
		/**
		 * The page changed somewhere else while someone was typing here, in the same blocks: `mine` is what the page
		 * keeps, `theirs` the other version, each block's JSON. Changes to different blocks are both kept and don't come
		 * here. Return true when the app shows it itself; otherwise a notice under the page offers the other version,
		 * and until it's answered `onchange` and `onexit` get the page with both.
		 */
		onconflict?: (conflicts: PageConflict[], id: string) => boolean | void
		/** Read and copy, never change. */
		readOnly?: boolean
		/** Show only this heading's section (outermost heading first); null or [] shows the whole page. */
		section?: SectionStep[] | null
		/** The section isn't in the page: the whole page shows. */
		onsectiongone?: () => void
		/** The shown section's path changed (one of its headings renamed, here or by a collaborator). */
		onsection?: (path: SectionStep[]) => void
		/** The editor is made: its view and its undo history. */
		onready?: (editor: PageEditorHandle) => void
		/**
		 * This editor's services over the global ones: `pages` (`@parasolui/tree`'s `pagesService`) gives
		 * it page blocks, which need `id` to be the page's id in that tree.
		 */
		services?: Partial<Services>
		/**
		 * A link's bar shows and sets Open in new tab, Mark as nofollow and Mark as sponsored (kept in
		 * the link's Markdown attribute block, `{rel="nofollow"}`). For pages published to the web.
		 */
		linkOptions?: boolean
		/**
		 * A card under a link the pointer rests on (400ms): its address, Copy link and Edit link
		 * (LinkHoverCard.svelte). Hidden while the format bar shows.
		 */
		linkPreview?: boolean
		/**
		 * The app's own pages (`LinkOpener`): `canOpen(href)` says whether a link's address is one
		 * (now, or as a promise), `open(href, { newTab })` opens it. Such a link's card has Open in new
		 * tab, and ⌘-click (Ctrl-click) or Alt+Enter opens it in the app's new tab instead of the
		 * browser's. Without it, every link opens in a browser tab. Follows the prop.
		 */
		linkOpener?: LinkOpener
		/**
		 * The link field (⌘K, the bar's Link button, Add link…) also searches the app's own things,
		 * as WordPress's and Notion's do: called with what's typed (after a pause), at once with a
		 * paste, and with an existing link's address, it answers with `LinkSuggestion`s (`href`,
		 * `title`, `subtitle`, `kind`, `icon`, `group`, and `match` when the query is that thing's
		 * own address). `signal` aborts when a newer query replaces it. Without it, the field is a
		 * plain address field.
		 */
		linkSearch?: LinkSearch
		/**
		 * Markdown leaf directives (`::youtube[id]{start=42}` alone on a line) are blocks: selected,
		 * moved and deleted whole, never typed into, and written back as they were read. Per directive
		 * name, the component that draws it (it gets `DirectiveProps`), or `{ view, insert }` to also
		 * give it a row in the `/` menu; a name not listed shows a quiet box with its name and label
		 * (`{}` turns the blocks on with only those). Read when the editor is made. The document then
		 * has `directive` nodes: read and write its Markdown with `pageSchemaWith({ directives: true })`.
		 */
		directives?: DirectiveViews
		/**
		 * An HTML comment alone on its lines is a block, kept as written: `<!--more-->` shows as a
		 * Read more line, any other as a quiet Comment marker. Read when the editor is made; the
		 * Markdown schema is `pageSchemaWith({ htmlComments: true })`.
		 */
		htmlComments?: boolean
		/**
		 * Hemingway mode (@parasolui/ui/writing): its options while it's on, null when off. Changes take
		 * effect at once, with no undo step. With a title of your own above the editor, put
		 * `data-pm-page` (`HEMINGWAY_PAGE_ATTR`) on an element holding both: the room the mode adds above the
		 * text goes above the title, so the title moves down with the text (PageShell does this).
		 */
		hemingway?: HemingwayOptions | null
		/**
		 * What `onchange` and `onexit` get: `'json'`, the saved JSON (the default), or
		 * `'node'`, the ProseMirror document itself, with nothing worked out at each pause. An app
		 * that keeps the page as Markdown writes it straight from the node (`writeMarkdownCached`,
		 * which writes again only the blocks that changed). The node holds blocks this editor can't
		 * show as `unsupported_block` nodes; `docJSON(node)` is the JSON `'json'` would have given.
		 * Read when the editor is made.
		 */
		output?: 'json' | 'node'
		/**
		 * Find and replace: ⌘F in the page opens a find bar with the selected text, ⌘G and
		 * ⇧⌘G step, Replace and Replace All. Read when the editor is made; off, ⌘F is the browser's.
		 */
		find?: boolean
		/**
		 * The page's word count and the selection's, now and then a moment after each change
		 * (extensions/word-count), for `@parasolui/ui/writing`'s WritingStatus. Read when the editor is made.
		 */
		onwords?: (count: WordCount) => void
		/**
		 * Code blocks' defaults (an app's Settings): `wrap` (on), `lineNumbers` (off), `collapsed`
		 * (off: a block taller than 380px starts collapsed), `tabIndent` (on: Tab and Shift+Tab indent
		 * lines) and `tabSize` (2). A block someone set keeps its own Wrap and Line numbers; the rest
		 * follow a change at once, with no undo step.
		 */
		codeBlocks?: Partial<CodeBlockDefaults>
		/**
		 * A picture's bar: the kit's ActionBar in its corner with Caption, Alt text (a flyout
		 * to write the alt text, kept in the Markdown as `![alt](src)`) and Download, in place of the
		 * lone Caption button. Read when the editor is made.
		 */
		pictureBar?: boolean
		/**
		 * Links the app knows are broken: address → why ('' for no reason given), as stored on
		 * the link. Each link to one gets a dotted destructive underline and an icon whose tooltip
		 * says why (with `linkPreview`, the card says it too, beside Edit link). Decorations only:
		 * the page and its Markdown don't change. Follows the prop; null or {} for none.
		 */
		brokenLinks?: BrokenLinks | null
		/**
		 * Footnotes: ⌘⇧8, the `/` menu and the format bar insert one; a click on a reference
		 * goes to its note and the note's number back; numbers follow the references' order. Markdown
		 * `[^1]`: read and write it with `pageSchemaWith({ footnotes: true })`. Read when the editor is made.
		 */
		footnotes?: boolean
		/**
		 * The emoji list on `:` after a space or at a line's start: the kit's emoji, or the
		 * app's own search. Read when the editor is made.
		 */
		emoji?: boolean | EmojiSearch
		/** Toggle headings: Toggle heading 1–3 in the `/` menu and `> ` in a heading. Read when the editor is made. */
		toggleHeadings?: boolean
		/** Table tools: drag rows and columns by their grips, + on a table's edges, Move and Sort in the row and column menus. Off by default, and the grips still show without it but don't drag, so an app with tables usually turns it on. Read when the editor is made. */
		tableTools?: boolean
		/**
		 * Plain text is Markdown: a copy writes Markdown as its plain text, and pasted
		 * text that reads as Markdown becomes blocks (the default). False: bare text both ways (Copy
		 * plain text as Markdown off in an app's Settings). Follows the prop.
		 */
		markdownText?: boolean
		/**
		 * Search the web for “…” in the right-click menu on selected text, off by default: true
		 * searches DuckDuckGo, or a search address with `%s` for the words (`WEB_SEARCH_ENGINES` has
		 * DuckDuckGo, Google and Bing for an app's setting). Opens in a new tab. Follows the prop.
		 */
		webSearch?: boolean | string
		/**
		 * The app's own items in the right-click menu on selected text (Add to Dictionary), after
		 * Search the web: called with the selection's text, trimmed, as the menu opens.
		 */
		menuItems?: (text: string) => EditorMenuItem[]
		/**
		 * On a touch screen, a row of editing tools on top of the on-screen keyboard while the page
		 * has focus (KeyboardToolbar.svelte): Add block, Turn into, the marks, Link, Mention, Indent,
		 * Outdent, Move up and down, Undo, Redo and Done. It stands in for the format bar over a
		 * selection there. On by default; false keeps the format bar, docked above the keyboard.
		 * Never shown with a mouse. Follows the prop. Where a native shell draws the bar itself
		 * (`setKeyboardToolbarHost` in the package's keyboard entry), the page hands it the tools instead.
		 */
		keyboardToolbar?: boolean
		/**
		 * The app's own extensions, after the page preset's and the ones the props above ask
		 * for: block kinds (`nodes`, with their `markdown` rules and node views), attributes on every
		 * block (`blockAttrs`, kept through Turn into), keys, plugins, commands, `/` menu rows, format
		 * bar buttons and UI. Coming last, a command or node view of the same name replaces the
		 * preset's. Read when the editor is made. Its Markdown schema is
		 * `pageSchemaWith({ extensions })` (with the same `directives`, `htmlComments`, `footnotes`).
		 */
		extensions?: readonly Extension[]
	} = $props()
	// The blocks asked for change what the editor is made of, so they are read once. With none, it is the page preset as ever.
	const extras = untrack(() => ({ directives: !!directives, htmlComments, footnotes }))
	// Find, the word count, the emoji list, toggle headings and table tools add no blocks, only behaviour, after the rest.
	const added = untrack(() => [...(find ? findExtensions : []), ...(onwords ? [wordCount] : []), ...(emoji ? emojiExtensions : []), ...(toggleHeadings ? [toggleHeadingsExt] : []), ...(tableTools ? [tableToolsExt] : [])])
	// The app's own extensions come last: its schema is then `pageSchemaWith({ …extras, extensions })`'s.
	const app = untrack(() => (appExtensions?.length ? [...appExtensions] : []))
	const extensions = extras.directives || extras.htmlComments || extras.footnotes || added.length || app.length ? [...pageExtensionsWith(extras, pageEditorExtensions), ...(extras.directives ? [directiveViews] : []), ...added, ...app] : null
	// A document handed over as made (`fromMarkdown(text, schema)`) is taken as it is when it's of this
	// editor's schema, without the JSON round trip; JSON is read as ever.
	// JSON an editor handed back (kept by the app, often as deep state) opens from the document it
	// was made from, without reading it (or its state proxy) node by node.
	const read = (input: unknown) => {
		const own = extensions ? buildSchema(extensions) : schema
		const raw = handedRaw(input)
		const made = handedDoc(raw)
		if (made) return readNode(own, made)
		const plain = raw ?? input
		return isNode(plain) ? readNode(own, plain) : extensions ? readDoc(own, plain) : readPage(plain)
	}
	const owner = untrack(() => id)
	/** What a hand-over gives the app: null for an empty page, else the JSON or the node (`output`). */
	const asNode = untrack(() => output) === 'node'
	const handed = (d: Node): unknown | null => (isEmptyDoc(d) ? null : asNode ? d : saw((lastHanded = markHanded(docJSON(d), d))))
	/** The JSON last handed back: when it comes back as `doc`, it is this page's own save. */
	let lastHanded: unknown = null
	/** The versions of the page known here: what a new `doc` is checked against (known-pages.ts). */
	const known = new KnownPages()
	/** The JSON objects seen so far, handed back or given: one seen before is put back on purpose, not a fresh copy from a store. */
	const seen = new WeakSet<object>()
	const saw = <T,>(json: T): T => (typeof json === 'object' && json && seen.add(json), json)
	// The page's title above, when the editor sits in a page shell: Enter, Down and Tab come in from
	// it, Up and Backspace go back. With a section shown, the title is its heading and these go to the section's first line.
	const titled = getTitleFlow()?.join({
		hidden: () => !view,
		locked: () => !view?.editable,
		enter: (text) => view && enterFromTitle(view, text),
		down: (x) => view && firstLineAt(view, x),
		start: () => view && startOfPage(view),
	})

	/** How long after the last keystroke the page is handed back. */
	const SAVE_AFTER = 400
	/** The longest typing without a pause goes before it's handed back, or a page's own time if handing it back is slow (a very long page). */
	const LONGEST = 1500
	/** After an `onchange` that threw, how long until the page is handed back again. */
	const TRY_AGAIN = 5000
	/** When the oldest change not yet handed back was made. */
	let since = 0
	let longest = LONGEST

	let mount: HTMLDivElement
	let fileInput: HTMLInputElement
	let view: EditorView | undefined
	const history = new EditorHistory(() => view)
	// ⌘Z from outside the editor (a theme picked, the sidebar) still undoes the page when it was the
	// last thing changed, in an app that installs the undo router (undo-surface.ts).
	const undoSurface = editorUndoSurface(() => view, untrack(() => label))
	let saveTimer: ReturnType<typeof setTimeout> | undefined
	let unregisterReveal: (() => void) | undefined
	let unregisterView: (() => void) | undefined
	let formatBar = $state<{ focusBar: () => boolean }>()
	/** Alt+F10 (Google Docs', Word's): the format bar over the selection, focus on its first control. */
	function barKey(event: KeyboardEvent) {
		if (event.key !== 'F10' || !event.altKey || event.metaKey || event.ctrlKey || !view || readOnly) return
		const now = barState(view)
		if (!now) return
		event.preventDefault()
		bar = now
		tick().then(() => formatBar?.focusBar())
	}
	let unsaved: Node | null = null
	let blockMenu = $state<ReturnType<typeof BlockMenu>>()
	type BlockMenuAsk = Parameters<ReturnType<typeof BlockMenu>['open']>[0]
	async function showBlockMenu(ask: BlockMenuAsk) {
		if (!blockMenu) {
			try {
				await blockMenuCode.load()
			} catch {
				if (view) releaseBlockMenu(view)
				return fail('The block menu didn’t load. Check your connection and try again.')
			}
			await tick()
		}
		blockMenu?.open(ask)
	}
	/** The block menu from its grip, a key or the keyboard toolbar. Where a picture's bar isn't shown (a touch screen), its rows are here too. */
	function openBlockMenu(m: Parameters<BlockMenuOpen>[0]) {
		const own = view && touch && m.blocks.length === 1 ? blockActionsAt(view, m.blocks[0]) : undefined
		void showBlockMenu({ ...m, own })
	}
	/** A finger held a block: its menu, drawn by the shell around the page where there is one. */
	function holdBlock({ pos, x, y }: { pos: number; x: number; y: number }): void {
		const v = view
		const node = v?.state.doc.nodeAt(pos)
		if (!v || !node) return
		const own = blockActionsAt(v, pos)
		const host = keyboardToolbarHost()
		if (!host?.card) return void showBlockMenu({ blocks: [pos], boxed: false, anchor: { x, y }, keyboard: false, own, touch: true })
		const card = host.card
		touchTools().then(
			(m) => !v.isDestroyed && v.state.doc.nodeAt(pos) === node && m.showHeldCard(card, v, pos, own),
			(err) => console.error("The block's menu didn't load", err),
		)
	}

	let bar = $state<BarState | null>(null)
	let slash = $state<SlashState | null>(null)
	let urlMenu = $state<UrlMenuState | null>(null)
	let slashIndex = $state(0)
	let slashEl = $state<HTMLElement | null>(null)
	/** The address being typed into the bar's link field, or null when the field is closed. */
	let linkDraft = $state<string | null>(null)
	let error = $state('')
	/** Part of the saved page couldn't be kept (model/read.ts): it opens read-only, so a save can't lose it. */
	let unreadable = $state(false)
	let errorTimer: ReturnType<typeof setTimeout> | undefined
	let accept = $state(ACCEPT)
	/** The extensions' own UI (`ui` components, each given `{ view }`), drawn once the editor is made. */
	let extensionUI = $state<Component<{ view: EditorView }>[]>([])
	let editor = $state<EditorView | undefined>()

	/** The `@` menu shows at most this many of the app's things (dates always show). */
	const MENTION_MAX = 12
	/** The phrase reader for typed dates arrived (readDates): the menu reads again. */
	let phrases = $state(false)
	/** Loads what reads dates typed after `@`, once the page has the caret: a page only read doesn't fetch it. */
	function readDates(): void {
		loadNaturalDates().then(() => (phrases = true), () => {})
	}
	/** The `@` menu's rows; the `[[` menu (Link to page) has the app's things only. */
	const hitsFor = (s: SlashState) => mentionHits(s.query, view && servicesOf(view.state).mentions, { dates: s.trigger !== '[[' }).slice(0, MENTION_MAX)
	/** The `/` menu's rows: best matches first, only those that fit the caret's line. */
	const slashFor = (s: SlashState) => (view ? slashMatches(view.state, s.query, s) : [])
	const matches = $derived(slash?.kind === 'block' ? slashFor(slash) : [])
	const hits = $derived(slash?.kind === 'mention' ? (void phrases, hitsFor(slash)) : [])

	function save(leaving = false) {
		handOver((d) => onchange(d, owner), leaving)
	}
	/** The page as it's saved: with both versions of what nobody has chosen between yet, so the other one is never only here. */
	const kept = (d: Node): Node => (conflicts.length ? merging.current!.withBoth(d, conflicts) : d)
	/** Hands back what isn't yet. When the app's own code throws, the typing is still here, and is handed back again. */
	function handOver(give: (doc: unknown | null) => void, leaving = false) {
		// A page that can't be read is the app's to keep: nothing is saved over it until someone asks (saveMine).
		// Nor over one that isn't in this one yet; going away, both are handed over, as well as can be done without the code.
		if (unreadable || (waiting && !leaving)) return
		clearTimeout(saveTimer)
		const mine = waiting ? view!.state.doc : unsaved
		if (!mine) return
		const d = waiting ? bothPages(kept(mine), waiting.doc, waiting.bases) : kept(mine)
		const start = performance.now()
		// With a page waiting this one isn't saved as it is: coming back, the two are joined.
		if (!waiting) {
			unsaved = null
			since = 0
		}
		known.add(d)
		try {
			give(handed(d))
		} catch (err) {
			known.drop(d)
			unsaved ??= mine
			saveTimer = setTimeout(pause, TRY_AGAIN)
			throw err
		}
		longest = Math.max(LONGEST, (performance.now() - start) * 40)
	}
	function saveOnExit(reason: PageLeaveReason) {
		// What's typed after coming back is an undo step of its own.
		if (view && !view.isDestroyed) view.dispatch(endStep(view.state.tr))
		takeIn(true)
		handOver((d) => (onexit ? onexit(d, owner, reason) : onchange(d, owner)), true)
	}
	// A new `doc` from outside (an edit made elsewhere: another tab, another window) shows up. Only
	// what differs changes (reloadDoc), so the caret, the selection, the scroll and undo stay. This
	// editor's own saves come back too, sometimes late: those change nothing. With words here the
	// other side hasn't seen, both are kept (core/merge.ts).
	/** Opened from `initialDoc`: read once, never followed. */
	const once = untrack(() => initialDoc !== undefined)
	$effect(() => {
		if (once) return
		const input = doc
		// Before the editor is made there is nothing to reload: onMount reads it (once).
		if (!view) return
		// Read untracked: only a new `doc` counts, not each node of a deep state proxy (a signal per
		// node, and the whole page read again after each pause in typing). Its own save coming back
		// is the document already shown.
		untrack(() => {
			const raw = handedRaw(input) ?? input
			if (raw === lastHanded && lastHanded !== null) {
				known.answer(null)
				return
			}
			const fresh = typeof raw === 'object' && raw !== null && !seen.has(raw)
			saw(raw)
			const page = read(input)
			if (!page.readOnly && !unreadable && known.answer(page.doc, fresh)) return
			// What both sides may have started from, as it was when the first page to wait came in: later, those pages are forgotten.
			waiting = { ...page, bases: waiting?.bases ?? known.bases(fresh) }
			takeIn()
		})
	})
	/** A page that came in and isn't in this one yet: the code that joins them is still on its way, or a word is being composed. */
	let waiting: (ReadResult & { bases: Node[] }) | null = null
	/** Someone's words are on a page whose saved copy can't be read any more: saved only if they say so. */
	let stuck = $state(false)
	let conflicts = $state.raw<Conflict[]>([])
	/** The code that joins two pages didn't load, and `waiting` still waits: nothing here is saved. */
	let apart = $state(false)
	/** The page that came in, put in this one. */
	function takeIn(leaving = false): void {
		// Changing the page under a word being composed would end it: when it's done.
		if (!waiting || !view || view.isDestroyed || (view.composing && !leaving)) return
		const page = waiting
		if (page.readOnly) {
			waiting = null
			unreadable = true
			clearTimeout(saveTimer)
			// Words typed here and not saved stay on the page; it can't be saved over the one that came.
			stuck = !!unsaved || apart || conflicts.length > 0
			apart = false
			if (!stuck) reloadDoc(view, page.doc)
			return
		}
		const wasUnreadable = unreadable && !stuck
		unreadable = stuck = false
		const bases = wasUnreadable ? [] : page.bases
		const was = view.state.doc
		const open = conflicts
		if (!bases.length || (!open.length && ((!unsaved && bases.length === 1) || sameBlock(was, page.doc)))) return show(page.doc, page.doc)
		const code = merging.current
		if (!code) {
			// One try at a time; the next is with the next typing, or once the connection is back.
			if (!asked)
				asked = merging.load().then(
					() => ((asked = undefined), (again = false), takeIn()),
					(err) => {
						asked = undefined
						// The connection came back while this try was failing.
						if (again) return ((again = false), takeIn())
						console.error("The code that joins two versions of a page didn't load", err)
						apart = !!waiting
					},
				)
			return
		}
		if (!open.length && !unsaved && code.nearest(bases, page.doc) === bases.at(-1)) return show(page.doc, page.doc)
		const now = code.join(bases, was, page.doc, open, known.given())
		let taken: boolean | void = false
		try {
			taken = now.found.length > 0 && onconflict?.(now.found.map((c) => ({ mine: docJSON(c.mine), theirs: docJSON(c.theirs) })), owner)
		} catch (err) {
			console.error('onconflict failed, so the page shows the other version itself', err)
		}
		conflicts = taken ? now.open : [...now.open, ...now.found]
		show(now.doc, page.doc)
	}
	let asked: Promise<void> | undefined
	let again = false
	/** The notice was answered: what is saved has both versions, so the page is saved again as chosen. */
	function answered() {
		conflicts = []
		if (!view) return
		if (!known.isNewest(view.state.doc)) return changed(view.state.doc)
		// Keep both, of a page saved with both: saving it once more could only go over a newer one.
		clearTimeout(saveTimer)
		unsaved = null
		since = 0
	}
	/** Puts `next` on show; `theirs` is what the app has. What it doesn't have yet is saved. */
	function show(next: Node, theirs: Node) {
		waiting = null
		apart = false
		known.add(theirs, true)
		if (reloadDoc(view!, next)) applySection()
		clearTimeout(saveTimer)
		unsaved = null
		since = 0
		if (next !== theirs && !sameBlock(kept(view!.state.doc), theirs)) changed(view!.state.doc)
	}
	/** "Save mine instead": over a saved copy that can't be read, or one that couldn't be joined with this. */
	function saveMine() {
		if (waiting) known.add(waiting.doc, true)
		waiting = null
		unreadable = stuck = apart = false
		unsaved ??= view!.state.doc
		save()
	}
	/** Shows the `section` prop's section (again: a loaded document starts with the whole page). */
	function applySection() {
		if (!view) return
		const path = untrack(() => section)
		if (!showSection(view, path)) untrack(() => onsectiongone?.())
	}
	let mounted = $state(false)
	/** The editor has focus (kept for keepCaret: a removed editor may not say it lost it). */
	let focused = false
	/** A finger is the main pointer: the keyboard toolbar can show. Read once, as the format bar reads it. */
	const touch = touchScreen()
	/** The page has focus, for the keyboard toolbar (only kept on a touch screen). */
	let typing = $state(false)
	/** Counts the page's changes and selection moves on a touch screen, so the toolbar's pressed tools follow. */
	let revision = $state(0)
	let toolbarHeight = $state(0)
	/** A finger is writing on the page. */
	const touchTyping = $derived(touch && typing && !readOnly && !unreadable)
	const toolbarShown = $derived(keyboardToolbar && touchTyping)
	// A host outside the page (a native shell's bar on its keyboard) draws it instead.
	const toolbarHost = $derived(keyboardToolbarHost())
	/** What only a finger wants (the keyboard toolbar, keeping its line in sight), once it's in: a page with a mouse never fetches it. */
	let tools = $state.raw<Awaited<ReturnType<typeof touchTools>>>()
	$effect(() => {
		if (touchTyping && !tools) touchTools().then((m) => (tools = m), (err) => console.error("The keyboard toolbar didn't load", err))
	})
	$effect(() => untrack(() => whenIdle(blockMenuCode, editorMenu, ...(readOnly ? [] : [merging]))))
	$effect(() => {
		if (linkPreview) linkCard.preload()
	})
	/** The bar's room on the keyboard: none where a host outside the page draws it. */
	const barRoom = $derived(toolbarShown && !toolbarHost ? toolbarHeight : 0)
	let menuRoom = $state(0)
	/** Counts what moves the caret on a touch screen: an edit, a key. A menu that measures again doesn't. */
	let caretMoves = $state(0)
	$effect(() => {
		const kept = tools
		if (kept) untrack(() => kept.keepCaretShown({ view: () => editor, host: () => mount, active: () => touchTyping, taken: () => barRoom + menuRoom, moves: () => caretMoves }))
	})
	/** When it last lost focus: the browser often takes it a moment before the editor is removed. */
	let blurredAt = 0
	// Hemingway mode follows the prop: on with its options, off with null. Read whole, so a change to one option applies.
	$effect(() => {
		const options = hemingway ? $state.snapshot(hemingway) : null
		if (mounted && view && !readOnly) setHemingway(view, options)
	})
	// Code blocks' defaults follow the prop, compared by value (a parent that builds a new object each time changes nothing).
	const codeKey = $derived(JSON.stringify(codeBlocks ?? {}))
	$effect(() => {
		const defaults = { ...CODE_DEFAULTS, ...(JSON.parse(codeKey) as Partial<CodeBlockDefaults>) }
		if (mounted && view) untrack(() => setCodeDefaults(view!, defaults))
	})
	// Markdown as plain text follows the prop: the copy and the paste read the option when they run.
	$effect(() => {
		const on = markdownText
		const ctx = mounted && view ? runtimeOf(view.state)?.ctx : undefined
		if (ctx) ctx.options.markdownText = on
	})
	// Broken links follow the prop (setBrokenLinks changes nothing when they're the same).
	$effect(() => {
		const links = brokenLinks instanceof Map ? new Map(brokenLinks) : brokenLinks ? { ...brokenLinks } : null
		if (mounted && view) untrack(() => setBrokenLinks(view!, links))
	})
	// The path compared by value: a parent that builds a new array each time doesn't reapply it.
	const sectionKey = $derived(JSON.stringify(section ?? []))
	$effect(() => {
		void sectionKey
		if (mounted) untrack(applySection)
	})
	// The label follows the prop (the page's title renamed), set as the view's attribute so
	// ProseMirror keeps it on later updates instead of putting the first one back.
	$effect(() => {
		const name = label
		if (!mounted || !view) return
		untrack(() => {
			if (!view || view.dom.getAttribute('aria-label') === name) return
			const base = view.props.attributes
			const attrs = typeof base === 'function' ? base(view.state) : base
			view.setProps({ attributes: { ...(attrs ?? {}), 'aria-label': name } })
		})
	})
	$effect(() => {
		const locked = readOnly || unreadable
		if (!mounted || !view) return
		// setProps runs the menu plugin, which reads and sets `slash` and `bar`: untracked, or each
		// menu change re-runs this effect, which reports the menus again, in a loop.
		untrack(() => view!.setProps({ editable: () => !locked }))
		// A read-only page is still a text box a screen reader can read in; it says it can't be changed.
		if (locked) view.dom.setAttribute('aria-readonly', 'true')
		else view.dom.removeAttribute('aria-readonly')
		if (locked)
			untrack((): void => {
				bar = null
				slash = null
				urlMenu = null
				linkDraft = null
			})
	})
	function changed(d: Node) {
		// Not this person's (the page tree adding its pages to a page that can't be read): never saved over the app's.
		if (unreadable && !stuck) return
		unsaved = d
		if (!since) {
			since = Date.now()
			// Once a burst of typing, so one that failed (offline) is tried again, but not on every key.
			if (!pasteMenu.current) pasteMenu.preload()
			if (!merging.current) merging.load().catch(() => {})
		}
		clearTimeout(saveTimer)
		saveTimer = setTimeout(pause, waiting ? SAVE_AFTER : Math.max(0, Math.min(SAVE_AFTER, since + longest - Date.now())))
	}
	/** Typing stopped, or went on for long enough. */
	function pause() {
		takeIn()
		if (!waiting) save()
		// A page that came in is waiting for its code or for a word being composed: saving now would write over it.
		// Once the code has failed, the next typing asks again.
		else if (!apart) saveTimer = setTimeout(pause, SAVE_AFTER)
	}
	function fail(message: string) {
		error = message
		clearTimeout(errorTimer)
		errorTimer = setTimeout(() => (error = ''), 8000)
	}
	// The menu plugin reports from inside any transaction, including one an effect dispatches: read
	// untracked, so that effect doesn't come to depend on the menus it changes.
	const menus = (s: MenuState) => untrack(() => showMenus(s))
	function showMenus(s: MenuState) {
		if (readOnly) return
		// The link field takes focus from the editor; the bar stays while it's being typed in.
		// A bar that would draw the same stays as it is, so the format bar isn't drawn again.
		if ((linkDraft === null || s.bar) && !sameBar(bar, s.bar)) bar = s.bar
		if (s.bar === null && linkDraft !== null && view?.hasFocus()) linkDraft = null
		if (s.slash?.query !== slash?.query) slashIndex = 0
		slash = s.slash
		urlMenu = s.url
	}
	/** Opens the format bar's link field on the selection (the right-click menu's Add link… and Edit link…). */
	function showLinkField() {
		if (!view) return
		view.focus()
		const now = barState(view)
		if (!now) return
		bar = now
		// The field once the bar is drawn: the bar moves to the shell's root as it's made, which
		// would take focus from a field made with it.
		tick().then(() => {
			if (bar) linkDraft = now.href ?? ''
		})
	}
	/** ⌘K: the bar shows at once (no wait), with its link field open on the link there is, or empty. */
	function openLinkField(v: EditorView) {
		if (readOnly) return
		showFormatBar(v)
		showLinkField()
	}
	function slashKey(event: KeyboardEvent, s: SlashState): boolean {
		const list: (SlashItem | MentionHit)[] = s.kind === 'mention' ? hitsFor(s) : slashFor(s)
		if (!list.length) return false
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			slashIndex = (slashIndex + (event.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length
			// A long list scrolls the new row into view, as every kit menu does.
			tick().then(() => revealRow(slashEl, slashEl?.querySelector('[data-highlighted]')))
			return true
		}
		if (event.key === 'Enter' || event.key === 'Tab') {
			const item = list[Math.min(slashIndex, list.length - 1)]
			if (s.kind === 'mention') pickMention(item as MentionHit, s)
			else pickSlash(item as SlashItem, s)
			return true
		}
		return false
	}
	function pickMention(hit: MentionHit, s = slash) {
		if (view && s) runMention(view, s, hit)
	}
	function pickSlash(item: SlashItem, s = slash) {
		if (!view || !s) return
		const wants = runSlash(view, s, item)
		if (wants) pick(wants)
	}

	/**
	 * Opens the app's media chooser (`services.uploads.choose`), or the file picker without one; what
	 * is chosen lands where the caret is.
	 */
	export function pick(kind?: 'image' | 'video') {
		if (view && hasChooser(view)) {
			const at = view
			void chooseMedia(at, kind ?? 'image', fail).then(() => at.isDestroyed || at.focus())
			return
		}
		accept = kind === 'image' ? ACCEPT.split(',').filter((t) => t.startsWith('image/')).join(',') : kind === 'video' ? ACCEPT.split(',').filter((t) => !t.startsWith('image/')).join(',') : ACCEPT
		requestAnimationFrame(() => fileInput.click())
	}
	/**
	 * Hands typing still waiting for its pause to `onchange` now, synchronously (nothing when it's all
	 * handed over). Also on `onready`'s handle.
	 */
	export function flush() {
		save()
	}
	/** Puts the caret in the page (at its end). */
	export function focus() {
		view?.focus()
	}
	/** A click below the text: the caret on a new last line of the page (or of the shown section), or on its last line when that's already empty. */
	export function addLineAtEnd() {
		if (view && !view.isDestroyed) addLine(view)
	}
	/** Renames the shown section's heading (the title over a section). False when no section shows or nothing changed. */
	export function renameSection(text: string): boolean {
		return !!view && !view.isDestroyed && rename(view, text)
	}
	/** The heading that starts section `path` on screen, if the page has it (to keep it in view as the whole page comes back). */
	export function headingElement(path: SectionStep[]): HTMLElement | null {
		if (!view || view.isDestroyed) return null
		const range = findSection(view.state.doc, path)
		const dom = range ? view.nodeDOM(range.head) : null
		return dom instanceof HTMLElement ? dom : null
	}
	/** ⌘K's command, asked from outside (an app's command palette): the field opener is this editor's. */
	const linkFieldCommand = linkCommand(() => openLinkField)
	/** The editor's opener reads the prop when asked, so a new `linkOpener` applies without a new editor. */
	const appLinks: LinkOpener = {
		canOpen: (href) => linkOpener?.canOpen(href) ?? false,
		open: (href, how) => linkOpener?.open(href, how),
	}
	/** Whether `editLink()` would open the link field now: text selected, or the caret in a link. */
	export function canEditLink(): boolean {
		return !!view && !view.isDestroyed && !readOnly && !unreadable && linkFieldCommand(view.state, undefined, view)
	}
	/**
	 * Opens the link field, as ⌘K: on the selected text or the link the caret is in, for an
	 * app's Insert link. False when there is nothing to link; the editor takes focus either way.
	 */
	export function editLink(): boolean {
		if (!view || !canEditLink()) return false
		return linkFieldCommand(view.state, view.dispatch, view)
	}
	function picked() {
		const files = [...(fileInput.files ?? [])]
		fileInput.value = ''
		if (view && files.length) insertFiles(view, files, null, fail)
		view?.focus()
	}
	/**
	 * Undo and redo say which step they took back or did again, as Google Docs does: the
	 * caret alone doesn't say what changed. Other changes are said by ui/announce.ts.
	 */
	function sayUndo(tr: Transaction, depth: number) {
		if (!isHistoryTransaction(tr) || history.depth === depth) return
		const undid = history.depth < depth
		const step = history.steps[undid ? history.depth : history.depth - 1]
		announce(`${undid ? 'Undo' : 'Redo'}${step ? `: ${step.summary}` : ''}`)
	}
	/** Asks the menu plugin to measure again: the pane scrolled or the window changed size. */
	const remeasure = () => view && (bar || slash || urlMenu) && view.dispatch(view.state.tr.setMeta('remeasure', true))

	onMount(() => {
		const input = untrack(() => (once ? initialDoc : doc))
		const page = read(input)
		saw(handedRaw(input) ?? input)
		unreadable = page.readOnly
		const own = untrack(() => services)
		if (!page.readOnly) known.add(page.doc, true)
		view = createEditor(mount, {
			doc: page.doc,
			...(extensions && { extensions, directives: untrack(() => directives) }),
			// Its own services; with `pages` (the tree), page blocks report to it as this page's (extensions/page).
			...(own && { services: own, ...(own.pages && owner && { page: owner }) }),
			placeholder,
			label,
			codeBlocks: untrack(() => codeBlocks && $state.snapshot(codeBlocks)),
			pictureBar: untrack(() => pictureBar),
			markdownText: untrack(() => markdownText),
			brokenLinkTip: (el, text) => shellTooltip({ text })(el),
			...(typeof emoji === 'function' && { emojiSearch: emoji }),
			onchange: changed,
			onmenus: menus,
			onslashkey: slashKey,
			onlinkfield: openLinkField,
			linkOpener: appLinks,
			onerror: fail,
			title: titled?.title,
			onsection: (path) => untrack(() => (path ? onsection?.(path) : onsectiongone?.())),
			blockMenu: { onmenu: openBlockMenu, onhold: holdBlock, onlift: () => keyboardToolbarHost()?.lift?.(), touches: touchLater, grip: (el) => shellTooltip({ text: 'Drag to move, click for options', keys: '⌘/' })(el) },
			insertLine: { line: insertLine, button: (el) => shellTooltip({ text: 'Insert a paragraph here' })(el) },
			toggleChevron: (el) => {
				// Open or Close, as the toggle is now; the tip is put back with the new word on each change.
				let off: (() => void) | undefined
				let was: boolean | undefined
				return {
					update: (open) => {
						if (open === was) return
						was = open
						off?.()
						off = shellTooltip({ text: open ? 'Close' : 'Open', keys: keyLabel('Mod-Enter') })(el) || undefined
					},
					destroy: () => off?.(),
				}
			},
			ontransaction: (tr, before, after) => {
				const depth = history.depth
				history.track(tr, before, after)
				// Untracked: a transaction an effect dispatches must not make that effect depend on the count.
				if (touch) untrack(() => typing && (revision++, (tr.docChanged || tr.selectionSet) && caretMoves++))
				undoSurface.track(tr)
				sayUndo(tr, depth)
			},
		})
		if (untrack(() => readOnly) || unreadable) view.setProps({ editable: () => false })
		editor = view
		extensionUI = uiOf(view.state) as Component<{ view: EditorView }>[]
		applySection()
		mounted = true
		unregisterReveal = registerRevealable(view)
		unregisterView = registerEditor(mount, view)
		view.dom.addEventListener('keydown', barKey)
		// The same page shown another way (Open in, Focus mode) makes this editor anew: carry the caret over.
		view.dom.addEventListener('focus', () => ((focused = true), touch && (typing = true), readDates()))
		// A focused page taken out of the document (its pane closed, a layout swapped) blurs while Svelte's
		// block is still removing it, before this component's teardown, when setting state is an error
		// unless it's untracked.
		view.dom.addEventListener('blur', () => untrack(() => ((focused = false), typing && (typing = false), (blurredAt = Date.now()))))
		if (!untrack(() => readOnly) && restoreCaret(owner, view)) ((focused = true), readDates())
		untrack(() => onready?.({ view: view!, history, reveal: (target) => !!view && reveal(view, target), flush: () => (takeIn(true), save()), editLink, canEditLink }))
		// A drag from the page's margin selects whole blocks: the margin is the host's box area (an
		// element marked data-box-select-area, the page around the editor), else the editor's own parent.
		const stopBox = initBoxSelect(view, mount.closest<HTMLElement>('[data-box-select-area]') ?? mount.parentElement ?? mount)
		window.addEventListener('scroll', remeasure, { capture: true, passive: true })
		window.addEventListener('resize', remeasure)
		const online = () => ((again = !!asked), takeIn())
		window.addEventListener('online', online)
		const stopLeave = onPageLeave(saveOnExit, window, true)
		const stopWords = untrack(() => onwords) ? onWordCount(view, (count) => onwords?.(count)) : () => {}
		return () => {
			stopWords()
			stopBox()
			stopLeave()
			window.removeEventListener('online', online)
			window.removeEventListener('scroll', remeasure, { capture: true })
			window.removeEventListener('resize', remeasure)
		}
	})
	onDestroy(() => {
		if (view) keepCaret(owner, view, focused || view.hasFocus() || Date.now() - blurredAt < JUST_LEFT)
		undoSurface.unregister()
		titled?.leave()
		takeIn(true)
		save(true)
		clearTimeout(errorTimer)
		unregisterReveal?.()
		unregisterView?.()
		view?.destroy()
	})
</script>

<div class="pm-host" bind:this={mount} data-testid="page-editor"></div>
{#if unreadable && !stuck}<p class="mt-2 text-label text-muted-foreground" role="status">Part of this page can't be read here, so it's read-only.</p>{/if}
{#if stuck || apart}
	<div class="sticky bottom-2 z-10 mt-2" data-testid="changed-elsewhere">
		<Notice tone="error" icon="lucide:triangle-alert">
			{stuck ? "This page was changed somewhere else and can't be read here, so what you typed isn't saved." : "This page was also changed somewhere else. The two versions can't be put together right now, so what you typed isn't saved."}
			{#snippet action()}<Button size="xs" variant="outline" onclick={saveMine}>Save mine instead</Button>{/snippet}
		</Notice>
	</div>
{:else if merging.current && editor && conflicts.length}
	<merging.current.ChangedElsewhere view={editor} {conflicts} onanswer={answered} />
{/if}
{#if error}<p class="mt-2 text-label text-destructive" role="alert">{error}</p>{/if}
<input bind:this={fileInput} type="file" class="hidden" multiple {accept} onchange={picked} tabindex="-1" aria-hidden="true" />

{#if blockMenuCode.current}<blockMenuCode.current bind:this={blockMenu} view={() => view} />{/if}
<!-- The menus draw once the editor is made (they're placed at the shell around its host). -->
{#if editor}
	<FormatBar bind:this={formatBar} view={editor} bind:bar bind:linkDraft near={editor.dom} {remeasure} {linkOptions} {linkSearch} keyboardBar={touch && keyboardToolbar} />
	<SlashMenu {slash} {matches} {hits} bind:index={slashIndex} bind:list={slashEl} near={editor.dom} docked={touch} above={barRoom} bind:taken={menuRoom} onpick={(item) => pickSlash(item)} onmention={(hit) => pickMention(hit)} />
	{#if toolbarShown && tools}
		{#if toolbarHost}
			<tools.KeyboardToolbarHosted view={editor} {revision} host={toolbarHost} onlink={showLinkField} canLink={canEditLink} onpick={(kind) => pick(kind)} />
		{:else}
			<tools.KeyboardToolbar view={editor} {revision} near={editor.dom} bind:height={toolbarHeight} onlink={showLinkField} canLink={canEditLink} />
		{/if}
	{/if}
	{#if pasteMenu.current}<pasteMenu.current url={urlMenu} view={editor} near={editor.dom} />{/if}
	{#if editorMenu.current}<editorMenu.current view={editor} readOnly={readOnly || unreadable} onblocks={(m) => void showBlockMenu(m)} onlink={showLinkField} onerror={fail} webSearch={webSearch === true ? WEB_SEARCH_URL : webSearch || null} textItems={menuItems} opener={appLinks} />{/if}
	{#if linkPreview && linkCard.current}<linkCard.current view={editor} opener={linkOpener} hidden={!!bar || linkDraft !== null} readOnly={readOnly || unreadable} onedit={showLinkField} onerror={fail} />{/if}
	{#each extensionUI as Extra, i (i)}
		<Extra view={editor} />
	{/each}
{/if}
