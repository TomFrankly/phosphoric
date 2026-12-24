<!--
  @component
  The page's right-click menu (and ⇧F10 or the menu key, at the caret), as Notion's. What it holds
  depends on what was clicked (context-target.ts):
   - text: Cut, Copy, Paste, Paste as plain text; the link items (Add link…, or Open, Copy, Edit and
     Remove link on a link); and Format, the format bar's marks. A read-only page has Copy only.
     With `webSearch` (an address template, `%s` for the words), selected text also has Search the
     web for “…”, which opens the search in a new tab (web-search.ts). An app's own items for the
     selected text (`textItems`, as Add to Dictionary) follow it.
   - box-selected blocks, or a block with no text (a picture, a player): the block menu, opened at
     the pointer (`onblocks`, BlockMenu.svelte), so both menus are one list of items.
  Cut, Copy and Paste are the clipboard extension's commands (they write and read the system
  clipboard with fallbacks); Paste as plain text is the paste extension's, as ⌘⇧V.
  A right-click with Shift or Option/Alt held gets the browser's own menu instead, with its
  spelling suggestions (context-target.ts `wantsNativeMenu`).
-->
<script lang="ts">
	import type { EditorView } from 'prosemirror-view'
	import { TextSelection, type Selection } from 'prosemirror-state'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { isContextMenuKey } from '@parasolui/ui/context-menu'
	import type { BarItem } from '../core/extension'
	import { barItemsOf } from '../core/runtime'
	import { secondaryPress, selectBlocks } from '../extensions/box-select'
	import { copySelection, pasteFromClipboard } from '../extensions/clipboard'
	import { linkAround, openInNewTab, safeHref, setLink, type LinkOpener } from '../extensions/link'
	import { toggle, type MarkName } from '../extensions/marks'
	import { markActive } from '../extensions/menus'
	import { pasteAsPlainText } from '../extensions/paste'
	import { contextTarget, wantsNativeMenu } from './context-target'
	import { keyLabel } from './keys'
	import { searchLabel, searchQuery, webSearchUrl } from './web-search'
	import type { EditorMenuItem } from './editor-menu-item'

	let {
		view,
		readOnly = false,
		onblocks,
		onlink,
		onerror,
		webSearch = null,
		textItems,
		opener,
	}: {
		view: EditorView
		/** Read and copy only. */
		readOnly?: boolean
		/** Opens the block menu for blocks (their starts) at a point. */
		onblocks: (open: { blocks: number[]; boxed: boolean; anchor: { x: number; y: number }; keyboard: boolean }) => void
		/** Opens the format bar's link field on the selection. */
		onlink: () => void
		onerror: (message: string) => void
		/** Search the web for the selected words: the search address with `%s` for them; null leaves the item out. */
		webSearch?: string | null
		/** The app's own items for the selected text (trimmed, never empty), after Search the web. */
		textItems?: (text: string) => EditorMenuItem[]
		/** The app's own pages (PageEditor's `linkOpener`): Open link opens one in the app's new tab, not the browser's. */
		opener?: LinkOpener
	} = $props()

	type TextMenu = { at: { x: number; y: number }; keyboard: boolean; empty: boolean; code: boolean; href: string | null; items: BarItem[]; query: string; own: EditorMenuItem[] }
	let menu = $state<TextMenu | null>(null)
	const menuAt = $derived(menu && { at: menu.at, keyboard: menu.keyboard, returnTo: null })
	/** Runs once the menu has closed and the page has focus again. */
	let after: (() => void) | null = null
	/** The selection when the button went down: the browser may move it before the menu event. */
	let before: Selection | null = null

	function openAt(at: { x: number; y: number }, pos: number | null, keyboard: boolean) {
		const target = contextTarget(view.state, pos, before ?? view.state.selection)
		before = null
		if (target.kind === 'blocks') {
			// The blocks it acts on show as selected, as a grip's click selects them.
			if (!target.boxed) selectBlocks(view, target.blocks)
			// A read-only page's blocks can only be copied.
			if (readOnly) menu = { at, keyboard, empty: false, code: false, href: null, items: [], query: '', own: [] }
			else onblocks({ blocks: target.blocks, boxed: true, anchor: at, keyboard })
			return
		}
		if (!target.selection.eq(view.state.selection)) {
			selectBlocks(view, [])
			view.dispatch(view.state.tr.setSelection(target.selection))
		}
		const { state } = view
		const sel = state.selection
		const text = sel.empty ? '' : state.doc.textBetween(sel.from, sel.to, ' ', ' ').trim()
		menu = {
			at,
			keyboard,
			empty: sel.empty,
			code: !!sel.$from.parent.type.spec.code,
			href: sel instanceof TextSelection ? (linkAround(state, sel.from)?.href ?? null) : null,
			items: barItemsOf(state),
			query: sel.empty ? '' : searchQuery(state.doc.textBetween(sel.from, sel.to, ' ', ' ')),
			own: text && !readOnly && textItems ? textItems(text) : [],
		}
	}

	$effect(() => {
		const dom = view.dom
		const down = (e: MouseEvent) => {
			if (secondaryPress(e)) before = view.state.selection
		}
		const context = (e: MouseEvent) => {
			// Shift or Alt: the browser's own menu, with its spelling suggestions.
			if (wantsNativeMenu(e)) {
				before = null
				return
			}
			e.preventDefault()
			const pos = view.posAtCoords({ left: e.clientX, top: e.clientY })?.pos ?? null
			openAt({ x: e.clientX, y: e.clientY }, pos, false)
		}
		const key = (e: KeyboardEvent) => {
			if (!isContextMenuKey(e)) return
			// Focus inside a block drawn by the app (a database view's own controls): its own menu's key.
			if (e.target instanceof Element && e.target !== dom && e.target.closest('[contenteditable="false"]')) return
			e.preventDefault()
			e.stopImmediatePropagation()
			before = view.state.selection
			const c = view.coordsAtPos(view.state.selection.head)
			openAt({ x: c.left, y: c.bottom }, view.state.selection.head, true)
		}
		dom.addEventListener('mousedown', down, true)
		dom.addEventListener('contextmenu', context)
		dom.addEventListener('keydown', key, true)
		return () => {
			dom.removeEventListener('mousedown', down, true)
			dom.removeEventListener('contextmenu', context)
			dom.removeEventListener('keydown', key, true)
		}
	})

	let list = $state<HTMLElement | null>(null)
	/**
	 * Runs `run` once the menu has left the page: while it plays its closing animation the page
	 * around it can't take focus, so the link field would lose it at once.
	 */
	function whenGone(run: () => void, frames = 60) {
		if (!list?.isConnected || frames <= 0) return run()
		requestAnimationFrame(() => whenGone(run, frames - 1))
	}

	/** Closes the menu, then runs `run` with the page focused. */
	const choose = (run: () => void) => () => {
		after = run
		menu = null
	}
	const cut = choose(() => void copySelection(view, true))
	const copy = choose(() => void copySelection(view))
	const paste = choose(() => void pasteFromClipboard(view, onerror))
	const pastePlain = choose(() => void pasteAsPlainText(view, onerror))
	const openLink = (href: string) =>
		choose(() =>
			openInNewTab(href, opener, () => {
				const url = safeHref(href)
				if (url) window.open(url, '_blank', 'noopener')
			}),
		)
	const copyLink = (href: string) =>
		choose(() => {
			navigator.clipboard?.writeText(href).catch(() => onerror('The browser didn’t let the editor copy the link.'))
		})
	const searchWeb = (query: string) =>
		choose(() => {
			const url = webSearch && webSearchUrl(webSearch, query)
			if (url) window.open(url, '_blank', 'noopener')
		})
	const editLink = choose(() => onlink())
	const removeLink = choose(() => setLink(view, ''))
	const format = (item: BarItem) =>
		choose(() => {
			if (item.mark) toggle(item.mark as MarkName)(view.state, view.dispatch)
			else item.run?.(view.state, view.dispatch, view)
		})
	const on = (item: BarItem) => (item.mark ? !!view.state.schema.marks[item.mark] && markActive(view.state, view.state.schema.marks[item.mark]) : !!item.isActive?.(view.state))
