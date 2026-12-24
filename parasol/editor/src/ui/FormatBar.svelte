<!--
  @component
  The format bar over a text selection: the marks and the host's buttons (every extension's
  `barItems`, then `setHostBarItems`'), a link button, and over a link the caret rests in, its
  address with open, change and remove. The link field is typed in here; `linkDraft` is the
  address being typed (null when the field is closed), shared with PageEditor, which keeps the bar
  up while the field has focus. The Colour button opens the colour panel (ColorPanel.svelte) under
  the bar when the page has the color extension. With `linkOptions`, a link's bar also says what its
  rel holds (Nofollow, Sponsored, New tab) and has a Link options button for the panel that sets
  them (LinkOptionsPanel.svelte). With `linkSearch`, the link field is also a search box for the app's
  own things (LinkField.svelte).

  When it shows (200ms after the selection settles, never while the mouse is down) is the menu
  plugin's (extensions/menus/bar-timing.ts). A press anywhere in the bar keeps the selection.
  It stays inside the part of the editor's scroll pane that shows (floating.ts `paneArea`), and
  hides while the selection is scrolled out of it.
-->
<script lang="ts">
	import type { EditorView } from 'prosemirror-view'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Badge } from '@parasolui/ui/badge'
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { clickAway } from '@parasolui/ui/pointer'
	import { barItemsOf } from '../core/runtime'
	import type { BarItem } from '../core/extension'
	import { colorsAt, setColor, textColorVar, type ColorMark, type ColorName } from '../extensions/color'
	import { holdSelection, keptHref, linkOptionsOf, setLink, setLinkOption } from '../extensions/link'
	import { toggle, type MarkName } from '../extensions/marks'
	import type { BarState } from '../extensions/menus'
	import ColorPanel from './ColorPanel.svelte'
	import LinkField from './LinkField.svelte'
	import LinkOptionsPanel from './LinkOptionsPanel.svelte'
	import type { LinkSearch } from '../extensions/link'
	import { fixedAt, floating, paneArea, placeBar } from './floating'
	import { keyLabel } from './keys'
	import { dockAboveKeyboard, touchScreen, visibleArea } from './touch-dock.svelte'

	let {
		view,
		bar = $bindable(),
		linkDraft = $bindable(),
		near,
		remeasure,
		linkOptions = false,
		linkSearch,
		keyboardBar = false,
	}: {
		view: EditorView | undefined
		bar: BarState | null
		/** The address being typed into the link field, or null when the field is closed. */
		linkDraft: string | null
		/** The editor's host: the menu is drawn at the shell around it. */
		near: HTMLElement
		/** Asks the menus to measure again. */
		remeasure: () => void
		/** A link's bar shows and sets Open in new tab, Mark as nofollow and Mark as sponsored. */
		linkOptions?: boolean
		/** The link field also searches the app's own things (LinkField.svelte). */
		linkSearch?: LinkSearch
		/**
		 * The keyboard toolbar has the marks (a touch screen): the bar shows only for its link
		 * field, so nothing sits over the selection or the system's Cut / Copy / Paste menu.
		 */
		keyboardBar?: boolean
	} = $props()

	const items = $derived(view ? barItemsOf(view.state) : [])
	let barWidth = $state(0)
	let barHeight = $state(0)
	// On a touch screen: above the on-screen keyboard, clear of the system's selection menu.
	// Only there: the visible area isn't needed (or read) with a mouse.
	const touch = touchScreen()
	const area = touch ? visibleArea() : null
	const barStyle = $derived.by(() => {
		if (!bar) return ''
		if (area) {
			const at = dockAboveKeyboard(area.current, barWidth, barHeight)
			return fixedAt(near, at.left, at.top)
		}
		// Inside the editor's pane, never over the app's header or toolbar; hidden (not closed) while
		// the selection is scrolled out of it, so it comes back with it.
		const at = placeBar(bar.box, paneArea(view?.dom ?? near), { width: barWidth, height: barHeight }, 40)
		return `${fixedAt(near, at.left, at.top)}${at.hidden && linkDraft === null ? ';visibility:hidden' : ''}`
	})

	// A press outside the link field while it's open only closes it (design rule 89).
	const drafting = $derived(linkDraft !== null)
	const dropLink = () => ((linkDraft = null), view?.focus())
	// The text the field will link stays marked in the page while the field has focus (link/hold.ts).
	$effect(() => {
		const v = view
		if (!v || !drafting) return
		holdSelection(v, true)
		return () => holdSelection(v, false)
	})
	function applyLink(href = linkDraft) {
		if (view && href !== null) setLink(view, href)
		linkDraft = null
	}
	const pressed = (item: BarItem) => (item.mark ? !!bar?.active[item.mark] : !!(view && item.isActive?.(view.state)))
	function run(item: BarItem) {
		if (!view) return
		if (item.mark) toggle(item.mark as MarkName)(view.state, view.dispatch)
		else item.run?.(view.state, view.dispatch, view)
	}
	// The colour panel: only where the schema has the colour marks.
	const hasColor = $derived(!!view?.state.schema.marks.textColor)
	let colorOpen = $state(false)
	const colors = $derived(bar && view && hasColor ? colorsAt(view.state) : { text: null, highlight: null })
	$effect(() => {
		if (!bar || linkDraft !== null) colorOpen = false
	})
	function pickColor(mark: ColorMark, color: ColorName | null) {
		if (view) setColor(mark, color)(view.state, view.dispatch)
		colorOpen = false
	}
	// A link's options (its rel and target), where the page asks for them and the caret rests in a link.
	const onLink = $derived(!!bar?.caretInLink && !!bar.href && linkDraft === null)
	const options = $derived(linkOptionsOf(bar?.attributes))
	const marks = $derived([options.nofollow && 'Nofollow', options.sponsored && 'Sponsored', options.newTab && 'New tab'].filter((m) => !!m) as string[])
	let optionsOpen = $state(false)
	$effect(() => {
		if (!onLink) optionsOpen = false
	})
	// Esc closes a panel first; the bar and the selection stay.
	const closeOnEscape = (e: KeyboardEvent) => {
		if ((colorOpen || optionsOpen) && e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), (colorOpen = false), (optionsOpen = false))
	}
	let root = $state<HTMLDivElement>()
	/**
	 * Alt+F10 from the page (PageEditor): focus goes to the bar's first control, as in Google Docs
	 * and Word; Esc in the bar goes back to the text.
	 */
	export function focusBar(): boolean {
		const first = root?.querySelector<HTMLElement>('button:not([disabled]), input, a[href]')
		first?.focus()
		return !!first
	}
	function backToText(e: KeyboardEvent) {
		if (e.key !== 'Escape' || colorOpen || optionsOpen || linkDraft !== null || !root?.contains(document.activeElement)) return
		e.preventDefault()
		view?.focus()
	}
	const tip = (item: BarItem) => (item.keys?.length ? `${item.label} (${keyLabel(item.keys[0])})` : item.label)
