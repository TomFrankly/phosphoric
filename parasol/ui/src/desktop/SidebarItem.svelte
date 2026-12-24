<!--
  One sidebar row: an icon, a label and an optional count, or a `trailing` snippet (a badge, a
  warning icon) in its place. The active row is a tint fill (design rule 6), with
  aria-current="page". With `href` it is a link, else a button. In a rail a row shows its icon
  only, so a row without one hides there. `icon` is an icon name or an icon value (@parasolui/ui/icon-value:
  a page's own icon, an emoji or a picture, drawn by the kit's Icon). `hue` draws a dot in that categorical hue in the icon's
  place (a label, a calendar, a category), so it needs no icon file and shows in a rail too.

  `menu` is the row's ⋯ button (a ContextMenu.Grip with icon="lucide:ellipsis"), drawn at the
  row's end while the row is pointed at, holds focus or has its menu open, in the count's place.
  It sits straight on the row with no face of its own (only the button's own hover tint), and the
  label makes room for it, ending in an ellipsis before it (Notion's sidebar). It sits beside the
  row's button, not inside it (a button can't hold one).
  For right-click, wrap the row in a ContextMenu.Trigger and spread its props on the SidebarItem.

  Rows nest: `children` are rows under this one, shown while `expanded` (bindable). A chevron takes
  the icon's place while the row is pointed at or focused (always, for a row without an icon, and
  on touch), as in Notion's sidebar; it shows or hides them, as do → and ← on the row. A row with no
  `onclick` or `href` shows or hides them when pressed. `empty` makes a row that may hold rows
  (a page) expandable while it has none: expanded, it says so under itself in that text (Notion's
  "No pages inside").

  `add` is a + button at the row's end, left of ⋯, shown with it (Notion's "Add a page inside"):
  `{ label, onclick }`, its label the tooltip.

  In a rail a parent is one icon. Of its rows only the one that's open shows, under it, and the
  parent looks selected too. Pressing it (or →) opens a menu of its rows beside the rail, drawn with
  labels and chevrons, so a tree of any depth works there; picking a row closes it. A parent that is
  a place of its own (`onclick` or `href`, a unified Inbox) is the menu's first row, `menuLabel`
  ("All inboxes"), above a divider. (Icon-rail gallery: Nested rows 4, Trees 4.)

    <SidebarItem icon="lucide:folder" label="Examples" bind:expanded={open}>
      <SidebarItem icon="lucide:table" label="Editable" onclick={…} />
    </SidebarItem>

    <ContextMenu.Trigger value={chat.id}>
      {#snippet child({ props })}
        <SidebarItem {...props} label={chat.title} onclick={…}>
          {#snippet menu()}<ContextMenu.Grip label="Chat menu" icon="lucide:ellipsis" value={chat.id} />{/snippet}
        </SidebarItem>
      {/snippet}
    </ContextMenu.Trigger>

  In a flat tree (TreeList: a long tree drawn as one list, only the rows near the screen) a row's
  rows aren't nested in it: they're the rows after it. `level` is its depth there (its indent, and
  its aria-level with `posinset` and `setsize`), `expandable` makes it a parent with no `children`,
  and `ontoggle` hears its chevron, its keys and its press open or close it. TreeList gives a row
  all of these in the props it hands the row's snippet.

  In a DesktopShell's narrow stack (its `stack`), pressing a row that goes somewhere (`onclick` or
  `href`) pushes the page over home. `push={false}` for a row that does something in place: Search,
  which opens the command bar, or a row that opens a menu or a dialog (Theme, Open Folder…), which
  would otherwise slide the page in under it.

    <SidebarItem icon={page.icon} label={page.title} onclick={…} children={kids.length ? nested : undefined}
      bind:expanded empty="No pages inside" add={{ label: 'Add a page inside', onclick: () => newPageIn(page.id) }} />
-->
<script lang="ts">
	import { shellTooltip, type ShellTip } from './shellTooltip.svelte'
	import type { Snippet } from 'svelte'
	import ParasolIcon from '../icon.svelte'
	import { NumberRoll } from '../components/number-roll/index.js'
	import type { IconName } from '../icons'
	import Icon from '../components/icon-picker/icon.svelte'
	import type { IconValue } from '../icon-value/value'
	import type { Hue } from '@parasolui/tokens/hues'
	import { hueVar } from '../css-value'
	import { getSidebarMode } from './sidebar'
	import { appHref } from '../components/value/fit'
	import * as Popover from '../components/popover'
	import SidebarModeScope from './SidebarModeScope.svelte'
	import Self from './SidebarItem.svelte'
	import { prefetchIntent } from '../hover-intent'
	import { menuMaxWidthClass } from '../components/menu/menu.variants'
	import { sidebarLink } from './sidebar-link.svelte'

	let {
		icon,
		hue,
		label,
		count,
		trailing,
		menu,
		title,
		active = false,
		href,
		onclick,
		class: extra,
		children,
		expanded = $bindable(false),
		menuLabel,
		prefetch,
		empty,
		add,
		push = true,
		level,
		posinset,
		setsize,
		expandable = false,
		ontoggle,
		...rest
	}: {
		/** An icon name ("lucide:folder"), or an icon value (a page's icon: a set's icon in its color, an emoji, a picture). */
		icon?: IconName | IconValue
		/** A dot in this hue (@parasolui/tokens/hues) in the icon's place. */
		hue?: Hue
		/** The row's text; its tooltip in a rail. */
		label: string
		/** Quiet text at the row's end (an unread count); a number rolls as it changes. */
		count?: number | string
		/** At the row's end instead of the count. */
		trailing?: Snippet
		/** The row's ⋯ menu button, shown on hover and focus (open sidebar only). */
		menu?: Snippet
		/** The tooltip while the sidebar is open (in a rail it is the label). A shortcut goes in
		 * `keys` and shows as key caps: `{ text: 'Search commands', keys: '⌘K' }` (rule 16). */
		title?: string | ShellTip
		/** Marks the row as the current page: a tint fill and aria-current="page". */
		active?: boolean
		/** Makes the row a link to this URL; without it, a button. */
		href?: string
		/** Called when the row is clicked. */
		onclick?: (event: MouseEvent) => void
		/** Rows nested under this one, shown while `expanded`. */
		children?: Snippet
		/** Whether the nested rows show. */
		expanded?: boolean
		/** In a rail's menu, this row's own entry above its rows (a parent with `onclick` or `href`); its label by default. */
		menuLabel?: string
		/** Starts loading what the row opens when the pointer rests on it, it's pressed or it's tabbed to, before the click (prefetchIntent). */
		prefetch?: () => void
		/** The row may hold rows, so it can be expanded while it has none, and then says so in this text under itself ("No pages inside"). Open sidebar only. */
		empty?: string
		/** A + button at the row's end, left of the ⋯ menu, shown with it: its label (the tooltip and name) and what it does ("Add a page inside"). Open sidebar only. */
		add?: { label: string; onclick: (event: MouseEvent) => void; testid?: string }
		/** In a DesktopShell's narrow stack, pressing it shows the page over home. Off for a row that acts in place (Search). */
		push?: boolean
		/** In a flat tree (TreeList): the row's depth, 0 at the top. Its rows are the rows after it, not nested in it. */
		level?: number
		/** In a flat tree: its place among its siblings, from 1 (only some rows are in the page). */
		posinset?: number
		/** In a flat tree: how many siblings it has, itself included. */
		setsize?: number
		/** In a flat tree: the row has rows under it (or may), so it shows a chevron and opens. */
		expandable?: boolean
		/** The row's own controls (its chevron, → and ←, a press on a row that only holds rows) opened or closed it. */
		ontoggle?: (expanded: boolean) => void
		/** Added to the row's own class (a trigger's props carry one; it must not replace the row's). */
		class?: unknown
		/** Anything else goes on the row's element: a Popover or menu trigger's props (ThemeMenu's `trigger`). */
		[key: string]: unknown
	} = $props()

	const mode = getSidebarMode()
	const link = sidebarLink()
	const rail = $derived(mode() === 'rail')
	/** A row of a flat tree: its rows follow it in the list. */
	const flat = $derived(level !== undefined)
	/** It shows or hides rows under it: it has some, or (open sidebar) it may (`empty`). */
	const parent = $derived(!!children || (!rail && (expandable || empty !== undefined)))
	/** The end buttons (+ and ⋯), open sidebar only. */
	const ends = $derived(!rail && (!!menu || !!add))
	/** A row that only holds rows: pressing it shows or hides them. */
	const folder = $derived((!!children || expandable) && !onclick && !href && !rest.onclick)
	function toggle(open: boolean) {
		expanded = open
		ontoggle?.(open)
	}
	/** In a rail, a parent's rows open in a menu beside it (its own action moves into the menu). */
	const flyout = $derived(rail && !!children)
	/** The row's own action, for the menu's first row. */
	function act(e: MouseEvent) {
		;(rest.onclick as Handler<MouseEvent>)?.(e)
		onclick?.(e)
	}
	/** The narrow stack's home: a row that goes somewhere shows its page over home. */
	function pushPage(more: Record<string, unknown>) {
		if (push && link?.stack && (onclick || href || rest.onclick || more.onclick)) link.push()
	}
	let menuOpen = $state(false)
	/** The ⋯ button's width, the room the label leaves for it while it shows. */
	let menuWidth = $state(0)

	type Handler<E> = ((e: E) => void) | undefined
	function onkeydown(e: KeyboardEvent, extra?: Record<string, unknown>) {
		;(rest.onkeydown as Handler<KeyboardEvent>)?.(e)
		;(extra?.onkeydown as Handler<KeyboardEvent>)?.(e)
		if (!parent || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return
		if (flyout) {
			if (e.key !== 'ArrowRight' || menuOpen) return
			menuOpen = true
		} else if (e.key === 'ArrowRight' && !expanded) toggle(true)
		else if (e.key === 'ArrowLeft' && expanded) toggle(false)
		else return
		e.preventDefault()
	}
</script>

{#snippet row(more: Record<string, unknown>)}
	<!-- An <a> or a <button>, both interactive; Svelte can't tell from a dynamic tag. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<svelte:element
		this={href && !flyout ? 'a' : 'button'}
		href={flyout ? undefined : (appHref(href) ?? undefined)}
		type={href && !flyout ? undefined : 'button'}
		data-active={active || undefined}
		aria-current={active ? 'page' : undefined}
		aria-label={rail ? label : undefined}
		aria-expanded={parent && !flyout ? expanded : undefined}
		{...rest}
		{...more}
		onkeydown={(e: KeyboardEvent) => onkeydown(e, more)}
		class={['parasol-sidebar-item', extra as string | undefined]}
		{@attach shellTooltip(menuOpen ? undefined : rail ? { text: label, keys: typeof title === 'object' ? title.keys : undefined } : title)}
		{@attach prefetch && !flyout ? prefetchIntent(prefetch) : undefined}
		onclick={(e: MouseEvent) => {
			;(more.onclick as Handler<MouseEvent>)?.(e)
			if (flyout) return
			act(e)
			if (folder) toggle(!expanded)
			else pushPage(more)
		}}
	>
		{#if typeof icon === 'string'}<ParasolIcon name={icon} class="parasol-sidebar-icon size-4" />
		{:else if icon}<Icon value={icon} size="1rem" class="parasol-sidebar-icon" />
		{:else if hue}<span class="parasol-sidebar-icon parasol-sidebar-dot size-4" style:--dot={hueVar(hue)} aria-hidden="true"></span>{/if}
		{#if !rail}
			<span class="parasol-sidebar-text">{label}</span>
			{#if trailing}<span class="parasol-sidebar-trail">{@render trailing()}</span>
			{:else if count !== undefined}<span class="parasol-sidebar-count">{#if typeof count === 'number'}<NumberRoll value={count} />{:else}{count}{/if}</span>{/if}
		{/if}
	</svelte:element>
{/snippet}

{#if icon || hue || !rail}
<li class="parasol-sidebar-li" style:--parasol-sidebar-menu-w={ends && menuWidth ? `${menuWidth}px` : undefined} style:--parasol-sidebar-level={flat && level ? level : undefined} data-level={flat ? level : undefined} aria-level={flat ? (level ?? 0) + 1 : undefined} aria-posinset={flat ? posinset : undefined} aria-setsize={flat ? setsize : undefined} data-menu={ends || undefined} data-parent={parent ? '' : undefined} data-rail={(children && rail) || undefined} data-bare={(parent && !icon && !hue) || undefined}>
	{#if flyout && children}
		<Popover.Root bind:open={menuOpen}>
			<Popover.Trigger>
				{#snippet child({ props })}{@render row(props)}{/snippet}
			</Popover.Trigger>
			<Popover.Content side="right" align="start" sideOffset={10} class={["parasol-sidebar-flyout w-max min-w-56 gap-0 p-1.5", menuMaxWidthClass]} aria-label={label}>
				<div class="parasol-sidebar-flyout-title" aria-hidden="true">{label}</div>
				<!-- Picking a row (not a folder inside) closes the menu. -->
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
				<ul class="parasol-sidebar-flyout-list" onclick={(e) => { if ((e.target as Element).closest('.parasol-sidebar-item:not([aria-expanded])')) menuOpen = false }}>
					<SidebarModeScope mode="open">
						{#if !folder}
							<Self {icon} {hue} label={menuLabel ?? label} {count} {active} {href} onclick={href ? undefined : act} />
							<li class="parasol-sidebar-flyout-sep" role="separator"></li>
						{/if}
						{@render children()}
					</SidebarModeScope>
				</ul>
			</Popover.Content>
		</Popover.Root>
	{:else}
		{@render row({})}
	{/if}
	{#if parent && !rail}
		<!-- The pointer's way to show or hide the rows; the keyboard's is → and ← on the row. -->
		<button
			type="button"
			class="parasol-sidebar-disclose"
			tabindex="-1"
			aria-label={expanded ? `Hide rows in ${label}` : `Show rows in ${label}`}
			aria-expanded={expanded}
			data-expanded={expanded || undefined}
			data-active={active || undefined}
			{@attach shellTooltip(expanded ? 'Collapse' : 'Expand')}
			onclick={() => toggle(!expanded)}
		>
			<ParasolIcon name="lucide:chevron-right" class="size-3.5" />
		</button>
	{/if}
	{#if ends}
		<span class="parasol-sidebar-menu" bind:offsetWidth={menuWidth}>
			{#if add}
				<!-- The same face as the ⋯ grip beside it. -->
				<button
					type="button"
					class="parasol-sidebar-add parasol-focus inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-(--parasol-radius-6) text-subtle-foreground transition-colors duration-(--parasol-duration-fast) hover:bg-(--parasol-tint-hover) hover:text-foreground"
					aria-label={add.label}
					data-testid={add.testid}
					{@attach shellTooltip(add.label)}
					onclick={(e) => add.onclick(e)}
				>
					<ParasolIcon name="lucide:plus" class="size-4" />
				</button>
			{/if}
			{@render menu?.()}
		</span>
	{/if}
	{#if parent && !flat && (expanded || rail)}
		<!-- In a rail only the open row shows (CSS below), so where you are stays in sight. -->
		<!-- A plain list (no role="group": that takes the list role away, and its <li>s are then list items of nothing; axe `listitem`). -->
		<ul class="parasol-sidebar-sub" aria-label={label} data-rail={rail || undefined}>
			{#if children}{@render children()}{:else}<li class="parasol-sidebar-empty" data-testid="sidebar-empty">{empty}</li>{/if}
		</ul>
	{/if}
</li>
{/if}

<style>
	.parasol-sidebar-li {
		position: relative;
	}
	/* A flat tree's row: indented by its depth, as far as nesting would have (.parasol-sidebar-sub). */
	.parasol-sidebar-li[data-level] {
		margin-inline-start: calc(var(--parasol-sidebar-level, 0) * var(--parasol-space-3));
	}
	/* The ⋯ button: hidden until the row is pointed at, holds focus or has its menu open; then it
	   sits on the row's end, in the count's place, with no face of its own: the row's hover or
	   selected fill shows through, and only the button's own hover tint is drawn (Notion's sidebar).
	   The label makes room for it (below), so nothing shows through under it. */
	.parasol-sidebar-menu {
		position: absolute;
		/* The row's own height: a parent's li also holds its nested rows. */
		top: 0;
		height: var(--parasol-row-h);
		right: 2px;
		display: flex;
		align-items: center;
		gap: 1px;
		opacity: 0;
		pointer-events: none;
	}
	/* Under a finger each is a target of its own (DesktopShell). */
	.parasol-sidebar-menu > :global(button) {
		min-width: var(--parasol-finger, 0px);
		min-height: var(--parasol-finger, 0px);
	}
	/* This row pointed at or focused, not a row nested under it (whose li is inside this one). */
	.parasol-sidebar-li:has(> .parasol-sidebar-item:hover, > .parasol-sidebar-menu:hover, > .parasol-sidebar-disclose:hover) > .parasol-sidebar-menu,
	.parasol-sidebar-li:has(> .parasol-sidebar-item:focus, > .parasol-sidebar-menu:focus-within) > .parasol-sidebar-menu,
	.parasol-sidebar-menu:has(:global([aria-expanded='true'])) {
		opacity: 1;
		pointer-events: auto;
	}
	/* While it shows, the label ends before it (with an ellipsis) and the count or trailing makes
	   way: the row's end is the button's. */
	.parasol-sidebar-li[data-menu]:has(> .parasol-sidebar-item:hover, > .parasol-sidebar-menu:hover, > .parasol-sidebar-disclose:hover) > .parasol-sidebar-item,
	.parasol-sidebar-li[data-menu]:has(> .parasol-sidebar-item:focus, > .parasol-sidebar-menu:focus-within) > .parasol-sidebar-item,
	.parasol-sidebar-li[data-menu]:has(> .parasol-sidebar-menu :global([aria-expanded='true'])) > .parasol-sidebar-item {
		padding-inline-end: calc(var(--parasol-sidebar-menu-w, 1.5rem) + 2px + 0.25rem);
		& > .parasol-sidebar-count,
		& > .parasol-sidebar-trail {
			display: none;
		}
	}
	/* The row keeps its hover face while the pointer is on any part of it: its ⋯ and its chevron
	   are siblings of the row's button, and read as part of the row (Notion's sidebar), each with
	   its own smaller highlight on top. */
	@media (hover: hover) {
		.parasol-sidebar-li:has(> .parasol-sidebar-menu:hover, > .parasol-sidebar-disclose:hover) > .parasol-sidebar-item:not([data-active]):not(:global([data-pointer-idle]) *) {
			background: var(--parasol-tint-hover);
			color: var(--foreground);
		}
	}
	/* The row under an open menu keeps its hover face. */
	.parasol-sidebar-li:has(> .parasol-sidebar-menu :global([aria-expanded='true'])) > .parasol-sidebar-item:not([data-active]) {
		background: var(--parasol-tint-hover);
		color: var(--foreground);
	}
	@media (hover: none) {
		.parasol-sidebar-menu {
			opacity: 1;
			pointer-events: auto;
		}
		.parasol-sidebar-li[data-menu] > .parasol-sidebar-item {
			padding-inline-end: calc(var(--parasol-sidebar-menu-w, 1.5rem) + 2px + 0.25rem);
			& > .parasol-sidebar-count,
			& > .parasol-sidebar-trail {
				display: none;
			}
		}
	}
	.parasol-sidebar-item {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		height: var(--parasol-row-h);
		padding: 0 0.5rem;
		border-radius: var(--parasol-radius-6);
		background: transparent;
		color: var(--muted-foreground);
		font-size: var(--parasol-type-body);
		/* Medium, not body text: a row is a page or a place you go (the look gallery, 2026-11-25). */
		font-weight: 500;
		text-align: start;
		text-decoration: none;
		cursor: pointer;
		/* Not while the keyboard has the list (pointer intent, design rule 21). */
		@media (hover: hover) {
			&:hover:not([data-active]):not(:global([data-pointer-idle]) *) {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
		&[data-active] {
			background: var(--parasol-tint-active);
			color: var(--foreground-strong);
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset-inset);
		}
		/* A drag held over the row's middle drops inside it (sidebarTree). */
		&[data-drop-inside] {
			background: var(--parasol-tint-hover);
			color: var(--foreground);
			box-shadow: inset 0 0 0 var(--parasol-focus-ring-width) var(--parasol-focus-ring-color);
		}
	}
	:global(.parasol-sidebar[data-mode='rail']) .parasol-sidebar-item {
		justify-content: center;
		padding: 0;
	}
	:global(.parasol-sidebar-icon) {
		flex: none;
	}
	/* The same dot an icon file would draw: a 10/24 circle in the 16px icon box. */
	.parasol-sidebar-dot {
		display: grid;
		place-items: center;
		&::after {
			content: '';
			width: 41.667%;
			aspect-ratio: 1;
			border-radius: 50%;
			background: var(--dot);
		}
	}
	.parasol-sidebar-text {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.parasol-sidebar-count {
		flex: none;
		font-size: var(--parasol-type-caption);
		font-variant-numeric: tabular-nums;
		color: var(--subtle-foreground);
	}
	.parasol-sidebar-trail {
		display: inline-flex;
		align-items: center;
		flex: none;
	}
	.parasol-sidebar-item[data-active] .parasol-sidebar-count {
		color: var(--muted-foreground);
	}

	/* ---- Nesting: the chevron sits over the icon's place, at the row's own height. */
	.parasol-sidebar-disclose {
		position: absolute;
		inset-block-start: 0;
		inset-inline-start: 0.25rem;
		display: grid;
		place-items: center;
		/* Under a finger its target runs on past it, over the start of the label (DesktopShell). */
		--parasol-sidebar-reach: max(0px, calc(var(--parasol-finger, 0px) - 1.5rem));
		width: calc(1.5rem + var(--parasol-sidebar-reach));
		padding-inline-end: var(--parasol-sidebar-reach);
		height: var(--parasol-row-h);
		color: var(--muted-foreground);
		opacity: 0;
		pointer-events: none;
		& > :global(svg) {
			position: relative;
			transition: rotate var(--parasol-duration-fast) var(--parasol-ease-out);
		}
		/* Its own highlight, smaller than the row and inside it, as the ⋯ and + buttons' (a ghost
		   button's hover tint, over the row's). */
		&::before {
			content: '';
			position: absolute;
			inset: calc((var(--parasol-row-h) - 1.25rem) / 2) 0.125rem;
			inset-inline-end: calc(0.125rem + var(--parasol-sidebar-reach));
			border-radius: var(--parasol-radius-4);
		}
		/* Not on the open row: its selected fill stays whole under the pointer (rule 6). */
		@media (hover: hover) {
			&:hover:not([data-active])::before {
				background: var(--parasol-tint-hover);
			}
		}
		&[data-expanded] > :global(svg) {
			rotate: 90deg;
		}
		@media (hover: hover) {
			&:hover {
				color: var(--foreground);
			}
		}
	}
	/* Pointed at or focused (this row, not a nested one; :focus-within would catch a nested row's), or a row with no icon: the chevron, not the icon. */
	.parasol-sidebar-li[data-parent]:has(> .parasol-sidebar-item:hover, > .parasol-sidebar-item:focus-visible, > .parasol-sidebar-disclose:hover) > .parasol-sidebar-disclose,
	.parasol-sidebar-li[data-bare] > .parasol-sidebar-disclose {
		opacity: 1;
		pointer-events: auto;
	}
	.parasol-sidebar-li[data-parent]:not([data-rail]):has(> .parasol-sidebar-item:hover, > .parasol-sidebar-item:focus-visible, > .parasol-sidebar-disclose:hover) > .parasol-sidebar-item :global(.parasol-sidebar-icon) {
		visibility: hidden;
	}
	/* A row without an icon keeps the chevron's room before its label. */
	.parasol-sidebar-li[data-bare] > .parasol-sidebar-item {
		padding-inline-start: 1.75rem;
	}
	@media (hover: none) {
		.parasol-sidebar-li[data-parent] > .parasol-sidebar-disclose {
			opacity: 1;
			pointer-events: auto;
		}
		.parasol-sidebar-li[data-parent]:not([data-rail]) > .parasol-sidebar-item :global(.parasol-sidebar-icon) {
			visibility: hidden;
		}
	}
	/* An expanded row with nothing inside says so, where its first row's icon would be, quieter than a row (Notion's "No pages inside"). */
	.parasol-sidebar-empty {
		height: var(--parasol-row-h);
		padding: 0 0.5rem;
		line-height: var(--parasol-row-h);
		color: var(--subtle-foreground);
		font-size: var(--parasol-type-body);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		cursor: default;
	}
	.parasol-sidebar-sub {
		list-style: none;
		margin: 1px 0 0;
		padding: 0 0 0 var(--parasol-space-3);
		display: flex;
		flex-direction: column;
		gap: 1px;
	}
	:global(.parasol-sidebar[data-mode='rail']) .parasol-sidebar-sub {
		padding: 0;
	}

	/* ---- In a rail: a parent shows only its open row, under it, and looks selected itself. */
	.parasol-sidebar-sub[data-rail] > :global(.parasol-sidebar-li:not(:has([data-active]))) {
		display: none;
	}
	.parasol-sidebar-li[data-parent]:has(> .parasol-sidebar-sub[data-rail] :global([data-active])) > .parasol-sidebar-item {
		background: var(--parasol-tint-active);
		color: var(--foreground-strong);
	}
	:global(.parasol-sidebar-flyout-title) {
		padding: 0.25rem 0.5rem 0.375rem;
		font-size: var(--parasol-type-caption);
		font-weight: 600;
		color: var(--subtle-foreground);
	}
	:global(.parasol-sidebar-flyout-sep) {
		height: 1px;
		margin: 0.25rem 0.125rem;
		background: var(--border);
	}
	:global(.parasol-sidebar-flyout-list) {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 1px;
	}
</style>