</script>

<ContextMenu.Root open={!!menu} onOpenChange={(open) => !open && (menu = null)}>
	<ContextMenu.Open at={menuAt} />
	<ContextMenu.Content
		bind:ref={list}
		class="min-w-56"
		onCloseAutoFocus={(e) => {
			e.preventDefault()
			view.focus()
			const run = after
			after = null
			if (run) whenGone(run)
		}}
		aria-label="Text"
		data-testid="editor-menu"
	>
		{#if menu}
			{@const m = menu}
			{@const edit = !readOnly}
			{#if edit}<ContextMenu.Item disabled={m.empty} onSelect={cut} data-testid="editor-menu-cut"><ParasolIcon name="lucide:scissors" />Cut<ContextMenu.Shortcut keys="⌘X" /></ContextMenu.Item>{/if}
			<ContextMenu.Item disabled={m.empty} onSelect={copy} data-testid="editor-menu-copy"><ParasolIcon name="lucide:copy" />Copy<ContextMenu.Shortcut keys="⌘C" /></ContextMenu.Item>
			{#if edit}
				<ContextMenu.Item onSelect={paste} data-testid="editor-menu-paste"><ParasolIcon name="lucide:clipboard" />Paste<ContextMenu.Shortcut keys="⌘V" /></ContextMenu.Item>
				<ContextMenu.Item onSelect={pastePlain} data-testid="editor-menu-paste-plain"><ParasolIcon name="lucide:clipboard-type" />Paste as plain text<ContextMenu.Shortcut keys="⌘⇧V" /></ContextMenu.Item>
			{/if}
			{#if webSearch && m.query && webSearchUrl(webSearch, m.query)}
				<ContextMenu.Separator />
				<ContextMenu.Item onSelect={searchWeb(m.query)} data-testid="editor-menu-search-web"><ParasolIcon name="lucide:search" /><ContextMenu.ItemText text={searchLabel(m.query)} /></ContextMenu.Item>
			{/if}
			{#if m.own.length}
				<ContextMenu.Separator />
				{#each m.own as item (item.id)}
					<ContextMenu.Item onSelect={choose(item.run)} data-testid="editor-menu-{item.id}"><ParasolIcon name={item.icon} /><ContextMenu.ItemText text={item.label} /></ContextMenu.Item>
				{/each}
			{/if}
			{#if m.href}
				<ContextMenu.Separator />
				<ContextMenu.Item onSelect={openLink(m.href)} data-testid="editor-menu-open-link"><ParasolIcon name="lucide:external-link" />Open link</ContextMenu.Item>
				<ContextMenu.Item onSelect={copyLink(m.href)} data-testid="editor-menu-copy-link"><ParasolIcon name="lucide:link" />Copy link</ContextMenu.Item>
				{#if edit}
					<ContextMenu.Item onSelect={editLink} data-testid="editor-menu-edit-link"><ParasolIcon name="lucide:pencil" />Edit link…</ContextMenu.Item>
					<ContextMenu.Item onSelect={removeLink} data-testid="editor-menu-remove-link"><ParasolIcon name="lucide:unlink" />Remove link</ContextMenu.Item>
				{/if}
			{:else if edit && !m.empty && !m.code}
				<ContextMenu.Separator />
				<ContextMenu.Item onSelect={editLink} data-testid="editor-menu-add-link"><ParasolIcon name="lucide:link" />Add link…</ContextMenu.Item>
			{/if}
			{#if edit && !m.empty && !m.code && m.items.length}
				<ContextMenu.Sub>
					<ContextMenu.SubTrigger data-testid="editor-menu-format"><ParasolIcon name="lucide:type" />Format</ContextMenu.SubTrigger>
					<ContextMenu.SubContent class="min-w-52" data-testid="editor-menu-format-menu">
						{#each m.items as item (item.id)}
							<!-- choice-ok: not one choice from a list: each row turns a mark on or off (Bold, Italic), and the check says it's on, as in the macOS Format menu. -->
							<ContextMenu.Item onSelect={format(item)} data-testid="editor-menu-{item.id}">
								<ParasolIcon name={item.icon ?? 'lucide:square'} />{item.label}
								{#if on(item)}<ParasolIcon name="lucide:check" class="ml-auto" aria-label="On" />{/if}
								{#if item.keys?.length}<ContextMenu.Shortcut keys={keyLabel(item.keys[0])} class={on(item) ? 'ml-2' : undefined} />{/if}
							</ContextMenu.Item>
						{/each}
					</ContextMenu.SubContent>
				</ContextMenu.Sub>
			{/if}
		{/if}
	</ContextMenu.Content>
</ContextMenu.Root>
