<!--
  @component
  The block menu: the grip's click, or ⌘/. Cut, copy and duplicate; Turn into, Color, a callout's Show icon and Show kind, a quote's Quote size; move, insert and delete, for the
  grip's block or every box-selected one (a box selection stays selected after a move or a copy).
  PageEditor calls `open` from the grip's `onmenu`, and the right-click menu (EditorMenu.svelte) calls
  it at the pointer for a right-click on selected blocks or a picture.
-->
<script lang="ts">
	import type { EditorView } from 'prosemirror-view'
	import { nodesAt } from '../model/blocks'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { blockKind, deleteBlocks, duplicateBlocks, insertParagraph, moveBlocks, stepTargetAt, withGroupsAt, type BlockKind, type MoveDirection } from '../extensions/block-commands'
	import { keepBoxed, releaseBlockMenu } from '../extensions/block-handles'
	import { turnKeepingSelection } from '../extensions/block-select'
	import { copySelection } from '../extensions/clipboard'
	import { holdBlockSelection, selectBlocks } from '../extensions/box-select'
	import { blockColorOf, setBlockColor, type BlockColor } from '../extensions/color'
	import { calloutIcon, calloutKindOrNone, toggleCalloutIcon, toggleCalloutKind } from '../extensions/callout'
	import { quoteSizeOf, setQuoteSize, type QuoteSize } from '../extensions/quote'
	import BlockColorMenu from './BlockColorMenu.svelte'
	import { keyLabel } from './keys'
	import { turnKinds } from './turn-kinds'
	import { servicesOf } from '../core/runtime'
	import { canTrash, deletePicture } from '../extensions/media'
	import type { BlockActions } from './block-actions'

	let { view }: { /** The editor, once it's made. */ view: () => EditorView | undefined } = $props()

	/** The menu's blocks (their starts, in one container): the grip's block, or every box-selected one; `boxed` when they're a box selection. */
	type BlockMenu = { own?: BlockActions; touch: boolean; blocks: number[]; boxed: boolean; anchor: HTMLElement | { x: number; y: number }; keyboard: boolean; kind: BlockKind | null; turns: boolean; up: boolean; down: boolean; callout: { icon: boolean; kind: boolean } | null; quote: { size: QuoteSize } | null }
	let blockMenu = $state<BlockMenu | null>(null)
	/** The last menu was a finger's: closing it leaves focus alone. */
	let held = false
	/** The keyboard toolbar's Block options, when it was pressed with focus on it (by key): Esc goes back to it. */
	let opener: HTMLElement | null = null
	// The kit ContextMenu opens beside the grip (drawn by ProseMirror, so it opens from code), and focus goes back to the page.
	const blockMenuAt = $derived(blockMenu && { at: blockMenu.anchor, keyboard: blockMenu.keyboard, returnTo: null })

	/** Opens the menu beside `anchor`: the grip, or a point (a right-click). */
	export function open({ blocks, boxed, anchor, keyboard, own, touch = false }: { blocks: number[]; boxed: boolean; anchor: HTMLElement | { x: number; y: number }; keyboard: boolean; /** The block's own rows (a picture's), above the menu's. */ own?: BlockActions; /** A finger held the block: focus, and the keyboard with it, stays where it is. */ touch?: boolean }) {
		const v = view()
		if (!v) return
		const { doc } = v.state
		held = touch
		const from = document.activeElement
		opener = from instanceof HTMLElement && from.closest('[data-keyboard-toolbar]') ? from : null
		// A grip beside a block outside the box selection lets the box go; inside it, the box stays while the menu has focus.
		if (!boxed) selectBlocks(v, [])
		holdBlockSelection(v, boxed)
		const nodes = nodesAt(doc, blocks)
		const kinds = new Set(nodes.map((n) => blockKind(n)))
		blockMenu = {
			own,
			touch,
			blocks,
			boxed,
			anchor,
			keyboard,
			kind: kinds.size === 1 ? [...kinds][0] : null,
			turns: nodes.some((n) => blockKind(n) !== null),
			up: stepTargetAt(doc, blocks, 'up') !== null,
			down: stepTargetAt(doc, blocks, 'down') !== null,
			// One callout: what it shows, each turned on and off here.
			callout: nodes.length === 1 && nodes[0].type.name === 'callout' ? { icon: !!calloutIcon(nodes[0].attrs.icon), kind: !!calloutKindOrNone(nodes[0].attrs.kind) } : null,
			// One quote: its size, Default or Large.
			quote: nodes.length === 1 && quoteSizeOf(nodes[0]) !== undefined ? { size: quoteSizeOf(nodes[0])! } : null,
		}
	}
	function close() {
		blockMenu = null
		const v = view()
		if (!v) return
		holdBlockSelection(v, false)
		releaseBlockMenu(v)
	}
	/** A row was picked: it closes, and focus is the page's. */
	function picked() {
		opener = null
		close()
	}
	/** Runs a block command on the menu's blocks; the menu closes and the page has focus again. */
	function onBlocks(run: (v: EditorView, m: BlockMenu) => void) {
		const m = blockMenu
		const v = view()
		if (!v || !m) return
		run(v, m)
		picked()
		if (!m.touch) v.focus()
	}
	/** A box selection stays selected after a move or a copy (on the moved blocks, or the copies). */
	const boxedDispatch = (v: EditorView, m: BlockMenu) => (tr: Parameters<EditorView['dispatch']>[0]) => v.dispatch(m.boxed ? keepBoxed(tr) : tr)
	const moveMenu = (dir: MoveDirection) => onBlocks((v, m) => moveBlocks(dir, m.blocks)(v.state, boxedDispatch(v, m)))
	const duplicateMenu = () => onBlocks((v, m) => duplicateBlocks(m.blocks)(v.state, boxedDispatch(v, m)))
	const insertMenu = (where: 'above' | 'below') =>
		onBlocks((v, m) => {
			const set = withGroupsAt(v.state.doc, m.blocks)
			if (m.boxed) selectBlocks(v, [])
			insertParagraph(where === 'above' ? set[0] : set[set.length - 1], where)(v.state, v.dispatch)
		})
	const colorMenu = (color: BlockColor | null) => onBlocks((v, m) => setBlockColor(m.blocks, color)(v.state, boxedDispatch(v, m)))
	const hasColor = (m: BlockMenu) => !!view()?.state.schema.marks.textColor && m.blocks.length > 0
	const colorOf = (m: BlockMenu) => {
		const doc = view()?.state.doc
		return doc ? blockColorOf(nodesAt(doc, m.blocks)) : null
	}
	const calloutMenu = (what: 'icon' | 'kind') => onBlocks((v, m) => (what === 'icon' ? toggleCalloutIcon : toggleCalloutKind)(m.blocks[0])(v.state, v.dispatch))
	const quoteSizeMenu = (size: QuoteSize) => onBlocks((v, m) => setQuoteSize(m.blocks[0], size)(v.state, v.dispatch))
	const QUOTE_SIZES: { value: string; size: QuoteSize; label: string }[] = [
		{ value: 'default', size: null, label: 'Default' },
		{ value: 'large', size: 'large', label: 'Large' },
	]
	/**
	 * Delete. One picture whose file the app can move to its trash (`MediaPaths.trash`): the file
	 * goes to the trash too, and the picture stays when it couldn't be moved (`deletePicture`).
	 * Backspace on a selected picture only takes it out of the page.
	 */
	const deleteMenu = () => {
		const v = view()
		const m = blockMenu
		const node = v && m?.blocks.length === 1 ? v.state.doc.nodeAt(m.blocks[0]) : null
		const paths = v && servicesOf(v.state).mediaPaths
		if (!v || !m || !paths || node?.type.name !== 'image' || !canTrash(String(node.attrs.src ?? ''), paths))
			return onBlocks((v, m) => deleteBlocks(m.blocks)(v.state, v.dispatch))
		const at = m.blocks[0]
		picked()
		void deletePicture(v, at, paths).finally(() => v.isDestroyed || m.touch || v.focus())
	}
	// The turned blocks stay selected when they were (only those at the first one's depth turn).
	const turnMenu = (kind: BlockKind) => onBlocks((v, m) => turnKeepingSelection(m.blocks, kind, m.boxed)(v.state, v.dispatch))
	/** One of the block's own rows (a picture's Add caption). The rows go with the menu, so what to do is read before it closes. */
	const ownMenu = (own: BlockActions, id: string) => {
		picked()
		own.run(id)
	}
	/** Cut and Copy write what ⌘C would for the menu's blocks (selected first, when ⌘/ opened it on the caret's block). */
	const clipMenu = (cut: boolean) =>
		onBlocks((v, m) => {
			if (!m.boxed) selectBlocks(v, m.blocks)
			void copySelection(v, cut)
		})
