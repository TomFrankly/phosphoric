<!--
  The kit's toast stack. Sits at the bottom (or top) of its positioned parent, e.g. the popup
  card, as a deck that fans out into a column on hover or focus.
  Timers pause while it's hovered, focused or the page is hidden. Announcements go through the
  shared live regions (announce.ts): polite, and assertive for errors.

  Keys: ⌥T (or F8, design rule 19) moves focus to the newest toast, and Esc there closes it
  and puts focus back where it was; with `undoKey`, ⌘Z (Ctrl+Z) runs the newest
  Undo action (`action.undo`) unless you're typing. The first Toaster with something to
  act on takes the key; `hotkeys={false}` leaves them to the page. `hotkeysWithin` limits them to
  an element (an app embedded in a larger page): they work while focus is inside it or in a toast.

  In an app with the undo router (`installUndoRouter`, undo-router.ts) a Toaster with `undoKey` is
  one of its surfaces instead: a new toast with Undo is the last thing used, so ⌘Z runs it, and
  after it the router goes on to whatever was used before (an editor, a view). Once a toast has
  closed with its Undo unused, ⌘Z doesn't go back past it (undo-router.ts).

  It shows above an open dialog, undimmed, and stays usable there: a press on it doesn't close the
  dialog, and ⌥T reaches it past the dialog's focus trap.