</script>

{#if bar && !(keyboardBar && linkDraft === null)}
<!-- Pressing a button must not take the selection away from the text. -->
<div
	use:floating={near}
	class="pm-float fixed flex items-center gap-0.5 rounded-md border border-parasol-menu-border bg-parasol-menu-bg p-0.5 text-foreground focus-within:border-ring"
	style={barStyle}
	data-format-bar
	bind:this={root}
	onkeydown={backToText}
	bind:offsetWidth={barWidth}
	bind:offsetHeight={barHeight}
	role="toolbar"
	aria-label="Format"
	tabindex="-1"
	onmousedown={(e) => (e.target as Element).tagName !== 'INPUT' && e.preventDefault()}
	{@attach clickAway(drafting && dropLink)}
	{@attach clickAway(colorOpen && (() => (colorOpen = false)))}
	{@attach clickAway(optionsOpen && (() => (optionsOpen = false)))}
	data-testid="format-bar"
>
	{#if linkDraft !== null}
		<LinkField
			bind:value={linkDraft}
			search={linkSearch}
			above={touch}
			onapply={(href) => applyLink(href)}
			oncancel={() => ((linkDraft = null), view?.focus())}
			onblur={() => {
				linkDraft = null
				remeasure()
				if (!view?.hasFocus()) bar = null
			}}
		/>
		<Button variant="ghost" size="icon-xs" aria-label="Set the link" onclick={() => applyLink()} {@attach shellTooltip({ text: 'Set the link (Enter)' })}><ParasolIcon name="lucide:check" /></Button>
	{:else if bar.caretInLink && bar.href}
		<!-- link-ok: keptHref is the link mark's guard: it drops unsafe schemes and keeps a relative address (cells.md) relative -->
		<a class="max-w-48 truncate px-1.5 text-label text-muted-foreground hover:text-foreground" href={keptHref(bar.href) ?? undefined} target="_blank" rel="noopener noreferrer">{bar.href.replace(/^https?:\/\/(www\.)?/, '')}</a>
		{#if linkOptions}
			{#each marks as mark (mark)}
				<Badge variant="secondary" data-testid="link-mark">{mark}</Badge>
			{/each}
		{/if}
		<Button variant="ghost" size="icon-xs" aria-label="Open the link" href={keptHref(bar.href) ?? undefined} target="_blank" rel="noopener noreferrer" {@attach shellTooltip({ text: 'Open the link in a new tab (⌘ click)' })}><ParasolIcon name="lucide:external-link" /></Button>
		<Button variant="ghost" size="icon-xs" aria-label="Change the link" onclick={() => (linkDraft = bar?.href ?? '')} {@attach shellTooltip({ text: `Change where it goes (${keyLabel('Mod-k')})` })}><ParasolIcon name="lucide:link" /></Button>
		<Button variant="ghost" size="icon-xs" aria-label="Remove the link" onclick={() => view && setLink(view, '')} {@attach shellTooltip({ text: 'Remove the link, keep the text' })}><ParasolIcon name="lucide:unlink" /></Button>
		{#if linkOptions}
			<Button
				variant="ghost"
				size="icon-xs"
				class={optionsOpen ? 'bg-muted text-foreground' : ''}
				aria-label="Link options"
				aria-haspopup="dialog"
				aria-expanded={optionsOpen}
				onclick={() => (optionsOpen = !optionsOpen)}
				data-testid="link-options-button"
				{@attach shellTooltip({ text: 'Link options' })}><ParasolIcon name="lucide:settings-2" /></Button
			>
		{/if}
	{:else}
		{#each items as item (item.id)}
			<Button
				variant="ghost"
				size="icon-xs"
				class={pressed(item) ? 'bg-muted text-foreground' : 'text-muted-foreground'}
				aria-label={item.label}
				aria-pressed={pressed(item)}
				onclick={() => run(item)}
				data-testid={item.id}
				{@attach shellTooltip({ text: tip(item) })}><ParasolIcon name={item.icon ?? 'lucide:square'} /></Button
			>
		{/each}
		{#if hasColor}
			<Button
				variant="ghost"
				size="icon-xs"
				class={colorOpen ? 'bg-muted text-foreground' : 'text-muted-foreground'}
				aria-label="Color"
				aria-haspopup="dialog"
				aria-expanded={colorOpen}
				onclick={() => (colorOpen = !colorOpen)}
				data-testid="format-color"
				{@attach shellTooltip({ text: `Text color and highlight (last one: ${keyLabel('Mod-Shift-h')})` })}
				><span class="contents" style:color={colors.text ? textColorVar(colors.text) : undefined}><ParasolIcon name="lucide:baseline" /></span></Button
			>
		{/if}
		<Button
			variant="ghost"
			size="icon-xs"
			class={bar.href ? 'bg-muted text-foreground' : 'text-muted-foreground'}
			aria-label="Link"
			aria-pressed={!!bar.href}
			onclick={() => (linkDraft = bar?.href ?? '')}
			{@attach shellTooltip({ text: `${bar.href ? 'Change or remove the link' : 'Make it a link (or paste an address over it)'} (${keyLabel('Mod-k')})` })}><ParasolIcon name="lucide:link" /></Button
		>
	{/if}
	{#if colorOpen}
		<ColorPanel text={colors.text} highlight={colors.highlight} onpick={pickColor} />
	{/if}
	{#if optionsOpen && onLink}
		<LinkOptionsPanel {options} onset={(option, on) => view && setLinkOption(view, option, on)} />
	{/if}
</div>
{/if}
<svelte:window onkeydowncapture={closeOnEscape} />

<style>
	/* The format bar wears the kit's menu surface: its bg and hairline edge (border-parasol-menu-border;
	   a bare `border` is drawn in the text colour) and the popover shadow. */
	.pm-float {
		z-index: 60;
		box-shadow: var(--parasol-elevation-popover);
	}
</style>
