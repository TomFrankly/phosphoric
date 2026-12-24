<!--
  An icon you click to change: a page's in its header, a row's before its title in a data view.
  Pressed, it opens the IconPicker beside it; a pick sets the icon and closes it (Colour recolours
  it and stays open), and Remove clears it. Without `onchange` it's the icon alone (a read-only
  source), drawn the same way (Icon).

    <EditableIcon value={page.icon} onchange={(i) => (page.icon = i)} size="1.25rem" label="Page icon" />

  With no icon it draws nothing (or `fallback`), but the picker still opens with `open`, beside
  `anchor` when given: that's how a page's "Add icon" opens it.

    <EditableIcon value={null} bind:open anchor={addIconButton} onchange={…} />

  The press stays its own: it doesn't also reach a row under it (selecting it, opening its page).
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import * as Popover from '../popover'
	import { untrack } from 'svelte'
	import { picker } from './picker-code.svelte'
	import BrowserWait from '../source-browser/browser-wait.svelte'
	import { handOver, type WaitCaret } from '../source-browser/hand-over'
	import Icon from './icon.svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { focusableAround } from '../../restore-focus'
	import { iconOf, sameIcon, type IconLike, type IconValue } from '../../icon-value/value'
	import type { IconSource } from '../../icon-value/sources'

	let {
		value,
		onchange,
		sources,
		onupload,
		upload = true,
		colors = true,
		backgrounds = false,
		size = '1em',
		label = 'Icon',
		tip = 'Change icon',
		open = $bindable(false),
		anchor = null,
		fallback,
		class: className = '',
		'data-testid': testid = 'editable-icon',
	}: {
		/** The icon: a value, or a string ("lucide:house", "🚀", an address). */
		value: IconLike
		/** A pick (or null for Remove). Without it the icon can't be changed here. */
		onchange?: (icon: IconValue | null) => void
		/** The picker's sources; the app's (`setIconSources`) when left out. */
		sources?: IconSource[]
		/** A file from Upload: the app stores it and calls `onchange`. */
		onupload?: (file: File) => void
		/** Offer Upload in the picker, with a pasted address (off for an icon kept as a name, a view's). Default: true. */
		upload?: boolean
		/** Offer Colour in the picker (off where the icon's colour isn't kept). Default: true. */
		colors?: boolean
		/** Offer Background for an emoji, where the app draws a tile behind it (IconPicker's). Default: false. */
		backgrounds?: boolean
		/** The icon's width and height, any CSS length. */
		size?: string
		/** What the icon is ("Page icon"): the picker's name. */
		label?: string
		/** The button's tooltip. */
		tip?: string
		/** Whether the picker shows. */
		open?: boolean
		/** What the picker opens beside, in place of the icon (Add icon). */
		anchor?: HTMLElement | null
		/** Drawn when there's no icon. */
		fallback?: Snippet
		/** Classes added to the icon's button (or the icon, when it can't be changed). */
		class?: string
		/** A test ID on the icon's button; the picker gets it with `-picker` added. Default: 'editable-icon'. */
		'data-testid'?: string
	} = $props()

	const icon = $derived(iconOf(value))
	const Picker = $derived(picker.current)
	// Opened from code (Add icon) before it was pointed at: fetched now; the popover has its size already.
	$effect(() => {
		if (open) picker.preload()
	})
	let button = $state<HTMLElement | null>(null)
	let content = $state<HTMLElement | null>(null)
	/** Where focus goes when the picker shuts and neither the icon nor its opener is left (Add icon gave way to it, then Remove): the page around it. */
	let home: HTMLElement | null = null
	$effect(() => {
		if (open) home = untrack(() => focusableAround(anchor ?? button))
	})
	/** Typed in the placeholder before the picker arrived: handed to the picker's own search. */
	let typed = $state('')
	let caret = $state<WaitCaret | null>(null)
	/** An input method composing in the wait's search: the picker takes over once the composition ends. */
	let composing = $state(false)
	const Drawn = $derived(composing ? undefined : Picker)
	$effect(() => {
		if (!open) typed = ''
		else if (Drawn) untrack((): void => void handOver(content, typed, caret).then(() => (typed = '')))
	})
	function pick(next: IconValue) {
		// The same icon again is Colour recolouring it: the picker stays open for another try.
		const recolour = sameIcon(next, icon)
		onchange?.(next)
		if (!recolour) open = false
	}
	function remove() {
		onchange?.(null)
		open = false
	}
	// The press stays the icon's: native listeners that stop it here, so a row's own (delegated or
	// not) never hears it. Svelte's onclick is delegated (it would run after it's stopped), so the
	// click is handled here too.
	function own(node: HTMLElement) {
		const stop = (e: Event) => {
			if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return
			e.stopPropagation()
			if (e.type === 'click') open = !open
		}
		const kinds = ['click', 'pointerdown', 'mousedown', 'dblclick', 'keydown'] as const
		for (const k of kinds) node.addEventListener(k, stop)
		// The picker's code is fetched as the pointer or focus comes to the icon, so it opens at once.
		node.addEventListener('pointerenter', picker.preload, { once: true })
		node.addEventListener('focus', picker.preload, { once: true })
		return () => {
			kinds.forEach((k) => node.removeEventListener(k, stop))
			node.removeEventListener('pointerenter', picker.preload)
			node.removeEventListener('focus', picker.preload)
		}
	}
</script>

{#if onchange}
	{#if icon || fallback}
		<button
			bind:this={button}
			type="button"
			class="parasol-editable-icon parasol-focus {className}"
			aria-label={tip}
			aria-haspopup="dialog"
			aria-expanded={open}
			data-testid={testid}
			{@attach own}
			{@attach shellTooltip(open ? undefined : tip)}>
			<Icon {value} {size} {fallback} />
		</button>
	{/if}
	<Popover.Root bind:open>
		<Popover.Content
			customAnchor={anchor ?? button}
			align="start"
			class="h-[min(26rem,70vh)] w-[min(24rem,calc(100vw-1rem))] p-0"
			trapFocus={false}
			sheet
			data-phone-sheet-size="full"
			aria-label="Change the {label.toLowerCase()}"
			bind:ref={content}
			focusFallback={() => button ?? home}
			data-testid="{testid}-picker">
			{#if Drawn}<Drawn {sources} value={icon} {label} onpick={pick} onremove={remove} {onupload} {upload} link={upload} {colors} {backgrounds} />{:else}<BrowserWait code={picker} bind:typed bind:caret bind:composing {label} data-testid="{testid}-picker-wait" />{/if}
		</Popover.Content>
	</Popover.Root>
{:else}
	<Icon {value} {size} {fallback} class={className} data-testid={testid} />
{/if}

<style>
	.parasol-editable-icon {
		display: inline-grid;
		flex: none;
		place-items: center;
		padding: 0;
		border: 0;
		border-radius: var(--parasol-radius-6);
		background: transparent;
		color: inherit;
		line-height: 1;
		cursor: pointer;
		transition: background-color var(--parasol-duration-fast, 0.12s) ease-out;
	}
	.parasol-editable-icon[aria-expanded='true'] {
		background: var(--parasol-tint-hover);
	}
	@media (hover: hover) {
		.parasol-editable-icon:hover {
			background: var(--parasol-tint-hover);
		}
	}
</style>