</script>

<ContextMenu.Root open={!!blockMenu} onOpenChange={(open) => !open && close()}>
	<ContextMenu.Open at={blockMenuAt} />
	<ContextMenu.Content
		class="min-w-56"
		onCloseAutoFocus={(e) => {
			e.preventDefault()
			if (opener?.isConnected) opener.focus()
			else if (!held) view()?.focus()
		}}
		aria-label="Block"
		data-testid="block-menu"
	>
		{#if blockMenu}
			{@const m = blockMenu}
			{#if m.own}
				{@const own = m.own}
				{@const rows = own.rows()}
				{#each rows as row, i (row.id)}
					{#if i && row.group !== rows[i - 1].group}<ContextMenu.Separator />{/if}
					<ContextMenu.Item disabled={row.disabled} onSelect={() => ownMenu(own, row.id)} data-testid="block-own-{row.id}"><ParasolIcon name={row.icon ?? ''} />{row.label}</ContextMenu.Item>
				{/each}
				<ContextMenu.Separator />
			{/if}
			<ContextMenu.Item onSelect={() => clipMenu(true)} data-testid="block-cut"><ParasolIcon name="lucide:scissors" />Cut<ContextMenu.Shortcut keys="⌘X" /></ContextMenu.Item>
			<ContextMenu.Item onSelect={() => clipMenu(false)} data-testid="block-copy"><ParasolIcon name="lucide:copy" />Copy<ContextMenu.Shortcut keys="⌘C" /></ContextMenu.Item>
			<ContextMenu.Item onSelect={duplicateMenu} data-testid="block-duplicate"><ParasolIcon name="lucide:copy-plus" />Duplicate<ContextMenu.Shortcut keys="⌘D" /></ContextMenu.Item>
			<ContextMenu.Separator />
			<ContextMenu.Sub>
				<ContextMenu.SubTrigger disabled={!m.turns} data-testid="block-turn-into"><ParasolIcon name="lucide:repeat-2" />Turn into</ContextMenu.SubTrigger>
				<ContextMenu.SubContent class="min-w-60" data-testid="block-turn-into-menu">
					<!-- One kind of block from a list: the kit's radio rows, so a pick closes the whole menu. -->
					<ContextMenu.RadioGroup value={m.kind}>
						{#each turnKinds(view()!.state) as t (t.id)}
							<ContextMenu.RadioItem value={t.id} indicator="none" onSelect={() => turnMenu(t.id)} data-testid="block-to-{t.id}">
								{#snippet children({ checked })}
									<ParasolIcon name={t.icon} />{t.label}
									<ContextMenu.Shortcut keys={keyLabel(t.key)} />
									<!-- The check's room is kept on every row, so the keys line up. -->
									<span class="grid size-4 shrink-0 place-items-center">{#if checked}<ParasolIcon name="lucide:check" />{/if}</span>
								{/snippet}
							</ContextMenu.RadioItem>
						{/each}
					</ContextMenu.RadioGroup>
				</ContextMenu.SubContent>
			</ContextMenu.Sub>
			{#if hasColor(m)}<BlockColorMenu current={colorOf(m)} onpick={colorMenu} />{/if}
			{#if m.callout}
				<ContextMenu.CheckboxItem checked={m.callout.icon} onCheckedChange={() => calloutMenu('icon')} data-testid="callout-show-icon">Show icon</ContextMenu.CheckboxItem>
				<ContextMenu.CheckboxItem checked={m.callout.kind} onCheckedChange={() => calloutMenu('kind')} data-testid="callout-show-kind">Show kind</ContextMenu.CheckboxItem>
			{/if}
			{#if m.quote}
				<ContextMenu.Sub>
					<ContextMenu.SubTrigger data-testid="quote-size"><ParasolIcon name="lucide:a-large-small" />Quote size</ContextMenu.SubTrigger>
					<ContextMenu.SubContent data-testid="quote-size-menu">
						<!-- One size from two: radio rows, so a pick closes the whole menu. -->
						<ContextMenu.RadioGroup value={m.quote.size ?? 'default'}>
							{#each QUOTE_SIZES as s (s.value)}
								<ContextMenu.RadioItem value={s.value} onSelect={() => quoteSizeMenu(s.size)} data-testid="quote-size-{s.value}">{s.label}</ContextMenu.RadioItem>
							{/each}
						</ContextMenu.RadioGroup>
					</ContextMenu.SubContent>
				</ContextMenu.Sub>
			{/if}
			<ContextMenu.Separator />
			<ContextMenu.Item disabled={!m.up} onSelect={() => moveMenu('up')} data-testid="block-move-up">
				<ParasolIcon name="lucide:arrow-up" />Move up<ContextMenu.Shortcut keys="⌘⇧↑" />
			</ContextMenu.Item>
			<ContextMenu.Item disabled={!m.down} onSelect={() => moveMenu('down')} data-testid="block-move-down">
				<ParasolIcon name="lucide:arrow-down" />Move down<ContextMenu.Shortcut keys="⌘⇧↓" />
			</ContextMenu.Item>
			<ContextMenu.Separator />
			<ContextMenu.Item onSelect={() => insertMenu('above')} data-testid="block-insert-above"><ParasolIcon name="lucide:between-horizontal-end" />Insert above</ContextMenu.Item>
			<ContextMenu.Item onSelect={() => insertMenu('below')} data-testid="block-insert-below"><ParasolIcon name="lucide:between-horizontal-start" />Insert below</ContextMenu.Item>
			<ContextMenu.Separator />
			<ContextMenu.Item variant="destructive" onSelect={deleteMenu} data-testid="block-delete"><ParasolIcon name="lucide:trash-2" />Delete</ContextMenu.Item>
		{/if}
	</ContextMenu.Content>
</ContextMenu.Root>