-->
<script lang="ts">
	import { cn } from '../../utils.js'
	import { isMacOs } from '../../shortcut-keys'
	import { announce } from '../../announce'
	import { registerUndo, undoRouterInstalled } from '../../undo-router'
	import Toast from './toast.svelte'
	import { stackHeight, stackLayout, STACK_DEFAULTS } from './toast-stack'
	import type { Toaster } from './toast-store.svelte'

	let {
		toaster,
		position = 'bottom',
		look = 'plain',
		visible = STACK_DEFAULTS.visible,
		reducedMotion = false,
		expand = false,
		label = 'Notifications',
		undoKey = false,
		hotkeys = true,
		hotkeysWithin,
		os,
		class: className,
	}: {
		/** The toasts to show (createToaster). */
		toaster: Toaster
		/** The edge of the positioned parent it sits on. Default: 'bottom'. */
		position?: 'top' | 'bottom'
		/** `plain`: a colored icon. `chip`: the icon on a soft tint of its color. Default: 'plain'. */
		look?: 'plain' | 'chip'
		/** How many toasts show at once. */
		visible?: number
		/** The app's Disable animations setting; the OS setting is read here too. */
		reducedMotion?: boolean
		/** Always a column (stories and screenshots). */
		expand?: boolean
		/** The stack's accessible name (⌥T is added when `hotkeys`). Default: 'Notifications'. */
		label?: string
		/** ⌘Z (Ctrl+Z) runs the newest Undo action and ⇧⌘Z (Ctrl+Shift+Z) the newest Redo, and their buttons show the keys. */
		undoKey?: boolean
		/** Listen for ⌥T and ⌘Z. Off for static copies (stories) so they don't take the keys. */
		hotkeys?: boolean
		/** Take the keys only while focus is inside this element (or a toast); unset, they work anywhere in the window. */
		hotkeysWithin?: HTMLElement | null
		/** The popup's OS (from the host), for ⌘ or Ctrl; else the browser's platform. */
		os?: string
		/** Classes added to the stack's element. */
		class?: string
	} = $props()

	let heights = $state<Record<string, number>>({})
	let hovered = $state(false)
	let focused = $state(false)
	let osReduced = $state(false)
	let section: HTMLElement | undefined = $state()

	$effect(() => {
		const mq = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')
		if (!mq) return
		osReduced = mq.matches
		const change = () => (osReduced = mq.matches)
		mq.addEventListener?.('change', change)
		return () => mq.removeEventListener?.('change', change)
	})

	$effect(() => {
		const visibility = () =>
			document.visibilityState === 'hidden' ? toaster.pause('hidden') : toaster.resume('hidden')
		document.addEventListener('visibilitychange', visibility)
		return () => document.removeEventListener('visibilitychange', visibility)
	})

	const reduced = $derived(reducedMotion || osReduced)
	const shown = $derived(toaster.toasts.filter((t) => !t.leaving))
	// Reduced motion: a plain column, no deck to fan out.
	const expanded = $derived(expand || reduced || hovered || focused)
	const options = $derived({ expanded, visible })
	const sizes = $derived(shown.map((t) => heights[t.id] ?? 56))
	const slots = $derived(stackLayout(sizes, options))
	const height = $derived(stackHeight(sizes, options))

	// A leaving toast keeps the slot it had, so it exits from where it was.
	let lastSlots = new Map<string, ReturnType<typeof stackLayout>[number]>()
	const slotOf = (id: string) => {
		const i = shown.findIndex((t) => t.id === id)
		if (i >= 0) {
			lastSlots.set(id, slots[i])
			return slots[i]
		}
		return lastSlots.get(id) ?? slots[0] ?? { offset: 0, scale: 1, opacity: 0, behind: false, height: null, z: 0, hidden: true }
	}

	// Nothing left under the pointer or focus: let the timers run again.
	$effect(() => {
		if (shown.length) return
		hovered = false
		focused = false
		toaster.resume('hover')
		toaster.resume('focus')
	})

	function enter() {
		hovered = true
		toaster.pause('hover')
	}
	function leave() {
		hovered = false
		toaster.resume('hover')
	}
	/** Where focus was before ⌥T or F8, for Esc to put it back (design rule 19). */
	let returnTo: HTMLElement | null = null
	function keydown(e: KeyboardEvent) {
		if (e.key !== 'Escape' || !returnTo) return
		const back = returnTo
		returnTo = null
		// The toast closes on Esc (toast.svelte); focus goes back once it has.
		queueMicrotask(() => back.isConnected && back.focus())
	}

	function focusin() {
		focused = true
		toaster.pause('focus')
	}
	// An open dialog's focus trap takes the focus back from anything outside it: a toast over the
	// dialog keeps what it's given, so the trap (it listens on the document) never hears of it.
	$effect(() => {
		const own = (e: FocusEvent) => {
			if (!(e.target instanceof Node) || !section?.contains(e.target) || !dialogOver(section)) return
			e.stopPropagation()
			focusin()
		}
		window.addEventListener('focusin', own, true)
		return () => window.removeEventListener('focusin', own, true)
	})
	const dialogOver = (el: HTMLElement) =>
		[...document.querySelectorAll('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')].some((d) => !d.contains(el))
	function focusout(e: FocusEvent) {
		if (section?.contains(e.relatedTarget as Node)) return
		if (e.relatedTarget) returnTo = null
		focused = false
		toaster.resume('focus')
	}

	const mac = $derived(isMacOs(os))
	/** The toast ⌘Z would undo: the newest one with an Undo action. */
	const undoable = $derived(undoKey ? shown.find((t) => t.action?.undo) : undefined)
	const undoKeys = $derived(mac ? ['⌘', 'Z'] : ['Ctrl', 'Z'])
	/** The toast ⇧⌘Z would redo: the newest one with a Redo action. */
	const redoable = $derived(undoKey ? shown.find((t) => t.action?.redo) : undefined)
	const redoKeys = $derived(mac ? ['⇧', '⌘', 'Z'] : ['Ctrl', 'Shift', 'Z'])

	// One of the undo router's surfaces: a new toast with Undo (or Redo) is the newest thing to undo.
	$effect(() => {
		if (!undoKey || !hotkeys) return
		const reg = registerUndo({
			label,
			root: () => section,
			canUndo: () => !!undoable,
			canRedo: () => !!redoable,
			undo: () => undoable && toaster.act(undoable.id),
			redo: () => redoable && toaster.act(redoable.id),
		})
		surface = reg
		return () => {
			reg.unregister()
			surface = null
		}
	})
	let surface: ReturnType<typeof registerUndo> | null = null
	const offered = $derived(undoable?.id ?? redoable?.id)
	/** Toasts that offered Undo, by id: what to call if one closes unused. What it said can't be undone then, unless a surface of its own can. */
	const unused = new Map<string, () => void>()
	$effect(() => {
		if (offered && surface) unused.set(offered, surface.used())
	})
	$effect(() => {
		for (const [id, lost] of unused) {
			const item = toaster.toasts.find((t) => t.id === id)
			if (item && !item.leaving) continue
			unused.delete(id)
			if (!item || (item.action?.undo && !item.acted)) lost()
		}
	})

	function typing(target: EventTarget | null) {
		const el = target as HTMLElement | null
		return !!el?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
	}

	$effect(() => {
		if (!hotkeys) return
		const within = hotkeysWithin
		const keydown = (e: KeyboardEvent) => {
			if (e.defaultPrevented || e.repeat) return
			const target = e.target instanceof Node ? e.target : null
			if (within && !within.contains(target) && !section?.contains(target)) return
			const mod = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey
			if (mod && !e.altKey && e.code === 'KeyZ') {
				const t = e.shiftKey ? redoable : undoable
				// The router has it (this Toaster is one of its surfaces).
				if (!t || typing(e.target) || undoRouterInstalled()) return
				e.preventDefault()
				toaster.act(t.id)
			} else if (
				(e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.code === 'KeyT') ||
				(e.key === 'F8' && !e.altKey && !e.metaKey && !e.ctrlKey)
			) {
				// e.code: ⌥T types † on a Mac.
				if (!shown.length) return
				e.preventDefault()
				const active = document.activeElement
				if (active instanceof HTMLElement && !section?.contains(active)) returnTo = active
				const front = section?.querySelector<HTMLElement>(`[data-parasol-toast-item="${CSS.escape(shown[0].id)}"]`)
				;(front?.querySelector<HTMLElement>('[data-toast-action], [data-toast-close]') ?? front)?.focus()
			}
		}
		window.addEventListener('keydown', keydown)
		return () => window.removeEventListener('keydown', keydown)
	})

	// Announcements: each toast once per change, errors assertively. They go through the app's
	// shared live regions (packages/ui/src/announce.ts), so a toast and any other status message use
	// one polite and one assertive region per document.
	const announced = new Set<string>()
	$effect(() => {
		// Oldest first, so the newest of a batch is what the region ends up saying.
		for (const t of [...shown].reverse()) {
			const key = `${t.id}:${t.version}`
			if (announced.has(key) || t.status === 'loading' && t.version > 0) continue
			announced.add(key)
			const keys = undoKey && t.action?.undo ? `, ${mac ? 'Command' : 'Control'} Z` : undoKey && t.action?.redo ? `, ${mac ? 'Shift Command' : 'Control Shift'} Z` : ''
			// Parts join with ". ", so one that ends its own sentence ("…in Effort.") doesn't say it twice.
			const parts = [t.title, t.description, t.action && `${[t.action, ...(t.actions ?? [])].map((a) => a.label).join(', ')} available${keys}`]
			const text = parts.filter(Boolean).reduce((said: string, p) => (said ? `${said}${/[.!?。]$/.test(said) ? ' ' : '. '}${p}` : String(p)), '')
			announce(text, { assertive: t.status === 'error' })
		}
	})
