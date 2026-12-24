<!--
  @component
  A table's row and column menus, opened from the grips on its left and top edges
  (extensions/table/grips.ts): Header row, Insert row above or below, Duplicate, Clear contents
  and Delete for a row; Align left, center or right, Insert column left or right, Duplicate, Clear
  contents and Delete for a column. Each runs the table extension's named command, so each is one
  undo step. The grips get their tooltips from here. With the table tools a row also has
  Move up and Move down, and a column Move left, Move right, Sort A → Z and Sort Z → A.
-->
<script lang="ts">
	import type { EditorView } from 'prosemirror-view'
	import { onMount } from 'svelte'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as ContextMenu from '@parasolui/ui/context-menu'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { commandsOf } from '../core/runtime'
	import { alignAt, connectTableMenu, hasHeaderRow, releaseTableMenu, type TableMenuRequest } from '../extensions/table'

	let { view, asked = null }: { /** The editor. */ view: EditorView; /** A menu asked for while this was loading: it opens at once. */ asked?: TableMenuRequest | null } = $props()

	type Open = TableMenuRequest & { header: boolean; align: 'left' | 'center' | 'right' }
	let menu = $state<Open | null>(null)
	const at = $derived(menu && { at: menu.anchor, keyboard: false, returnTo: null })

	function open(request: TableMenuRequest) {
		const table = view.state.doc.nodeAt(request.tablePos)
		menu = { ...request, header: !!table && hasHeaderRow(table), align: alignAt(view.state) }
	}
	onMount(() => {
		if (asked?.anchor.isConnected) open(asked)
	})
	$effect(() =>
		connectTableMenu(view, {
			open,
			dress: (grip) => shellTooltip({ text: grip.getAttribute('aria-label') ?? '' })(grip),
		}),
	)

	function close() {
		menu = null
		releaseTableMenu(view)
	}
	/** Runs a table command on the selected row or column; the menu closes and the page has focus again. */
	function run(name: string) {
		commandsOf(view.state).get(name)?.run(view.state, view.dispatch, view)
		close()
		view.focus()
	}
	// The table tools' rows show only when the editor has them (PageEditor's `tableTools`).
	const tools = $derived(commandsOf(view.state).has('table.moveRowUp'))
	const align = (value: string) => run(value === 'center' ? 'table.alignCenter' : value === 'right' ? 'table.alignRight' : 'table.alignLeft')
</script>

<ContextMenu.Root open={!!menu} onOpenChange={(open) => !open && close()}>
	<ContextMenu.Open {at} />
	<ContextMenu.Content
		class="min-w-56"
		onCloseAutoFocus={(e) => {
			e.preventDefault()
			view.focus()
		}}
		aria-label={menu?.axis === 'column' ? 'Column' : 'Row'}
		data-testid="table-menu"
	>
		{#if menu}
			{@const m = menu}
			{#if m.axis === 'row'}
				{#if m.index === 0}
					<ContextMenu.CheckboxItem checked={m.header} onCheckedChange={() => run('table.headerRow')} data-testid="table-header-row">Header row</ContextMenu.CheckboxItem>
					<ContextMenu.Separator />
				{/if}
				<ContextMenu.Item onSelect={() => run('table.rowAbove')} data-testid="table-row-above"><ParasolIcon name="lucide:between-horizontal-end" />Insert row above</ContextMenu.Item>
				<ContextMenu.Item onSelect={() => run('table.rowBelow')} data-testid="table-row-below"><ParasolIcon name="lucide:between-horizontal-start" />Insert row below</ContextMenu.Item>
				<ContextMenu.Item onSelect={() => run('table.duplicateRows')} data-testid="table-row-duplicate"><ParasolIcon name="lucide:copy-plus" />Duplicate row</ContextMenu.Item>
				{#if tools}
					<ContextMenu.Item disabled={m.index === 0} onSelect={() => run('table.moveRowUp')} data-testid="table-row-up"><ParasolIcon name="lucide:arrow-up" />Move up</ContextMenu.Item>
					<ContextMenu.Item disabled={m.index >= m.count - 1} onSelect={() => run('table.moveRowDown')} data-testid="table-row-down"><ParasolIcon name="lucide:arrow-down" />Move down</ContextMenu.Item>
				{/if}
				<ContextMenu.Separator />
				<ContextMenu.Item onSelect={() => run('table.clear')} data-testid="table-row-clear"><ParasolIcon name="lucide:eraser" />Clear contents</ContextMenu.Item>
				<ContextMenu.Item variant="destructive" disabled={m.count < 2} onSelect={() => run('table.deleteRows')} data-testid="table-row-delete"><ParasolIcon name="lucide:trash-2" />Delete row</ContextMenu.Item>
			{:else}
				<ContextMenu.RadioGroup value={m.align} onValueChange={align}>
					<ContextMenu.RadioItem value="left" data-testid="table-align-left"><ParasolIcon name="lucide:align-left" />Align left</ContextMenu.RadioItem>
					<ContextMenu.RadioItem value="center" data-testid="table-align-center"><ParasolIcon name="lucide:align-center" />Align center</ContextMenu.RadioItem>
					<ContextMenu.RadioItem value="right" data-testid="table-align-right"><ParasolIcon name="lucide:align-right" />Align right</ContextMenu.RadioItem>
				</ContextMenu.RadioGroup>
				<ContextMenu.Separator />
				<ContextMenu.Item onSelect={() => run('table.columnLeft')} data-testid="table-column-left"><ParasolIcon name="lucide:between-vertical-end" />Insert column left</ContextMenu.Item>
				<ContextMenu.Item onSelect={() => run('table.columnRight')} data-testid="table-column-right"><ParasolIcon name="lucide:between-vertical-start" />Insert column right</ContextMenu.Item>
				<ContextMenu.Item onSelect={() => run('table.duplicateColumns')} data-testid="table-column-duplicate"><ParasolIcon name="lucide:copy-plus" />Duplicate column</ContextMenu.Item>
				{#if tools}
					<ContextMenu.Item disabled={m.index === 0} onSelect={() => run('table.moveColumnLeft')} data-testid="table-column-left-move"><ParasolIcon name="lucide:arrow-left" />Move left</ContextMenu.Item>
					<ContextMenu.Item disabled={m.index >= m.count - 1} onSelect={() => run('table.moveColumnRight')} data-testid="table-column-right-move"><ParasolIcon name="lucide:arrow-right" />Move right</ContextMenu.Item>
					<ContextMenu.Separator />
					<ContextMenu.Item onSelect={() => run('table.sortAsc')} data-testid="table-sort-asc"><ParasolIcon name="lucide:arrow-down-a-z" />Sort A → Z</ContextMenu.Item>
					<ContextMenu.Item onSelect={() => run('table.sortDesc')} data-testid="table-sort-desc"><ParasolIcon name="lucide:arrow-down-z-a" />Sort Z → A</ContextMenu.Item>
				{/if}
				<ContextMenu.Separator />
				<ContextMenu.Item onSelect={() => run('table.clear')} data-testid="table-column-clear"><ParasolIcon name="lucide:eraser" />Clear contents</ContextMenu.Item>
				<ContextMenu.Item variant="destructive" disabled={m.count < 2} onSelect={() => run('table.deleteColumns')} data-testid="table-column-delete"><ParasolIcon name="lucide:trash-2" />Delete column</ContextMenu.Item>
			{/if}
		{/if}
	</ContextMenu.Content>
</ContextMenu.Root>
