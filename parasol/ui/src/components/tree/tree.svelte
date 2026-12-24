<!--
  An editable tree: a site's nav, a scene's folders. Sections (headings you can add, rename,
  reorder and delete once empty) hold items (pages), and items hold items. Drag an item: the top
  or bottom quarter of a row puts it before or after (a line), the middle puts it under that row
  (a ring); drag a section by its heading. Every drag has a keyboard and a menu route: ⌥↑ ⌥↓
  move up and down, ⌥→ under the item above, ⌥← out; the row's menu (right-click, ⇧F10, its ⋯)
  also has Move To ▸ a section. F2 or a double-click renames in place; Delete asks, then the
  items under it move up.

  A WAI-ARIA tree, one Tab stop: ↑ ↓ move, → opens or goes in, ← closes or goes out, Home End,
  letters jump, ↵ opens the item (`onopen`) or folds a section. Moves are announced.

  Each change is a TreeOp (@parasolui/ui/tree) applied to `tree` at once. `onchange` hears it with
  the new tree; return false, or reject, and the old tree comes back and `onrefused` gets the
  message (a toast). A section with no `label` has no heading, so one unnamed section is a plain
  tree.

    <Tree label="Docs nav" bind:tree current={page} onopen={(n) => go(n.id)}
      onchange={(op) => api.save(op)} onrefused={(m) => toaster.error(m)} />

  Give it a height (a sidebar): it scrolls, with fades at the edges that have more.
