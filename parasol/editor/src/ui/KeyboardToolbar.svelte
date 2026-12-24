<!--
  @component
  The keyboard toolbar: a row of editing tools on top of a phone's on-screen keyboard, as Notion's
  and Google Docs' apps have one. PageEditor draws it on a touch screen (`pointer: coarse`) while
  the page has focus; with a mouse it never shows, and the format bar and grips work as ever.

  The row scrolls sideways: Add block (the `/` menu), Turn into, Bold, Italic, Underline,
  Strikethrough, Code, Link, Mention (the `@` menu), Indent, Outdent, Move up, Move down, Block
  options (the block menu, which a touch screen has no grip for), the
  extensions' and the app's own tools (`keyboardItems`, `setHostKeyboardItems`), Undo and Redo.
  Done, pinned at the end, closes the keyboard. Turn into swaps the row for the block
  kinds, with Back to return. Each tool runs the page's own command (keyboard-toolbar.ts), and a
  press never takes focus from the text, so the keyboard stays up.

  It sits on the keyboard's top edge: the visual viewport's bottom (touch-dock.svelte.ts), which
  follows the keyboard on iOS Safari and Android Chrome. Where the app has turned on the
  VirtualKeyboard API's `overlaysContent`, it sits at `env(keyboard-inset-height)` instead.

  `inline` draws it in place instead, for a preview of it with a mouse (the catalog's example).
-->
<script lang="ts">
	import type { EditorView } from 'prosemirror-view'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Button } from '@parasolui/ui/button'
	import { rovingToolbar } from '@parasolui/ui/toolbar'
	import type { BlockKind } from '../extensions/block-commands'
	import { floating, fixedAt } from './floating'
	import { caretKind, hasCommand, markActive, pressKey, runCommand, toggleMark, TOOLBAR_MARKS, turnInto, typeTrigger } from './keyboard-toolbar'
	import { turnKinds } from './turn-kinds'
	import { keyboardItemsOf } from '../core/runtime'
	import { keyboardOverlaid, visibleArea } from './touch-dock.svelte'

	let {
		view,
		revision = 0,
		near,
		height = $bindable(0),
		onlink,
		canLink,
		inline = false,
	}: {
		/** The editor the bar's tools act on. */
		view: EditorView
		/**
		 * Changes with each change to the page or its selection, so the pressed tools follow
		 * (PageEditor counts its transactions). Without it, the bar reads the page again after its
		 * own presses, typing and selection changes.
		 */
		revision?: number
		/** The editor's host: the bar is drawn at the shell around it. */
		near: HTMLElement
		/** The bar's height, for the menus that sit above it. */
		height?: number
		/** Opens the link field on the selection (PageEditor's ⌘K). */
		onlink: () => void
		/** Whether there is something to link: text selected, or the caret in a link. */
		canLink: () => boolean
		/** Drawn where it is in the page, not on the keyboard: a preview. */
		inline?: boolean
	} = $props()

	const area = visibleArea()
	const overlaid = keyboardOverlaid()
	let panel = $state<'tools' | 'turn'>('tools')
	let row = $state<HTMLElement>()

	// Read again on each change to the page or the selection: the host's count, and the bar's own.
	let seen = $state(0)
	const again = () => seen++
	$effect(() => {
		const dom = view.dom
		dom.addEventListener('input', again)
		dom.addEventListener('keyup', again)
		document.addEventListener('selectionchange', again)
		return () => {
			dom.removeEventListener('input', again)
			dom.removeEventListener('keyup', again)
			document.removeEventListener('selectionchange', again)
		}
	})
	const pm = $derived((void revision, void seen, view.state))
	const kind = $derived(caretKind(pm))
	const kinds = $derived(turnKinds(pm))
	const extra = $derived(keyboardItemsOf(pm))
	const linkable = $derived((void pm, canLink()))
	const can = (name: string) => (void pm, hasCommand(pm, name) && runCommand(view, name, true))

	const style = $derived.by(() => {
		if (inline) return ''
		const a = area.current
		if (overlaid) return `left:0;right:0;bottom:env(keyboard-inset-height, 0px)`
		return `${fixedAt(near, a.left, a.top + a.height - height)};width:${Math.round(a.width)}px`
	})

	function turn(next: BlockKind) {
		turnInto(view, next)
		panel = 'tools'
	}
	function done() {
		panel = 'tools'
		;(view.dom as HTMLElement).blur()
	}
	// Back to the start of the row when the panel changes, so its first tool shows.
	$effect(() => {
		void panel
		if (row) row.scrollLeft = 0
	})
	/** Adds a listener for as long as the element is drawn. */
	function on(node: HTMLElement, type: string, listener: () => void) {
		node.addEventListener(type, listener)
		return () => node.removeEventListener(type, listener)
	}
	const tool = 'size-11 shrink-0 text-muted-foreground [&_svg]:size-5'
	const pressedClass = 'bg-muted text-foreground'
</script>

<!-- A press must not take focus from the text: the keyboard would close. -->
<div
	{@attach (node) => (inline ? undefined : floating(node, near).destroy)}
	class="pm-keyboard-bar {inline ? 'relative rounded-md border' : 'fixed border-t'} flex items-center border-parasol-menu-border bg-parasol-menu-bg text-foreground"
	{style}
	bind:offsetHeight={height}
	role="toolbar"
	aria-label="Editing tools"
	tabindex="-1"
	onmousedown={(e) => e.preventDefault()}
	{@attach (node) => on(node, 'click', again)}
	{@attach rovingToolbar()}
	data-keyboard-toolbar
	data-testid="keyboard-toolbar"
