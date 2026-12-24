<!--
  One toast in a <Toaster> stack: a neutral card on the theme's popover surface and elevation,
  with the status carried by a coloured icon (never a coloured card). The stack places it with a
  StackSlot (toast-stack.ts); every length here is a layout px, so it holds at any popup scale.
-->
<script lang="ts">
	import { Button } from '../button'
	import { appHref } from '../value/fit'
	import ShortcutKeys from '../../ShortcutKeys.svelte'
	import ParasolIcon from '../../icon.svelte'
	import type { IconName } from '../../icons'
	import { swipeDismisses, type StackSlot } from './toast-stack'
	import type { Toaster, ToastItem, ToastStatus } from './toast-store.svelte'

	let {
		item,
		toaster,
		slot,
		edge = 'bottom',
		look = 'plain',
		reduced = false,
		onheight,
		actionKeys,
	}: {
		/** The toast to show: its status, text and action. */
		item: ToastItem
		/** The toaster it belongs to, which dismisses it. */
		toaster: Toaster
		/** Where the stack places it: offset, scale, opacity and whether it's behind. */
		slot: StackSlot
		/** The stack's edge: a new toast comes in from it and stacks toward the middle. Default: 'bottom'. */
		edge?: 'top' | 'bottom'
		/** `plain`: a colored icon. `chip`: the icon on a soft tint of its color. */
		look?: 'plain' | 'chip'
		/** Reduced motion: no enter, exit or swipe movement. */
		reduced?: boolean
		/** The toast's own height (layout px), for the stack. */
		onheight?: (height: number) => void
		/** The action's shortcut, shown in its button (⌘Z on the newest Undo toast, ⇧⌘Z on the newest Redo). */
		actionKeys?: string[] | null
	} = $props()

	/** The keys as aria-keyshortcuts names them: ⇧⌘Z is Shift+Meta+Z. */
	const ARIA: Record<string, string> = { '⌘': 'Meta', '⇧': 'Shift', '⌥': 'Alt', '⌃': 'Control', Ctrl: 'Control' }
	const ariaKeys = (keys: string[]) => keys.map((k) => ARIA[k] ?? k).join('+')

	const ICONS: Record<ToastStatus, IconName> = {
		success: 'lucide:circle-check',
		error: 'lucide:circle-x',
		warning: 'lucide:triangle-alert',
		info: 'lucide:info',
		loading: 'lucide:loader-circle',
	}

	let height = $state(0)
	let mounted = $state(false)
	let dx = $state(0)
	let swiping = $state(false)
	let swipedOut = $state(0)
	let el: HTMLLIElement | undefined = $state()

	$effect(() => {
		if (height) onheight?.(height)
	})

	// Enter: laid out once off the edge (the forced reflow commits that style), then moved into
	// its slot so the transition runs. No requestAnimationFrame: it never fires in a page that
	// isn't painting (a background tab or Canvas tile), which left toasts invisible.
	$effect(() => {
		void el?.offsetHeight
		mounted = true
	})

	/** Towards the middle of the card: up from the bottom edge, down from the top. */
	const toward = $derived(edge === 'bottom' ? -1 : 1)
	const out = $derived(!mounted || item.leaving)

	const transform = $derived.by(() => {
		if (reduced) return 'none'
		if (swipedOut) return `translate(${swipedOut * 110}%, ${toward * slot.offset}px) scale(${slot.scale})`
		if (out) return `translateY(${-toward * 100}%) scale(${slot.scale})`
		return `translate(${dx}px, ${toward * slot.offset}px) scale(${slot.scale})`
	})
	const opacity = $derived(out || slot.hidden ? 0 : swiping ? Math.max(0.2, 1 - Math.abs(dx) / 180) : slot.opacity)

	// The description around its link: before, the linked words, after.
	const parts = $derived.by(() => {
		const text = item.description ?? ''
		const link = item.link
		if (!link?.text) return null
		const at = text.indexOf(link.text)
		if (at < 0) return { before: text ? `${text} ` : '', after: '' }
		return { before: text.slice(0, at), after: text.slice(at + link.text.length) }
	})
	function follow(e: MouseEvent) {
		if (!item.link?.href) e.preventDefault()
		item.link?.onClick?.()
		toaster.dismiss(item.id)
	}

	/** Several buttons, or one under a long description: the buttons take their own row under the text,
	 *  so the text keeps the toast's width instead of being squeezed beside them. */
	const stacked = $derived((item.actions?.length ?? 0) > 0 || (!!item.action && (item.description?.length ?? 0) > 70))

	const countdown = $derived((item.countdown ?? !!item.action) && Number.isFinite(item.duration) && item.status !== 'loading')

	/**
	 * What the toast says. Its text fades in again only when this changes ("Saving…" → "Saved"), not
	 * on every `update` (a new duration, an action added, the same words again).
	 */
	const said = $derived([item.title, item.description ?? '', item.link?.text ?? ''].join('\u0000'))
	// svelte-ignore state_referenced_locally
	const firstSaid = said


	// Swipe to dismiss, sideways. Pointer deltas are screen px; divide by the element's painted
	// scale (popup scale times the stack's) to get layout px.
	let startX = 0
	let startT = 0
	let paint = 1
	function down(e: PointerEvent) {
		if (e.button !== 0 || (e.target as HTMLElement).closest('button, a') || slot.behind) return
		startX = e.clientX
		startT = e.timeStamp
		paint = el && el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1
		swiping = true
		try {
			el?.setPointerCapture(e.pointerId)
		} catch {
			// Not an active pointer (synthetic events): the swipe still tracks over the toast.
		}
	}
	function move(e: PointerEvent) {
		if (!swiping) return
		dx = (e.clientX - startX) / (paint || 1)
	}
	function up(e: PointerEvent) {
		if (!swiping) return
		swiping = false
		if (swipeDismisses(dx, e.timeStamp - startT)) {
			swipedOut = Math.sign(dx) || 1
			toaster.dismiss(item.id)
		}
		dx = 0
	}

	function keydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && item.dismissible !== false) {
			e.stopPropagation()
			toaster.dismiss(item.id)
		}
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<li
	bind:this={el}
	class="parasol-toast"
	data-parasol-toast-item={item.id}
	data-status={item.status}
	data-edge={edge}
	data-look={look}
	data-stacked={stacked || undefined}
	data-behind={slot.behind || undefined}
	data-leaving={item.leaving || undefined}
	data-swiping={swiping || undefined}
	data-reduced={reduced || undefined}
	aria-hidden={slot.hidden || slot.behind || undefined}
	inert={slot.hidden || item.leaving || undefined}
	style:transform
	style:opacity
	style:z-index={slot.z}
	style:height={slot.height != null ? `${slot.height}px` : height ? `${height}px` : undefined}
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
	onkeydown={keydown}>
	<div class="parasol-toast-body" bind:offsetHeight={height}>
		{#key `${item.status}`}
			<!-- The spinner keeps turning under reduced motion: it is the status, not decoration. -->
			<span class="parasol-toast-icon" data-toast-icon={item.status}>
				<ParasolIcon name={ICONS[item.status]} class={item.status === 'loading' ? 'animate-spin' : ''} />
			</span>
		{/key}
		{#key said}
			<div class="parasol-toast-text" data-changed={said !== firstSaid || undefined}>
				<div class="parasol-toast-title" data-toast-title>{item.title}{#if item.keys?.length}<ShortcutKeys keys={item.keys} class="parasol-toast-title-keys" data-toast-title-keys="" />{/if}</div>
				{#if parts && item.link}
					<div class="parasol-toast-description">
						{parts.before}<a
							class="parasol-toast-link"
							data-toast-link=""
							href={appHref(item.link.href) ?? '#'}
							target={item.link.href ? '_blank' : undefined}
							rel={item.link.href ? 'noreferrer' : undefined}
							onclick={follow}>{item.link.text}</a
						>{parts.after}
					</div>
				{:else if item.description}
					<div class="parasol-toast-description">{item.description}</div>
				{/if}
			</div>
		{/key}
		<div class="parasol-toast-actions">
			{#if item.action}
				<Button
					size="xs"
					variant="secondary"
					class="parasol-toast-action"
					data-toast-action=""
					aria-label={actionKeys ? item.action.label : undefined}
					aria-keyshortcuts={actionKeys ? ariaKeys(actionKeys) : undefined}
					onclick={() => toaster.act(item.id)}>
					{item.action.label}
					{#if actionKeys}<ShortcutKeys keys={actionKeys} class="parasol-toast-keys" data-toast-keys="" />{/if}
				</Button>
			{/if}
			{#each item.actions ?? [] as extra, i (i)}
				<Button
					size="xs"
					variant="secondary"
					class="parasol-toast-action"
					data-toast-action=""
					onclick={() => toaster.act(item.id, i + 1)}>
					{extra.label}
				</Button>
			{/each}
		</div>
		{#if item.dismissible !== false}
			<Button
				size="icon-xs"
				variant="ghost"
				class="parasol-toast-close text-muted-foreground"
				aria-label="Close"
				data-toast-close=""
				onclick={() => toaster.dismiss(item.id)}>
				<ParasolIcon name="lucide:x" />
			</Button>
		{/if}
		{#if countdown}
			{#key item.version}
				<span class="parasol-toast-bar" aria-hidden="true">
					<i
						style:animation-duration={`${item.duration}ms`}
						style:animation-delay={`-${toaster.elapsed(item.id)}ms`}
						style:animation-play-state={toaster.paused ? 'paused' : 'running'}></i>
				</span>
			{/key}
		{/if}
	</div>
</li>

<style>
	.parasol-toast {
		--parasol-toast-tone: var(--muted-foreground);
		position: absolute;
		inset-inline: 0;
		margin-inline: auto;
		box-sizing: border-box;
		/* Sonner's 356px card, capped to the stack (layout px). */
		width: min(356px, 100%);
		overflow: hidden;
		border-radius: calc(var(--radius) + 2px);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--parasol-elevation-popover-ring);
		touch-action: pan-y;
		user-select: none;
		/* layout-ok: the toast is positioned out of the page's flow, so its height lays out only
		   itself; its text keeps its width. */
		transition:
			transform var(--parasol-duration-page) var(--parasol-ease-enter),
			opacity var(--parasol-duration-slow) var(--parasol-ease-standard),
			height var(--parasol-duration-page) var(--parasol-ease-enter);
	}
	.parasol-toast[data-edge='bottom'] {
		bottom: 0;
		transform-origin: 50% 100%;
	}
	.parasol-toast[data-edge='top'] {
		top: 0;
		transform-origin: 50% 0;
	}
	.parasol-toast[data-leaving] {
		transition-duration: var(--parasol-duration-slow);
		transition-timing-function: var(--parasol-ease-exit);
	}
	.parasol-toast[data-swiping] {
		transition: none;
	}
	/* Reduced motion (the OS or the app's Disable animations): fades only, no slide or scale. */
	.parasol-toast[data-reduced] {
		transition: opacity var(--parasol-duration-fade) linear;
	}

	.parasol-toast[data-status='success'] {
		--parasol-toast-tone: var(--success-text);
	}
	.parasol-toast[data-status='error'] {
		--parasol-toast-tone: var(--destructive-text);
	}
	.parasol-toast[data-status='warning'] {
		--parasol-toast-tone: var(--warning-text);
	}
	.parasol-toast[data-status='info'] {
		--parasol-toast-tone: var(--info-text);
	}

	.parasol-toast-body {
		position: relative;
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 11px 10px 11px 12px;
		transition: opacity var(--parasol-duration-base) var(--parasol-ease-standard);
	}
	/* Behind in the deck: drawn at the front toast's height, content hidden. */
	.parasol-toast[data-behind] .parasol-toast-body {
		opacity: 0;
	}

	.parasol-toast-icon {
		display: grid;
		place-items: center;
		flex: none;
		width: 16px;
		height: 16px;
		margin-top: 2px;
		color: var(--parasol-toast-tone);
		animation: parasol-toast-icon-in var(--parasol-duration-page) var(--parasol-ease-enter);
	}
	.parasol-toast-icon :global(svg) {
		width: 16px;
		height: 16px;
	}
	.parasol-toast[data-look='chip'] .parasol-toast-icon {
		width: 24px;
		height: 24px;
		margin: -2px 0 -2px -2px;
		border-radius: var(--parasol-radius-full);
		background: color-mix(in oklch, var(--parasol-toast-tone) 14%, transparent);
	}
	.parasol-toast[data-look='chip'] .parasol-toast-icon :global(svg) {
		width: 14px;
		height: 14px;
	}

	.parasol-toast-text {
		flex: 1 1 auto;
		min-width: 0;
		padding-top: 1px;
	}
	.parasol-toast-text[data-changed] {
		animation: parasol-toast-text-in var(--parasol-duration-slow) var(--parasol-ease-enter);
	}
	.parasol-toast-title {
		font-size: var(--parasol-type-body);
		font-weight: 500;
		/* rem, so a line grows with the text (flourish 45): 18px at the 16px root. */
		line-height: 1.125rem;
		color: var(--foreground);
		overflow-wrap: anywhere;
		text-wrap: pretty;
	}
	.parasol-toast-description {
		margin-top: 1px;
		font-size: var(--parasol-type-label);
		line-height: 1rem;
		color: var(--muted-foreground);
		overflow-wrap: anywhere;
		/* No lone last word on a two-line message. */
		text-wrap: pretty;
	}

	.parasol-toast-actions {
		display: flex;
		flex: none;
		gap: 6px;
	}
	.parasol-toast-actions:empty {
		display: none;
	}
	.parasol-toast :global(.parasol-toast-action) {
		flex: none;
		margin-block: -1px;
	}
	/* A link in the description: the title's colour with a quiet underline that firms up on hover. */
	.parasol-toast-link {
		color: var(--foreground);
		text-decoration: underline;
		text-decoration-color: color-mix(in oklch, currentColor 35%, transparent);
		text-underline-offset: 2px;
		border-radius: var(--parasol-radius-2);
		transition: text-decoration-color var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	.parasol-toast-link:focus-visible {
		text-decoration-color: currentColor;
	}
	@media (hover: hover) {
		.parasol-toast-link:hover {
			text-decoration-color: currentColor;
		}
	}
	.parasol-toast-link:focus-visible {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset);
	}
	/* ⌘Z in the Undo button: key caps on the button's own fill, a step stronger than it. */
	.parasol-toast :global(.parasol-toast-keys) {
		--parasol-kbd-bg: var(--parasol-tint-active, var(--parasol-tint-hover));
		/* The button's own label colour, solved on this chip (design rule 72). */
		--parasol-kbd-fg: var(--color-parasol-btn-secondary-foreground, var(--secondary-foreground));
		margin-inline: 2px -3px;
	}
	.parasol-toast :global(.parasol-toast-title-keys) {
		margin-left: var(--parasol-space-2);
		vertical-align: 1px;
	}
	.parasol-toast :global(.parasol-toast-keys kbd) {
		min-width: 16px;
		height: 16px;
		border-radius: var(--parasol-radius-4);
	}
	.parasol-toast :global(.parasol-toast-close) {
		flex: none;
		margin: -2px -2px -2px -4px;
	}

	/* A narrow toast (side panel, small columns), or a stacked one (several buttons, a long
	   description): the buttons drop under the text instead of squeezing it. The ::after is a
	   full-width flex item that forces the line break. */
	.parasol-toast {
		container-type: inline-size;
	}
	@container (max-width: 300px) {
		.parasol-toast-body {
			flex-wrap: wrap;
			row-gap: 0;
		}
		.parasol-toast-text {
			flex: 1 1 0;
		}
		.parasol-toast :global(.parasol-toast-close) {
			order: 2;
		}
		.parasol-toast-body::after {
			content: '';
			order: 3;
			flex-basis: 100%;
			height: 0;
		}
		.parasol-toast-actions {
			order: 4;
			margin: 6px 0 0 26px;
		}
		.parasol-toast[data-look='chip'] .parasol-toast-actions {
			margin-left: 32px;
		}
	}
	.parasol-toast[data-stacked] .parasol-toast-body {
		flex-wrap: wrap;
		row-gap: 0;
	}
	.parasol-toast[data-stacked] .parasol-toast-text {
		flex: 1 1 0;
	}
	.parasol-toast[data-stacked] :global(.parasol-toast-close) {
		order: 2;
	}
	.parasol-toast[data-stacked] .parasol-toast-body::after {
		content: '';
		order: 3;
		flex-basis: 100%;
		height: 0;
	}
	.parasol-toast[data-stacked] .parasol-toast-actions {
		order: 4;
		margin: 8px 0 1px 26px;
	}
	.parasol-toast[data-stacked][data-look='chip'] .parasol-toast-actions {
		margin-left: 32px;
	}

	/* Drains with the timer and stops while the stack is hovered or focused. */
	.parasol-toast-bar {
		position: absolute;
		inset-inline: 12px;
		bottom: 0;
		height: 2px;
		border-radius: var(--parasol-radius-full);
		overflow: hidden;
		background: var(--parasol-tint-hover);
	}
	.parasol-toast-bar i {
		display: block;
		height: 100%;
		background: color-mix(in oklch, var(--muted-foreground) 45%, transparent);
		transform-origin: left;
		animation-name: parasol-toast-drain;
		animation-timing-function: linear;
		animation-fill-mode: both;
	}

	@keyframes parasol-toast-drain {
		from {
			transform: scaleX(1);
		}
		to {
			transform: scaleX(0);
		}
	}
	@keyframes parasol-toast-icon-in {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
	}
	@keyframes parasol-toast-text-in {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
	}
	.parasol-toast[data-reduced] .parasol-toast-icon,
	.parasol-toast[data-reduced] .parasol-toast-text {
		animation: none;
	}
</style>