-->
<script lang="ts">
	import { tick, untrack } from 'svelte'
	import { SvelteSet } from 'svelte/reactivity'
	import ParasolIcon from '../../icon.svelte'
	import * as ContextMenu from '../context-menu'
	import * as Dialog from '../dialog'
	import InlineEdit from '../inline-edit/inline-edit.svelte'
	import { listFade, revealRow } from '../../list-fade'
	import { announce } from '../../announce'
	import { dragFrom, dropLine, liftGhost, LIFTED, type DropLine, type Ghost } from '../../drag'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import {
		applyTreeOp,
		findNode,
		holds,
		indentOp,
		moveToSectionOp,
		newTreeId,
		nudgeOp,
		nudgeSectionOp,
		outdentOp,
		treeRows,
		type TreeNode,
		type TreeOp,
		type TreeRow,
		type TreeSection,
	} from '../../tree-ops'

	let {
		tree = $bindable(),
		label,
		current,
		onopen,
		onchange,
		onrefused,
		editable = true,
		noun = ['item', 'items'],
		newId = (text: string, t: TreeSection[]) => newTreeId(t, text),
		class: className = '',
		'data-testid': testid = 'tree',
	}: {
		/** The sections and their items. Bindable: each change is applied to it at once. */
		tree: TreeSection[]
		/** The tree's name ("Docs nav"). */
		label: string
		/** The id of the item being shown: marked aria-current, and opened to on first draw. */
		current?: string
		/** ↵ or a click on an item. */
		onopen?: (node: TreeNode) => void
		/** A change, already shown. Return false (or reject) to put the old tree back. */
		onchange?: (op: TreeOp, next: TreeSection[]) => unknown
		/** Why a change didn't happen (refused, or not possible): show it (a toast). It's announced either way. */
		onrefused?: (message: string) => void
		/** Off: a plain nav tree (no drag, menus, rename). */
		editable?: boolean
		/** What an item is, one and many: "page", "pages". */
		noun?: [string, string]
		/** The id for a new item or section (default: from its name, not taken yet). */
		newId?: (label: string, tree: TreeSection[]) => string
		/** Classes added to the tree's outer box. */
		class?: string
		/** Test id on the tree element. Default: 'tree'. */
		'data-testid'?: string
	} = $props()

	const uid = $props.id()
	const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

	/** Folded sections (keys) and opened items (ids). Sections start open, items closed except the way to `current`. */
	const folded = new SvelteSet<string>()
	const opened = new SvelteSet<string>()
	untrack(() => {
		for (let at = current ? findNode(tree, current) : undefined; at?.parent; at = findNode(tree, at.parent.id)) opened.add(at.parent.id)
	})
	const isOpen = (key: string) => (key.startsWith('section:') ? !folded.has(key) : opened.has(key))

	/** A row being typed in: a new item (in a section, or under `parent`) or a new section. */
	type Draft = { kind: 'node'; section: string; parent?: string; from?: string } | { kind: 'section'; from?: string }
	let draft = $state<Draft | null>(null)
	let renaming = $state<string | null>(null)
	let deleting = $state<TreeNode | null>(null)
	/** The row holding the Tab stop. */
	let focusKey = $state<string | null>(null)
	let root = $state<HTMLElement | null>(null)
	let menuAt = $state<ContextMenu.ContextMenuOpen | null>(null)
	/** The row the menu is open for (its key is the menu's value). */
	let menuKey = $state<unknown>(undefined)
	/** Where a drag would land. */
	let dropOn = $state<{ key: string; zone: 'inside' } | null>(null)
	let dragging = $state<string | null>(null)

	const DRAFT_KEY = '__draft'
	const baseRows = $derived(treeRows(tree, isOpen))
	/** The rows, with the draft row where its item will go. */
	const rows = $derived.by(() => {
		const out: (TreeRow | { kind: 'draft'; key: string; level: number })[] = [...baseRows]
		const d = draft
		if (!d) return out
		if (d.kind === 'section') {
			out.push({ kind: 'draft', key: DRAFT_KEY, level: 1 })
			return out
		}
		const inSection = (r: (typeof out)[number]) => r.kind === 'node' && r.section.id === d.section
		let i: number
		let level: number
		if (d.parent) {
			// At the end of what is shown under the parent.
			const at = out.findIndex((r) => r.key === d.parent)
			level = (out[at]?.level ?? 0) + 1
			i = at + 1
			while (i < out.length && out[i].kind === 'node' && out[i].level >= level) i++
		} else {
			// At the end of the section's rows (after its heading when it has one).
			const head = out.findIndex((r) => r.kind === 'section' && r.section.id === d.section)
			const last = out.findLastIndex(inSection)
			level = head >= 0 ? 2 : 1
			i = Math.max(head, last) + 1 || out.length
		}
		out.splice(i, 0, { kind: 'draft', key: DRAFT_KEY, level })
		return out
	})
	const tabKey = $derived(rows.some((r) => r.key === focusKey) ? focusKey : (rows.find((r) => r.key === current)?.key ?? rows[0]?.key))
	const headed = $derived(tree.filter((s) => s.label !== undefined))

	const rowByKey = (key: unknown) => baseRows.find((x) => x.key === key)
	const menuRow = $derived(rowByKey(menuKey) ?? null)
	const rowId = (key: string) => `${uid}-${key.replace(/[^\w-]/g, '_')}`
	const rowEl = (key: string) => root?.querySelector<HTMLElement>(`#${CSS.escape(rowId(key))}`) ?? null
	const titleOf = (r: TreeRow) => (r.kind === 'section' ? (r.section.label ?? '') : r.node.label)
	const hasKids = (r: TreeRow) => (r.kind === 'section' ? true : !!r.node.children?.length)

	async function focusRow(key: string | undefined | null, reveal = true) {
		if (!key) return
		focusKey = key
		await tick()
		const el = rowEl(key)
		if (!el) return
		el.focus({ preventScroll: true })
		if (reveal && root) revealRow(root, el.closest('[data-tree-row]'), '[data-tree-row]')
	}

	let changes = 0
	/** Shows a change at once; puts the old tree back if the host refuses it. */
	async function change(op: TreeOp | null, said?: string) {
		if (!op) return false
		const prev = tree
		let next: TreeSection[]
		try {
			next = applyTreeOp(prev, op)
		} catch (err) {
			refuse((err as Error).message)
			return false
		}
		tree = next
		const seq = ++changes
		if (said) announce(said)
		try {
			const ok = await onchange?.(op, next)
			if (ok === false) throw new Error('That change wasn’t saved')
		} catch (err) {
			// Put the old tree back, unless another change has been made on top of this one since.
			if (seq === changes) tree = prev
			refuse((err as Error)?.message || 'That change wasn’t saved')
			return false
		}
		return true
	}
	function refuse(message: string) {
		announce(message, { assertive: true })
		onrefused?.(message)
	}

	// The keyboard's and the menu's moves, each said out loud (rule 28).
	const nameOf = (id?: string) => (id ? (findNode(tree, id)?.list[findNode(tree, id)!.index].label ?? '') : '')
	async function move(r: TreeRow, how: 'up' | 'down' | 'in' | 'out' | { section: string }) {
		if (r.kind === 'section') {
			if (how !== 'up' && how !== 'down') return
			await change(nudgeSectionOp(tree, r.section.id, how === 'up' ? -1 : 1), `Moved ${r.section.label} ${how}`)
			return focusRow(r.key)
		}
		const id = r.node.id
		if (how === 'in') {
			const above = findNode(tree, id)?.list[r.index - 1]
			if (above) opened.add(above.id)
			await change(indentOp(tree, id), above ? `Moved ${r.node.label} under ${above.label}` : undefined)
		} else if (how === 'out') await change(outdentOp(tree, id), `Moved ${r.node.label} out of ${nameOf(r.parent?.id)}`)
		else if (typeof how === 'object') await change(moveToSectionOp(tree, id, how.section), `Moved ${r.node.label} to ${tree.find((s) => s.id === how.section)?.label ?? 'the end'}`)
		else await change(nudgeOp(tree, id, how === 'up' ? -1 : 1), `Moved ${r.node.label} ${how}`)
		return focusRow(id)
	}

	function toggle(r: TreeRow, to = !isOpen(r.key)) {
		const set = r.kind === 'section' ? folded : opened
		if (r.kind === 'section' ? !to : to) set.add(r.key)
		else set.delete(r.key)
	}

	async function startDraft(d: Draft) {
		renaming = null
		if (d.kind === 'node') {
			folded.delete(`section:${d.section}`)
			if (d.parent) opened.add(d.parent)
		}
		draft = d
		await tick()
		root?.parentElement?.querySelector<HTMLElement>(`[data-tree-row="${DRAFT_KEY}"]`)?.scrollIntoView({ block: 'nearest' })
	}
	async function commitDraft(text: string) {
		const d = draft
		draft = null
		if (!d || !text) return focusRow(d?.from)
		const id = newId(text, tree)
		if (d.kind === 'section') {
			if (await change({ op: 'addSection', id, label: text }, `Added the section ${text}`)) return focusRow(`section:${id}`)
		} else if (await change({ op: 'add', node: { id, label: text }, section: d.section, parent: d.parent }, `Added ${text}`)) return focusRow(id)
		return focusRow(d.from)
	}
	function cancelDraft() {
		const from = draft?.from
		draft = null
		void focusRow(from)
	}

	async function rename(r: TreeRow, text: string) {
		renaming = null
		if (text && text !== titleOf(r)) {
			await change(r.kind === 'section' ? { op: 'renameSection', section: r.section.id, label: text } : { op: 'rename', id: r.node.id, label: text }, `Renamed to ${text}`)
		}
		void focusRow(r.key)
	}

	/** Where focus goes when a row goes: the next row, else the one before. */
	function neighbour(key: string) {
		const i = rows.findIndex((r) => r.key === key)
		return rows[i + 1]?.key ?? rows[i - 1]?.key
	}
	async function remove(r: TreeRow) {
		if (r.kind === 'section') {
			if (r.section.nodes.length) return refuse('Move or delete what’s in it first')
			const next = neighbour(r.key)
			if (await change({ op: 'deleteSection', section: r.section.id }, `Deleted the section ${r.section.label}`)) void focusRow(next)
			return
		}
		deleting = r.node
	}
	let afterDelete: string | undefined
	async function confirmDelete() {
		const node = deleting
		deleting = null
		if (!node) return
		const kids = node.children?.length ?? 0
		afterDelete = kids ? node.children![0].id : neighbour(node.id)
		await change({ op: 'remove', id: node.id }, `Deleted ${node.label}${kids ? `; what was under it moved up` : ''}`)
	}

	// Keys (rule set 18–32): the tree's own, then the editing routes.
	let typed = ''
	let typedAt = 0
	function onkeydown(e: KeyboardEvent, r: TreeRow) {
		const i = rows.findIndex((x) => x.key === r.key)
		const go = (key: string | undefined) => {
			e.preventDefault()
			void focusRow(key)
		}
		if (e.altKey && editable && !e.metaKey && !e.ctrlKey) {
			const how = { ArrowUp: 'up', ArrowDown: 'down', ArrowRight: 'in', ArrowLeft: 'out' }[e.key] as 'up' | 'down' | 'in' | 'out' | undefined
			if (how) {
				e.preventDefault()
				void move(r, how)
			}
			return
		}
		if (e.metaKey || e.ctrlKey || e.altKey) return
		switch (e.key) {
			case 'ArrowDown':
				return go(rows[i + 1]?.key)
			case 'ArrowUp':
				return go(rows[i - 1]?.key)
			case 'Home':
				return go(rows[0]?.key)
			case 'End':
				return go(rows.at(-1)?.key)
			case 'ArrowRight':
				e.preventDefault()
				if (!hasKids(r)) return
				if (!isOpen(r.key)) return toggle(r, true)
				if (rows[i + 1]?.level === r.level + 1) void focusRow(rows[i + 1].key)
				return
			case 'ArrowLeft': {
				e.preventDefault()
				if (hasKids(r) && isOpen(r.key)) return toggle(r, false)
				const up = r.kind === 'node' ? (r.parent ? r.parent.id : r.section.label !== undefined ? `section:${r.section.id}` : undefined) : undefined
				return void focusRow(up)
			}
			case 'Enter':
				e.preventDefault()
				if (r.kind === 'section') toggle(r)
				else onopen?.(r.node)
				return
			case 'F2':
				if (!editable) return
				e.preventDefault()
				renaming = r.key
				return
			case 'Delete':
			case 'Backspace':
				if (!editable) return
				e.preventDefault()
				void remove(r)
				return
		}
		// Letters jump to the next row that starts with what was typed.
		if (e.key.length === 1 && /\S/.test(e.key)) {
			const now = performance.now()
			typed = now - typedAt > 700 ? e.key.toLowerCase() : typed + e.key.toLowerCase()
			typedAt = now
			const order = [...rows.slice(i + (typed.length > 1 ? 0 : 1)), ...rows.slice(0, i + 1)]
			const hit = order.find((x) => x.kind !== 'draft' && titleOf(x).toLowerCase().startsWith(typed))
			if (hit) go(hit.key)
		}
	}

	function onclick(e: MouseEvent, r: TreeRow) {
		focusKey = r.key
		if ((e.target as HTMLElement).closest('[data-twisty]') || r.kind === 'section') return toggle(r)
		onopen?.(r.node)
	}

	function openMenu(e: MouseEvent, r: TreeRow) {
		e.stopPropagation()
		const item = rowEl(r.key)
		item?.focus({ preventScroll: true })
		menuAt = { at: e.currentTarget as HTMLElement, value: r.key, keyboard: e.detail === 0, returnTo: item }
	}

	// Dragging, with the kit's drag gesture, ghost and drop line.
	type Spot = { key: string; zone: 'before' | 'after' | 'inside'; line?: { x: number; y: number; w: number } }
	function press(e: PointerEvent, r: TreeRow) {
		if (!editable || e.button !== 0 || renaming || draft) return
		if ((e.target as HTMLElement).closest('button, input, [data-twisty]')) return
		const el = e.currentTarget as HTMLElement
		let ghost: Ghost | undefined
		let line: DropLine | undefined
		let spot: Spot | null = null
		dragFrom(e, {
			scroller: root,
			start: () => {
				ghost = liftGhost([el], e, { axis: 'y', strip: ['data-tree-row'] })
				line = dropLine(el)
				el.classList.add(LIFTED)
				dragging = r.key
			},
			move: (ev) => {
				ghost?.move(ev)
				spot = spotAt(r, ev.clientY)
				dropOn = spot?.zone === 'inside' ? { key: spot.key, zone: 'inside' } : null
				if (spot?.line) line?.show({ ...spot.line, h: 2 })
				else line?.hide()
			},
			end: (dragged, _, cancelled) => {
				const moves = dragged && !!spot && !cancelled
				ghost?.drop(moves ? () => root?.querySelector(`[data-tree-row="${CSS.escape(r.key)}"]`) : 'start')
				line?.remove()
				el.classList.remove(LIFTED)
				dragging = null
				dropOn = null
				if (dragged && spot && !cancelled) void dropAt(r, spot)
			},
		})
	}

	const rowEls = () => [...(root?.querySelectorAll<HTMLElement>('[data-tree-row]') ?? [])].filter((el) => el.dataset.treeRow !== DRAFT_KEY)

	function spotAt(from: TreeRow, y: number): Spot | null {
		const els = rowEls()
		if (!els.length) return null
		const boxes = els.map((el) => ({ el, key: el.dataset.treeRow!, r: el.getBoundingClientRect() }))
		// The line starts where the row's own content does: its level's indent (--parasol-tree-step each).
		const lineAt = (b: (typeof boxes)[number], atY: number) => {
			const item = b.el.querySelector<HTMLElement>('.parasol-tree-item')
			const indent = item ? parseFloat(getComputedStyle(item).paddingInlineStart) || 0 : 0
			return { x: b.r.left + indent, y: atY - 1, w: b.r.width - indent }
		}
		if (from.kind === 'section') {
			// Sections land before or after another section's block (its heading and rows).
			const heads = boxes.filter((b) => rowByKey(b.key)?.kind === 'section')
			let best: Spot | null = null
			heads.forEach((h, n) => {
				const end = heads[n + 1] ? boxes[boxes.indexOf(heads[n + 1]) - 1] : boxes.at(-1)!
				const top = h.r.top
				const bottom = end.r.bottom
				if (y < top && n > 0) return
				if (y > bottom && n < heads.length - 1) return
				const after = y > top + h.r.height / 2
				best = { key: h.key, zone: after ? 'after' : 'before', line: lineAt(h, after ? bottom : top) }
			})
			return best
		}
		const b = boxes.find((x) => y >= x.r.top && y < x.r.bottom) ?? (y < boxes[0].r.top ? boxes[0] : boxes.at(-1)!)
		const t = rowByKey(b.key)
		if (!t) return null
		if (t.kind === 'section') return { key: t.key, zone: 'inside' }
		if (holds(from.node, t.node.id)) return null
		const f = (y - b.r.top) / b.r.height
		const zone = f < 0.25 ? 'before' : f > 0.75 ? 'after' : 'inside'
		if (zone === 'inside') return { key: t.key, zone }
		return { key: t.key, zone, line: lineAt(b, zone === 'before' ? b.r.top : b.r.bottom) }
	}

	async function dropAt(from: TreeRow, spot: Spot) {
		const t = rowByKey(spot.key)
		if (!t) return
		if (from.kind === 'section') {
			if (t.kind !== 'section' || t.key === from.key) return
			const i = tree.indexOf(from.section)
			let to = tree.indexOf(t.section) + (spot.zone === 'after' ? 1 : 0)
			if (i < to) to--
			if (i !== to) await change({ op: 'moveSection', section: from.section.id, to }, `Moved ${from.section.label}`)
			return focusRow(from.key)
		}
		const id = from.node.id
		if (t.kind === 'section') await change({ op: 'move', id, section: t.section.id, index: t.section.nodes.length }, `Moved ${from.node.label} to ${t.section.label}`)
		else if (spot.zone === 'inside' || (spot.zone === 'after' && t.node.children?.length && isOpen(t.key))) {
			opened.add(t.node.id)
			await change({ op: 'move', id, section: t.section.id, parent: t.node.id, index: spot.zone === 'inside' ? (t.node.children?.length ?? 0) : 0 }, `Moved ${from.node.label} under ${t.node.label}`)
		} else await change({ op: 'move', id, section: t.section.id, parent: t.parent?.id, index: t.index + (spot.zone === 'after' ? 1 : 0) }, `Moved ${from.node.label}`)
		return focusRow(id)
	}