>
	<div class="pm-keyboard-row flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto px-1" bind:this={row}>
		{#if panel === 'turn'}
			<Button variant="ghost" size="icon-lg" class={tool} aria-label="Back" onclick={() => (panel = 'tools')} data-testid="kb-back"><ParasolIcon name="lucide:chevron-left" /></Button>
			{#each kinds as k (k.id)}
				<Button
					variant="ghost"
					class="h-11 shrink-0 gap-1.5 px-3 {kind === k.id ? pressedClass : 'text-muted-foreground'}"
					aria-pressed={kind === k.id}
					onclick={() => turn(k.id)}
					data-testid="kb-turn-{k.id}"><ParasolIcon name={k.icon} />{k.label}</Button
				>
			{/each}
		{:else}
			<Button variant="ghost" size="icon-lg" class={tool} aria-label="Add block" onclick={() => typeTrigger(view, '/')} data-testid="kb-add"><ParasolIcon name="lucide:plus" /></Button>
			<Button variant="ghost" size="icon-lg" class={tool} aria-label="Turn into" disabled={!kind} onclick={() => (panel = 'turn')} data-testid="kb-turn"><ParasolIcon name="lucide:repeat-2" /></Button>
			<span class="mx-0.5 h-6 w-px shrink-0 bg-border" aria-hidden="true"></span>
			{#each TOOLBAR_MARKS as mark (mark.name)}
				{#if pm.schema.marks[mark.name]}
					{@const pressed = markActive(pm, mark.name)}
					<Button variant="ghost" size="icon-lg" class="{tool} {pressed ? pressedClass : ''}" aria-label={mark.label} aria-pressed={pressed} onclick={() => toggleMark(view, mark.name)} data-testid="kb-{mark.name}"><ParasolIcon name={mark.icon} /></Button>
				{/if}
			{/each}
			<Button variant="ghost" size="icon-lg" class={tool} aria-label="Link" disabled={!linkable} onclick={onlink} data-testid="kb-link"><ParasolIcon name="lucide:link" /></Button>
			{#if pm.schema.nodes.mention}
				<Button variant="ghost" size="icon-lg" class={tool} aria-label="Mention" onclick={() => typeTrigger(view, '@')} data-testid="kb-mention"><ParasolIcon name="lucide:at-sign" /></Button>
			{/if}
			<span class="mx-0.5 h-6 w-px shrink-0 bg-border" aria-hidden="true"></span>
			<Button variant="ghost" size="icon-lg" class={tool} aria-label="Indent" onclick={() => pressKey(view, 'Tab')} data-testid="kb-indent"><ParasolIcon name="lucide:list-indent-increase" /></Button>
			<Button variant="ghost" size="icon-lg" class={tool} aria-label="Outdent" onclick={() => pressKey(view, 'Tab', true)} data-testid="kb-outdent"><ParasolIcon name="lucide:list-indent-decrease" /></Button>
			{#if hasCommand(pm, 'blocks.up')}
				<Button variant="ghost" size="icon-lg" class={tool} aria-label="Move up" onclick={() => runCommand(view, 'blocks.up')} data-testid="kb-up"><ParasolIcon name="lucide:arrow-up" /></Button>
				<Button variant="ghost" size="icon-lg" class={tool} aria-label="Move down" onclick={() => runCommand(view, 'blocks.down')} data-testid="kb-down"><ParasolIcon name="lucide:arrow-down" /></Button>
			{/if}
			{#if hasCommand(pm, 'blocks.menu')}
				<Button variant="ghost" size="icon-lg" class={tool} aria-label="Block options" aria-haspopup="menu" onclick={() => runCommand(view, 'blocks.menu')} data-testid="kb-block"><ParasolIcon name="lucide:ellipsis" /></Button>
			{/if}
			{#if extra.length}
				<span class="mx-0.5 h-6 w-px shrink-0 bg-border" aria-hidden="true"></span>
				{#each extra as item (item.id)}
					{@const pressed = !!item.isActive?.(pm)}
					<Button variant="ghost" size="icon-lg" class="{tool} {pressed ? pressedClass : ''}" aria-label={item.label} aria-pressed={item.isActive ? pressed : undefined} onclick={() => item.run(view.state, view.dispatch, view)} data-testid="kb-item-{item.id}"><ParasolIcon name={item.icon} /></Button>
				{/each}
			{/if}
			<span class="mx-0.5 h-6 w-px shrink-0 bg-border" aria-hidden="true"></span>
			<Button variant="ghost" size="icon-lg" class={tool} aria-label="Undo" disabled={!can('history.undo')} onclick={() => runCommand(view, 'history.undo')} data-testid="kb-undo"><ParasolIcon name="lucide:undo-2" /></Button>
			<Button variant="ghost" size="icon-lg" class={tool} aria-label="Redo" disabled={!can('history.redo')} onclick={() => runCommand(view, 'history.redo')} data-testid="kb-redo"><ParasolIcon name="lucide:redo-2" /></Button>
		{/if}
	</div>
	<Button variant="ghost" class="mx-1 h-11 shrink-0 px-3" onclick={done} data-testid="kb-done">Done</Button>
</div>

<style>
	.pm-keyboard-bar {
		z-index: 60;
	}
	/* The row scrolls sideways under a finger; its scrollbar would sit on the tools. */
	.pm-keyboard-row {
		scrollbar-width: none;
		overscroll-behavior-x: contain;
		touch-action: pan-x;
	}
	.pm-keyboard-row::-webkit-scrollbar {
		display: none;
	}
</style>
