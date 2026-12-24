<!--
  Parasol UI: Dialog.Danger, the confirm for a destructive action that can't be undone.
  Friction matches the damage (dialog-rules.ts
  DangerLevel); an action that can be undone skips this and uses undoToast() instead.

  - level="confirm": a small surface Dialog that says what goes. It opens on Cancel and confirms
    on ⌘↵ only (design rule 18: destructive, can't be undone).
  - level="type": also lists what goes with real counts (`consequences`, from the caller's data,
    never guessed) and what stays (`keeps`), and arms only once `name` is typed. Case, curly
    quotes and spacing don't count (confirmTextMatches); paste works. Until it matches, the
    action is aria-disabled and says why (aria-describedby). It opens in the field.
-->
<script lang="ts">
	import type { Snippet } from 'svelte'
	import ParasolIcon from '../../icon.svelte'
	import { Input } from '../input/index.js'
	import type { IconName } from '../../icons'
	import * as Dialog from './index.js'
	import { confirmTextMatches, dangerBlockedReason } from './dialog-rules'
	import DangerHeader from './dialog-danger-header.svelte'

	type Consequence = {
		icon?: IconName
		count?: number | string
		label: string
	}

	let {
		open = $bindable(false),
		level = 'confirm',
		title,
		description,
		consequences = [],
		keeps,
		name = '',
		actionLabel = 'Delete',
		cancelLabel = 'Cancel',
		onconfirm,
		onOpenChange,
		returnFocus,
		motionMs,
		placement = 'center',
		footerStart,
		container = null,
		...restProps
	}: {
		/** The dialog is open. Bindable. */
		open?: boolean
		/** `confirm`: says what goes and confirms on ⌘↵. `type`: also lists `consequences` and `keeps`, and arms only once `name` is typed. Default: 'confirm'. */
		level?: 'confirm' | 'type'
		/** The dialog's title: what the action does ("Delete 38 flows?"). */
		title: string
		/** A line under the title. */
		description?: string
		/** What goes, with real counts: "38 flows", "12,480 captures". */
		consequences?: Consequence[]
		/** What stays: "Your Notion pages stay in Notion." */
		keeps?: string
		/** level="type": the name to type. */
		name?: string
		/** The destructive button's text. Default: 'Delete'. */
		actionLabel?: string
		/** The cancel button's text. Default: 'Cancel'. */
		cancelLabel?: string
		/** Called when the action is confirmed, before the dialog closes (and before `onOpenChange(false)`). */
		onconfirm?: () => void
		/** Called with the new state when the dialog opens or closes. */
		onOpenChange?: (open: boolean) => void
		/** Where focus goes when the dialog closes (default: its trigger). */
		returnFocus?: () => Element | null | undefined
		/** Open/close animation length (ms); 0 turns it off. */
		motionMs?: number
		/** "card" on the popup card, like a host's overlay dialogs (Content's placement). */
		placement?: 'center' | 'card'
		/** A way out before acting, at the footer's start (Reset Extension's Download User Data). */
		footerStart?: Snippet
		/** Draws it inside this element (positioned), its scrim covering only it, instead of over the window (Content's `container`). */
		container?: HTMLElement | null
		[key: `data-${string}`]: unknown
	} = $props()

	let typed = $state('')
	const uid = $props.id()
	const reason = $derived(dangerBlockedReason(level, typed, name))
	const armed = $derived(reason === null)

	// A fresh field each time it opens.
	$effect(() => {
		if (open) typed = ''
	})

	// Confirm runs before the dialog closes, so a page that clears its target on close still has
	// it when onconfirm reads it.
	function confirm() {
		if (!armed) return
		onconfirm?.()
		open = false
		onOpenChange?.(false)
	}
</script>

<Dialog.Root
	bind:open
	{onOpenChange}>
	<Dialog.Content
		{placement}
		look="surface"
		size="sm"
		showCloseButton={false}
		{returnFocus}
		{motionMs}
		{container}
		data-danger-level={level}
		{...restProps}>
		<DangerHeader
			{title}
			{description} />
		{#if consequences.length || keeps || level === 'type'}
			<Dialog.Body>
				{#if consequences.length || keeps}
					<ul
						class="parasol-danger-list"
						aria-label="What this deletes">
						{#each consequences as item (item.label)}
							<li>
								{#if item.icon}<ParasolIcon
										name={item.icon}
										class="parasol-danger-li-icon" />{/if}
								<span
									>{#if item.count !== undefined}<b>{item.count}</b>{' '}{/if}{item.label}</span>
							</li>
						{/each}
						{#if keeps}
							<li class="parasol-danger-keep">
								<ParasolIcon
									name="lucide:circle-check"
									class="parasol-danger-li-icon" />
								<span>{keeps}</span>
							</li>
						{/if}
					</ul>
				{/if}
				{#if level === 'type'}
					<label
						class="parasol-danger-label"
						for="{uid}-name">
						<span>Type <b>{name}</b> to confirm</span>
						{#if armed}<ParasolIcon
								name="lucide:check"
								class="parasol-danger-ok" />{/if}
					</label>
					<Input
						id="{uid}-name"
						bind:value={typed}
						autocomplete="off"
						spellcheck={false}
						aria-describedby={reason ? `${uid}-reason` : undefined}
						data-danger-name />
					<span
						id="{uid}-reason"
						class="sr-only">{reason ?? ''}</span>
				{/if}
			</Dialog.Body>
		{/if}
		<Dialog.Footer>
			{#if footerStart}<div class="mr-auto flex">{@render footerStart()}</div>{/if}
			<Dialog.Cancel>{cancelLabel}</Dialog.Cancel>
			<Dialog.Action
				destructive
				aria-disabled={armed ? undefined : 'true'}
				aria-describedby={reason ? `${uid}-reason` : undefined}
				data-danger-action
				onclick={confirm}>{actionLabel}</Dialog.Action>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>

<style>
	/* Two columns shared by every row (subgrid): icon and text. A count leads its text, bold and
	   left-aligned with it ("38 flows"), as a sentence reads; not a right-aligned column. */
	.parasol-danger-list {
		list-style: none;
		margin: 0;
		padding: 0.5rem 0.75rem;
		border-radius: var(--radius);
		background: var(--muted);
		display: grid;
		grid-template-columns: auto 1fr;
		column-gap: 0.5rem;
		row-gap: 0.125rem;
	}
	.parasol-danger-list li {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: subgrid;
		align-items: center;
		min-height: 1.375rem;
		font-size: var(--parasol-type-body);
		color: var(--foreground);
	}
	.parasol-danger-list li > :global(.parasol-danger-li-icon) {
		grid-column: 1;
	}
	.parasol-danger-list li > span {
		grid-column: 2;
	}
	.parasol-danger-list li b {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.parasol-danger-list :global(.parasol-danger-li-icon) {
		width: 0.8125rem;
		height: 0.8125rem;
		flex: none;
		color: var(--muted-foreground);
	}
	.parasol-danger-list .parasol-danger-keep {
		color: var(--muted-foreground);
		margin-top: 0.25rem;
	}
	.parasol-danger-label {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		margin: 0.75rem 0 0.375rem;
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.parasol-danger-label b {
		font-weight: 600;
		color: var(--foreground);
	}
	.parasol-danger-label :global(.parasol-danger-ok) {
		margin-inline-start: auto;
		width: 0.875rem;
		height: 0.875rem;
		color: var(--foreground);
	}
	:global([data-danger-action][aria-disabled='true']) {
		opacity: 0.5;
		cursor: not-allowed;
	}
</style>