</script>

<!-- Always here, so a dialog that opens before the first toast knows to leave this place usable (modalRoom). -->
<div class="parasol-toaster-room" data-parasol-toast-room>
{#if toaster.toasts.length}
	<!-- data-parasol-toast: a click on a toast is not an outside click for a card dialog. -->
	<section
		bind:this={section}
		data-parasol-toast
		data-parasol-toaster={position}
		data-expanded={expanded || undefined}
		aria-label={hotkeys ? `${label} (${mac ? '⌥T' : 'Alt+T'})` : label}
		aria-keyshortcuts={hotkeys ? 'Alt+T F8' : undefined}
		class={cn('parasol-toaster', className)}
		style:height={`${height}px`}
		onpointerenter={enter}
		onpointerleave={leave}
		onfocusin={focusin}
		onkeydowncapture={keydown}
		onfocusout={focusout}>
		<ol>
			{#each toaster.toasts as item (item.id)}
				<Toast
					{item}
					{toaster}
					{look}
					{reduced}
					edge={position}
					slot={slotOf(item.id)}
					actionKeys={undoable?.id === item.id ? undoKeys : redoable?.id === item.id ? redoKeys : null}
					onheight={(h) => (heights[item.id] = h)} />
			{/each}
		</ol>
	</section>
{/if}
</div>

<style>
	.parasol-toaster-room {
		display: contents;
	}
	.parasol-toaster {
		position: absolute;
		/* Over a dialog and its scrim (60), under a menu (70). */
		z-index: var(--parasol-z-toast, 65);
		inset-inline: 8px;
		box-sizing: border-box;
		/* No height transition: the section is only the toasts' hit area, they sit on its edge (rules, motion). */
	}
	.parasol-toaster[data-parasol-toaster='bottom'] {
		bottom: 12px;
	}
	.parasol-toaster[data-parasol-toaster='top'] {
		top: 8px;
	}
	.parasol-toaster ol {
		position: relative;
		height: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
