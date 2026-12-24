<!--
  The Theme control: a button labelled "Theme" (never the current theme's name: it keeps changing
  and says nothing about what the button does, rule 84) that opens ThemePicker in a popover. Pass
  `trigger` to draw your own control (a SidebarItem) from the trigger's props, and the app's `look`
  for the picker's Customize look page. `page` is the page it opens on; it goes back to the themes
  each time the popover closes. A pick closes it, as a pick-one menu does on macOS and in Notion,
  and focus goes back to the trigger, so ⌘Z right after is the app's, not the search field's.
  On a phone it is a screen of its own (phone-sheet.ts): a pick stays, to try another, and Back leaves.

  The picker's code loads apart from the button (picker-code): once the app's first content has
  drawn and the browser is idle (whenFirstContent), or sooner as the pointer rests on the button,
  it's pressed or tabbed to, or it opens. An app's first load doesn't carry the picker, and it's in
  before anyone reaches for it. Opened before it's in, the popover waits for it up to the spinner
  delay (300ms) and then opens on the picker's search at its place (BrowserWait), whose typing
  carries over; if the code doesn't load, it says so with Try again, and opening it again retries.

    <ThemeMenu {theme} />
    <ThemeMenu {theme} {look} bind:open bind:page />    // open = true, page = 'look': straight to the look
    <ThemeMenu {theme} side="right">
      {#snippet trigger(props)}<SidebarItem {...props} icon="lucide:palette" label="Theme" />{/snippet}
    </ThemeMenu>
-->
<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte'
	import { createAttachmentKey } from 'svelte/attachments'
	import * as Popover from '../popover'
	import { Button } from '../button'
	import ParasolIcon from '../../icon.svelte'
	import type { ThemePickerPage } from './theme-picker.svelte'
	import { themePicker } from './picker-code.svelte'
	import BrowserWait from '../source-browser/browser-wait.svelte'
	import { handOver, type WaitCaret } from '../source-browser/hand-over'
	import { BUSY_DELAY_MS } from '../../delayed-busy.svelte'
	import { whenFirstContent } from '../../first-content'
	import { prefetchIntent } from '../../hover-intent'
	import { clickAway } from '../../click-away'
	import { stepFocus } from '../../restore-focus'
	import type { ThemeState } from '../../theme.svelte'
	import type { LookState } from '../../look.svelte'
	import { loadThemeSheet } from '../../theme-sheets'
	import { themeInfo, themes } from '@parasolui/tokens/themes'
	import { viewport } from '../../viewport.svelte'
	import { backLayer } from '../../back-layer.svelte'
	import { onPhoneSheet } from '../../phone-sheet'
	import { focusSettingRow, settingRowToFocus } from '../../desktop/setting-keys'

	let {
		theme,
		look,
		open = $bindable(false),
		page = $bindable('themes'),
		side = 'bottom',
		align = 'end',
		trigger,
	}: {
		/** The app's theme state (createTheme): what the picker shows and sets. */
		theme: ThemeState
		/** The app's look (createLook): adds the picker's Customize look page. */
		look?: LookState
		/** The popover is open. Bindable. */
		open?: boolean
		/** The picker's page: 'themes', or 'look' to open on the look. */
		page?: ThemePickerPage
		/** Which side of the button the popover opens on. Default: 'bottom'. */
		side?: 'top' | 'right' | 'bottom' | 'left'
		/** Which edge of the button the popover lines up with. Default: 'end'. */
		align?: 'start' | 'center' | 'end'
		/** Your own control, from the trigger's props. Without it, a ghost "Theme" button. */
		trigger?: Snippet<[Record<string, unknown>]>
	} = $props()

	// Each time it opens fresh on the themes, unless the app asked for the look as it opened it.
	$effect(() => {
		if (!open) page = 'themes'
	})
	// On a phone it's a screen of its own, and the look a screen over it: the browser's Back closes each.
	backLayer({ open: () => open, close: () => (open = false) })
	backLayer({ open: () => open && page === 'look', close: () => (page = 'themes') })
	const Picker = $derived(themePicker.current)
	let button = $state<HTMLElement | null>(null)
	/** On the trigger, whichever draws it: fetches the picker's code ahead of the click, and keeps the trigger for `pending`. */
	const intent = {
		[createAttachmentKey()]: prefetchIntent(themePicker.preload),
		[createAttachmentKey()]: (node: HTMLElement) => {
			button = node
			return (): void => void (button = null)
		},
	}
	// In before anyone can reach for it: once the app's first content has drawn.
	$effect(() => whenFirstContent(themePicker.preload))
	/**
	 * The themes whose cards are on a phone's screen as the picker opens: the first ones, group by group.
	 * From the tokens, not `themeGroups`, whose module brings the picker's swatches into the button's code.
	 */
	const firstThemes = () => {
		const groups = [...new Set(themes.map((t) => themeInfo[t].category))]
		return groups.flatMap((c) => themes.filter((t) => themeInfo[t].category === c)).slice(0, 14)
	}
	// On a phone the first cards' colors too: each theme's file that arrives styles the whole page again,
	// which would hold up the picker as it opens. One at a time, so none of it is felt.
	$effect(() => {
		if (!viewport.phone) return
		let gone = false
		const stop = whenFirstContent(async () => {
			for (const id of firstThemes()) {
				if (gone) return
				await loadThemeSheet(id)
				await new Promise((next) => setTimeout(next, 120))
			}
		})
		return () => ((gone = true), stop())
	})
	// Opened from code (an app's Customize…) before it was in: fetched now. Opened again after it
	// failed: fetched again (the wait then shows as a first open does, not the old failure).
	$effect(() => {
		if (open) untrack(() => (themePicker.error ? void themePicker.load() : themePicker.preload()))
	})
	/**
	 * Opened before the code is in, the menu is open (the trigger says so, as it would) but its
	 * popover waits for the code up to the spinner delay, so a quick arrival draws the whole picker,
	 * as if it had always been there (one focus move, no placeholder). Only a longer wait, or a
	 * failure, draws the wait.
	 */
	let waited = $state(false)
	$effect(() => {
		if (!open) return void (waited = false)
		if (Picker || waited) return
		if (themePicker.error) return void (waited = true)
		const timer = setTimeout(() => (waited = true), BUSY_DELAY_MS)
		return () => clearTimeout(timer)
	})
	const ready = $derived(!!Picker || waited)
	/** Open, its popover waiting for the code: drawn once `ready`. */
	const pending = $derived(open && !ready)
	/**
	 * The trigger while it waits: open, as it would be, and a second press or Enter closes it. (Space
	 * never reaches it: it's typed into the search, below, as it is with the popover there.)
	 */
	const waiting = {
		'aria-haspopup': 'dialog' as const,
		'aria-expanded': true,
		'data-state': 'open',
		onclick: (): void => void (open = false),
		onkeydown: (e: KeyboardEvent) => {
			if (e.key !== 'Enter') return
			e.preventDefault()
			open = false
		},
	}
	/** Tabs pressed while it waits: taken once the picker is there, as its focus trap would have. */
	let tabs = 0
	/**
	 * While it waits, the keyboard and pointer act as they would with the popover open, and go no
	 * further than they would (not to a dialog or menu it sits in). Esc clears what's been typed,
	 * then goes back from the look, then closes it, as the picker's search and Look page do; a press
	 * outside only closes it (clickAway, as the popover's own); a second press or Enter is the
	 * trigger's, above; what's typed goes to its search and Tab moves within it once it's drawn.
	 * Focus moved elsewhere comes back to it, as the popover's focus trap would bring it back.
	 */
	$effect(() => {
		if (!pending || !button) return
		const trigger = button
		const close = (): void => void (open = false)
		const take = (e: KeyboardEvent) => {
			e.preventDefault()
			e.stopImmediatePropagation()
		}
		const onkeydown = (e: KeyboardEvent): void => {
			if (e.key === 'Escape') {
				take(e)
				if (typed) typed = ''
				else if (page === 'look') page = 'themes'
				else close()
				return
			}
			if (e.key === 'Tab') return void (take(e), (tabs += e.shiftKey ? -1 : 1))
			if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return
			take(e)
			typed += e.key
		}
		const onfocusin = (e: FocusEvent) => {
			if (e.target instanceof Node && !trigger.contains(e.target)) trigger.focus({ preventScroll: true })
		}
		const away = clickAway(close)(trigger)
		window.addEventListener('keydown', onkeydown, true)
		document.addEventListener('focusin', onfocusin, true)
		return () => {
			if (typeof away === 'function') away()
			window.removeEventListener('keydown', onkeydown, true)
			document.removeEventListener('focusin', onfocusin, true)
		}
	})
	$effect(() => {
		if (!open) tabs = 0
	})
	// The wait drawn instead (a slow fetch, a failure): the Tabs held for the picker no longer apply.
	$effect(() => {
		if (waited && !Picker) tabs = 0
	})
	let content = $state<HTMLElement | null>(null)
	/** Typed in the wait's search before the picker arrived: handed to the picker's own search, caret and all. */
	let typed = $state('')
	let caret = $state<WaitCaret | null>(null)
	/** An input method composing in the wait's search: the picker takes over once the composition ends. */
	let composing = $state(false)
	const Drawn = $derived(composing ? undefined : Picker)
	const handedOver = () => {
		typed = ''
		caret = null
	}
	/** After the popover's own first focus (a frame on): the Tabs it missed. */
	const takeTabs = () =>
		requestAnimationFrame(() => {
			if (content && tabs) stepFocus(content, tabs)
			tabs = 0
		})
	$effect(() => {
		if (!open) typed = ''
		else if (Drawn && content) untrack((): void => void handOver(content, typed, caret).then(handedOver).then(takeTabs))
	})
	const focusLook = () => focusSettingRow(settingRowToFocus(content?.querySelector('.parasol-theme-look-body')))
	/** Opened on the look before its code was in: its first setting takes the keyboard once it arrives. */
	let lookOnArrival = false
	/** Opened on the look (the palette's Customize look): the keyboard starts on its first setting, not Back. */
	function onOpenAutoFocus(e: Event) {
		if (page !== 'look') return
		if (!Drawn) {
			lookOnArrival = true
			return
		}
		e.preventDefault()
		focusLook()
	}
	$effect(() => {
		if (!Drawn || !lookOnArrival) return
		lookOnArrival = false
		if (untrack(() => open && page === 'look')) void tick().then(focusLook)
	})
	/** Esc while the Look page waits goes back to the themes, as on the picker's own Look page. */
	function onEscapeKeydown(e: KeyboardEvent) {
		if (Drawn || page !== 'look') return
		e.preventDefault()
		page = 'themes'
	}
</script>

<Popover.Root bind:open={() => open && ready, (next) => (open = next)}>
	<Popover.Trigger>
		{#snippet child({ props })}
			{@const own = { ...props, ...intent, ...(pending ? waiting : {}) }}
			{#if trigger}{@render trigger(own)}{:else}
				<Button {...own} variant="ghost" size="sm" data-testid="theme-open"><ParasolIcon name="lucide:palette" class="size-4" />Theme</Button>
			{/if}
		{/snippet}
	</Popover.Trigger>
	<Popover.Content bind:ref={content} {onOpenAutoFocus} {onEscapeKeydown} {side} {align} sideOffset={6} collisionPadding={8} aria-label="Theme" data-phone-sheet-size="page" class="flex h-[min(34rem,var(--bits-popover-content-available-height))] w-auto flex-col p-0" data-testid="theme-menu">
		{#if Drawn}
			<Drawn {theme} {look} bind:page class="h-full" onpick={() => onPhoneSheet() || (open = false)} />
		{:else}
			<div class="parasol-theme-wait">
				<BrowserWait code={themePicker} bind:typed bind:caret bind:composing delay={0} label="Theme" search={page !== 'look'} data-testid="theme-picker-wait" />
			</div>
		{/if}
	</Popover.Content>
</Popover.Root>

<style>
	/* The picker's width (theme-picker.svelte's), so nothing moves when it arrives. */
	.parasol-theme-wait {
		width: 20rem;
		max-width: 100%;
		height: 100%;
	}
</style>
