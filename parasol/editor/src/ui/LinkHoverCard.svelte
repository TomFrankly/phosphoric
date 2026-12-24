<!--
  @component
  The card under a link the pointer rests on (PageEditor's `linkPreview`): the link's address
  (cut short, the whole of it in its tooltip; a click opens it in a new tab), Open in new tab for
  a page of the app's own (its `opener` says which), Copy link and Edit link. It shows 400ms after the pointer comes to rest on the link and goes 200ms after the pointer
  has left both the link and the card (link-hover.ts). It is not shown while the format bar is
  (`hidden`), nor for the link the caret is in, and it flips above the link when there's no room
  below. A click on the link itself still only opens it with ⌘ (or Alt+Enter), safer in an editor.
-->
<script lang="ts">
	import type { EditorView } from 'prosemirror-view'
	import { TextSelection } from 'prosemirror-state'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { announce } from '@parasolui/ui/a11y'
	import { brokenReason, keptHref, type LinkOpener } from '../extensions/link'
	import { fixedAt, floating, paneArea, placeBelow } from './floating'
	import { keyLabel } from './keys'
	import { linkHover, type HoveredLink } from './link-hover'

	let {
		view,
		hidden = false,
		readOnly = false,
		opener,
		onedit,
		onerror,
	}: {
		view: EditorView
		/** The format bar is showing: the card stays away. */
		hidden?: boolean
		/** Copy only. */
		readOnly?: boolean
		/** The app's own pages: a link to one gets Open in new tab, which opens it in the app's new tab. */
		opener?: LinkOpener
		/** Opens the format bar's link field on the selection (the link is selected first). */
		onedit: () => void
		onerror: (message: string) => void
	} = $props()

	let link = $state<HoveredLink | null>(null)
	let width = $state(0)
	let height = $state(0)
	let hover: ReturnType<typeof linkHover> | undefined

	$effect(() => {
		const h = linkHover(view, (next) => (link = next))
		hover = h
		return () => {
			h.destroy()
			hover = undefined
			link = null
		}
	})
	$effect(() => {
		if (hidden) hover?.hide()
	})

	const shown = $derived(!hidden && link)

	/** The shown link is one of the app's pages (its opener may answer a moment later). */
	let openable = $state(false)
	$effect(() => {
		const href = link?.href
		const o = opener
		openable = false
		if (!href || !o) return
		let answer: boolean | Promise<boolean> = false
		try {
			answer = o.canOpen(href)
		} catch {
			return
		}
		if (typeof answer === 'boolean') return void (openable = answer)
		let live = true
		answer.then((yes) => live && (openable = yes), () => {})
		return () => (live = false)
	})
	const style = $derived.by(() => {
		if (!link) return ''
		const r = link.anchor.getBoundingClientRect()
		const at = placeBelow({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }, paneArea(view.dom), { width, height })
		return `${fixedAt(view.dom, at.left, at.top)}${at.hidden ? ';visibility:hidden' : ''}`
	})

	function copy() {
		const href = link?.href
		hover?.hide()
		if (!href) return
		const done = navigator.clipboard?.writeText(href)
		if (!done) return onerror('The browser didn’t let the editor copy the link.')
		done.then(
			() => announce('Link copied'),
			() => onerror('The browser didn’t let the editor copy the link.'),
		)
	}
	function openInTab() {
		const href = link?.href
		hover?.hide()
		if (href) opener?.open(href, { newTab: true })
	}
	/** The address: one of the app's own pages opens in the app (⌘ or Ctrl in a new tab), not in a new browser window (a second copy of an installed app). */
	function openAddress(e: MouseEvent) {
		const href = link?.href
		hover?.hide()
		if (!href || !openable || !opener) return
		e.preventDefault()
		opener.open(href, { newTab: e.metaKey || e.ctrlKey })
	}
	function edit() {
		const at = link
		hover?.hide()
		if (!at || view.isDestroyed) return
		view.focus()
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at.from, at.to)))
		onedit()
	}
</script>

{#if shown && link}
	{@const href = keptHref(link.href)}
	{@const broken = brokenReason(view.state, link.href)}
	<div
		use:floating={view.dom}
		class="pm-float fixed flex items-center gap-0.5 rounded-md border border-parasol-menu-border bg-parasol-menu-bg p-0.5 text-foreground"
		{style}
		bind:offsetWidth={width}
		bind:offsetHeight={height}
		role="toolbar"
		aria-label="Link"
		tabindex="-1"
		onmouseenter={() => hover?.enter()}
		onmouseleave={() => hover?.leave()}
		onmousedown={(e) => e.preventDefault()}
		data-testid="link-hover-card"
	>
		{#if broken}
			<!-- A link the app marked broken (PageEditor's brokenLinks): why, before its address; Edit link fixes it. -->
			<span class="flex max-w-48 min-w-0 items-center gap-1 ps-1.5 text-label text-destructive" data-testid="link-hover-broken"><ParasolIcon name="lucide:link-2-off" class="size-3.5 shrink-0" /><span class="truncate" {@attach shellTooltip({ text: broken, truncated: true })}>{broken}</span></span>
		{/if}
		<!-- link-ok: keptHref is the link mark's guard: it drops unsafe schemes and keeps a relative address relative -->
		<a
			class="max-w-60 truncate px-1.5 text-label text-muted-foreground hover:text-foreground"
			href={href ?? undefined}
			target="_blank"
			rel="noopener noreferrer"
			onclick={openAddress}
			data-testid="link-hover-address"
			{@attach shellTooltip({ text: link.href })}>{link.href.replace(/^https?:\/\/(www\.)?/, '')}</a
		>
		{#if openable}
			<Button variant="ghost" size="icon-xs" aria-label="Open in new tab" onclick={openInTab} data-testid="link-hover-open" {@attach shellTooltip({ text: 'Open in new tab' })}><ParasolIcon name="lucide:app-window" /></Button>
		{/if}
		<Button variant="ghost" size="icon-xs" aria-label="Copy link" onclick={copy} data-testid="link-hover-copy" {@attach shellTooltip({ text: 'Copy link' })}><ParasolIcon name="lucide:copy" /></Button>
		{#if !readOnly}
			<Button variant="ghost" size="icon-xs" aria-label="Edit link" onclick={edit} data-testid="link-hover-edit" {@attach shellTooltip({ text: 'Edit link', keys: keyLabel('Mod-k') })}><ParasolIcon name="lucide:pencil" /></Button>
		{/if}
	</div>
{/if}

<style>
	/* The format bar's surface: the kit's menu bg and hairline edge, and the popover shadow. */
	.pm-float {
		z-index: 60;
		box-shadow: var(--parasol-elevation-popover);
	}
</style>