</script>

{#snippet title(r: TreeRow)}
	{#if renaming === r.key}
		<InlineEdit editing value={titleOf(r)} label={r.kind === 'section' ? 'Section name' : `${cap(noun[0])} name`} class="min-w-0 flex-1" oncommit={(text) => rename(r, text)} oncancel={() => ((renaming = null), void focusRow(r.key))} />
	{:else}
		<span class="parasol-tree-label">{titleOf(r)}</span>
	{/if}
{/snippet}

<ContextMenu.Root bind:value={menuKey} onOpenChange={(o) => !o && (menuAt = null)}>
	<ContextMenu.Open at={menuAt} />
	<div class="parasol-tree-box {className}">
		<!-- focus-ok: the treeitems take focus and show the ring; the tree is only their container -->
		<div bind:this={root} class="parasol-tree" role="tree" aria-label={label} data-testid={testid} {@attach listFade()}>
			{#each rows as r (r.key)}
				{#if r.kind === 'draft'}
					<div role="none" class="parasol-tree-row" data-tree-row={DRAFT_KEY} style:--depth={r.level - 1}>
						<div role="treeitem" aria-level={r.level} aria-selected="false" class="parasol-tree-item draft" tabindex="-1">
							<span class="parasol-tree-twisty" aria-hidden="true"></span>
							<InlineEdit editing value="" placeholder={draft?.kind === 'section' ? 'New section' : `New ${noun[0]}`} label={draft?.kind === 'section' ? 'New section name' : `New ${noun[0]} name`} class="min-w-0 flex-1" oncommit={commitDraft} oncancel={cancelDraft} />
						</div>
					</div>
				{:else}
					{@const isSection = r.kind === 'section'}
					{@const kids = hasKids(r)}
					{@const depth = r.level - 1 - (r.kind === 'node' && r.section.label !== undefined ? 1 : 0)}
					<ContextMenu.Trigger value={r.key} disabled={!editable || renaming === r.key}>
						{#snippet child({ props })}
							<!-- svelte-ignore a11y_no_static_element_interactions -->
							<div
								{...props}
								role="none"
								class="parasol-tree-row"
								class:section={isSection}
								class:current={r.key === current}
								class:drop-inside={dropOn?.key === r.key}
								data-drop-inside={dropOn?.key === r.key ? '' : undefined}
								data-tree-row={r.key}
								style:--depth={Math.max(0, depth)}
								onpointerdown={(e) => {
									;(props.onpointerdown as (e: PointerEvent) => void)(e)
									press(e, r)
								}}>
								<!-- svelte-ignore a11y_click_events_have_key_events -->
								<div
									id={rowId(r.key)}
									role="treeitem"
									aria-level={r.level}
									aria-setsize={r.setsize}
									aria-posinset={r.posinset}
									aria-expanded={kids ? isOpen(r.key) : undefined}
									aria-selected={r.key === current}
									aria-current={r.key === current ? 'page' : undefined}
									tabindex={r.key === tabKey ? 0 : -1}
									class="parasol-tree-item"
									class:current={r.key === current}
									class:lifted={dragging === r.key}
									data-testid="tree-row-{r.key}"
									onkeydown={(e) => onkeydown(e, r)}
									onclick={(e) => onclick(e, r)}
									ondblclick={() => editable && (renaming = r.key)}
									onfocus={() => (focusKey = r.key)}>
									<span class="parasol-tree-twisty" data-twisty={kids ? '' : undefined} aria-hidden="true">
										{#if kids}<ParasolIcon name="lucide:chevron-right" class="size-3.5" />{/if}
									</span>
									{#if r.kind === 'node' && r.node.icon}<ParasolIcon name={r.node.icon} class="size-3.5 shrink-0 text-muted-foreground" />{/if}
									{@render title(r)}
								</div>
								{#if editable && renaming !== r.key}
									<!-- Pointer shortcuts to the row's menu; the keyboard has the same through ⇧F10 and the keys above. -->
									<span class="parasol-tree-tools" aria-hidden="true">
										<button
											type="button"
											tabindex="-1"
											class="parasol-tree-tool"
											aria-label={isSection ? `New ${noun[0]} in ${titleOf(r)}` : `New ${noun[0]} under ${titleOf(r)}`}
											data-testid="tree-add-{r.key}"
											{@attach shellTooltip(isSection ? `New ${noun[0]}` : `New ${noun[0]} under this`)}
											onclick={(e) => {
												e.stopPropagation()
												void startDraft(r.kind === 'section' ? { kind: 'node', section: r.section.id, from: r.key } : { kind: 'node', section: r.section.id, parent: r.node.id, from: r.key })
											}}><ParasolIcon name="lucide:plus" class="size-3.5" /></button>
										<button type="button" tabindex="-1" class="parasol-tree-tool" aria-label="More for {titleOf(r)}" data-testid="tree-more-{r.key}" {@attach shellTooltip('More')} onclick={(e) => openMenu(e, r)}><ParasolIcon name="lucide:ellipsis" class="size-3.5" /></button>
									</span>
								{/if}
							</div>
						{/snippet}
					</ContextMenu.Trigger>
				{/if}
			{/each}
		</div>
		{#if editable && (headed.length > 0 || tree.length === 0) && draft?.kind !== 'section'}
			<button type="button" class="parasol-tree-new-section" data-testid="tree-new-section" onclick={(e) => startDraft({ kind: 'section', from: focusKey ?? undefined })}><ParasolIcon name="lucide:plus" class="size-3.5" />New section</button>
		{/if}
	</div>

	<ContextMenu.Content class="min-w-60" data-testid="tree-menu">
		{@const r = menuRow}
		{#if r?.kind === 'node'}
			{@const others = headed.filter((s) => s.id !== r.section.id || r.parent)}
			<ContextMenu.Item onSelect={() => startDraft({ kind: 'node', section: r.section.id, parent: r.node.id, from: r.key })}><ParasolIcon name="lucide:plus" />New {noun[0]} under this</ContextMenu.Item>
			<ContextMenu.Item onSelect={() => (renaming = r.key)}><ParasolIcon name="lucide:pencil" />Rename<ContextMenu.Shortcut keys="F2" /></ContextMenu.Item>
			<ContextMenu.Separator />
			<ContextMenu.Item disabled={r.index === 0} onSelect={() => move(r, 'up')}><ParasolIcon name="lucide:arrow-up" />Move up<ContextMenu.Shortcut keys="⌥↑" /></ContextMenu.Item>
			<ContextMenu.Item disabled={r.index === r.siblings - 1} onSelect={() => move(r, 'down')}><ParasolIcon name="lucide:arrow-down" />Move down<ContextMenu.Shortcut keys="⌥↓" /></ContextMenu.Item>
			<ContextMenu.Item disabled={r.index === 0} onSelect={() => move(r, 'in')}><ParasolIcon name="lucide:arrow-right" />Move under the {noun[0]} above<ContextMenu.Shortcut keys="⌥→" /></ContextMenu.Item>
			<ContextMenu.Item disabled={!r.parent} onSelect={() => move(r, 'out')}><ParasolIcon name="lucide:chevron-left" />Move out<ContextMenu.Shortcut keys="⌥←" /></ContextMenu.Item>
			{#if headed.length > 1}
				<ContextMenu.Sub>
					<ContextMenu.SubTrigger><ParasolIcon name="lucide:folder-input" />Move to</ContextMenu.SubTrigger>
					<ContextMenu.SubContent class="min-w-48">
						{#each headed as s (s.id)}
							<ContextMenu.Item disabled={!others.includes(s)} onSelect={() => move(r, { section: s.id })}><ContextMenu.ItemText text={s.label} /></ContextMenu.Item>
						{/each}
					</ContextMenu.SubContent>
				</ContextMenu.Sub>
			{/if}
			<ContextMenu.Separator />
			<ContextMenu.Item variant="destructive" onSelect={() => remove(r)}><ParasolIcon name="lucide:trash-2" />Delete {noun[0]}<ContextMenu.Shortcut keys="Del" /></ContextMenu.Item>
		{:else if r?.kind === 'section'}
			{@const si = tree.indexOf(r.section)}
			<ContextMenu.Item onSelect={() => startDraft({ kind: 'node', section: r.section.id, from: r.key })}><ParasolIcon name="lucide:plus" />New {noun[0]}</ContextMenu.Item>
			<ContextMenu.Item onSelect={() => (renaming = r.key)}><ParasolIcon name="lucide:pencil" />Rename section<ContextMenu.Shortcut keys="F2" /></ContextMenu.Item>
			<ContextMenu.Separator />
			<ContextMenu.Item disabled={si === 0} onSelect={() => move(r, 'up')}><ParasolIcon name="lucide:arrow-up" />Move up<ContextMenu.Shortcut keys="⌥↑" /></ContextMenu.Item>
			<ContextMenu.Item disabled={si === tree.length - 1} onSelect={() => move(r, 'down')}><ParasolIcon name="lucide:arrow-down" />Move down<ContextMenu.Shortcut keys="⌥↓" /></ContextMenu.Item>
			<ContextMenu.Separator />
			<ContextMenu.Item variant="destructive" disabled={r.section.nodes.length > 0} onSelect={() => remove(r)}><ParasolIcon name="lucide:trash-2" />Delete section</ContextMenu.Item>
		{/if}
	</ContextMenu.Content>
</ContextMenu.Root>

<Dialog.Root open={!!deleting} onOpenChange={(o) => !o && (deleting = null)}>
	<Dialog.Content
		look="surface"
		size="sm"
		showCloseButton={false}
		onCloseAutoFocus={(e: Event) => {
			const to = afterDelete ?? focusKey
			afterDelete = undefined
			if (!to) return
			e.preventDefault()
			void focusRow(to)
		}}>
		{#if deleting}
			<Dialog.Header>
				<Dialog.Title>Delete “{deleting.label}”?</Dialog.Title>
				<Dialog.Description>{deleting.children?.length ? `The ${noun[1]} under it move up into its place.` : `It comes out of the ${label.toLowerCase()}.`}</Dialog.Description>
			</Dialog.Header>
			<Dialog.Footer>
				<Dialog.Cancel />
				<Dialog.Action destructive onclick={confirmDelete}>Delete</Dialog.Action>
			</Dialog.Footer>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<style>
	.parasol-tree-box {
		display: flex;
		flex-direction: column;
		min-height: 0;
		max-height: 100%;
	}
	.parasol-tree {
		/* One level's indent: the twisty's width plus the gap after it, so a child's twisty sits under
		   its parent's icon (or label) and a child's label always starts right of its parent's,
		   whether or not either row has an icon or a twisty. Wider than an icon and its gap (14 + 4). */
		--parasol-tree-step: calc(var(--parasol-space-4) + var(--parasol-space-1));
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior: none;
		padding: var(--parasol-space-1);
	}
	.parasol-tree-row {
		/* The row's fill, which the tools' fade ends in. */
		--fill: transparent;
		position: relative;
		display: flex;
		align-items: center;
		min-width: 0;
		border-radius: var(--parasol-radius-6);
		background: var(--fill);
		@media (hover: hover) {
			&:not(.section):hover {
				--fill: var(--parasol-tint-hover);
			}
		}
		/* Hover never overrides current (rule 6). */
		&.current {
			--fill: var(--parasol-tint-active);
		}
		&.section:not(:first-child) {
			margin-top: var(--parasol-space-2);
		}
		&.drop-inside {
			box-shadow: inset 0 0 0 2px var(--primary);
		}
	}
	.parasol-tree-item {
		display: flex;
		flex: 1;
		align-items: center;
		gap: var(--parasol-space-1);
		min-width: 0;
		height: var(--parasol-space-7);
		padding-inline: calc(var(--depth) * var(--parasol-tree-step)) var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		color: var(--foreground);
		font-size: var(--parasol-type-body);
		cursor: default;
		user-select: none;
		.parasol-tree-row:not(.section) > & {
			cursor: pointer;
		}
		&.current {
			font-weight: 500;
		}
		.section > & {
			color: var(--muted-foreground);
			font-size: var(--parasol-type-label);
			font-weight: 500;
		}
		&.draft {
			padding-inline-end: var(--parasol-space-1);
		}
	}
	.parasol-tree-label {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.parasol-tree-twisty {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--parasol-space-4);
		height: var(--parasol-space-4);
		color: var(--muted-foreground);
		:global(svg) {
			transition: transform var(--parasol-duration-fast, 0.12s);
		}
		[aria-expanded='true'] > & :global(svg) {
			transform: rotate(90deg);
		}
	}
	/* The + and ⋯ sit over the end of the title on hover or focus, on a fade of the row's fill, so titles never rewrap. */
	.parasol-tree-tools {
		position: absolute;
		inset-block: 0;
		right: 0;
		display: none;
		align-items: center;
		gap: 1px;
		padding-inline: var(--parasol-space-4) var(--parasol-space-1);
		border-radius: 0 var(--parasol-radius-6) var(--parasol-radius-6) 0;
		/* The row's fill over the tree's background, faded in over the end of the title. */
		background:
			linear-gradient(to right, transparent, var(--fill) var(--parasol-space-4)),
			linear-gradient(to right, transparent, var(--parasol-tree-bg, var(--background)) var(--parasol-space-4));
		.parasol-tree-row:hover > &,
		.parasol-tree-row:focus-within > & {
			display: flex;
		}
	}
	.parasol-tree-tool {
		display: grid;
		place-items: center;
		width: var(--parasol-space-6);
		height: var(--parasol-space-6);
		padding: 0;
		border-radius: var(--parasol-radius-4);
		color: var(--muted-foreground);
		line-height: 0;
		@media (hover: hover) {
			&:hover {
				color: var(--foreground);
				background: var(--parasol-tint-hover);
			}
		}
	}
	.parasol-tree-new-section {
		display: flex;
		flex: none;
		align-items: center;
		gap: var(--parasol-space-1);
		margin: var(--parasol-space-1);
		padding: var(--parasol-space-1) var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		@media (hover: hover) {
			&:hover {
				color: var(--foreground);
				background: var(--parasol-tint-hover);
			}
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.parasol-tree-twisty :global(svg) {
			transition: none;
		}
	}
</style>
