<!--
  @component
  The Paste as menu under a pasted web address (extensions/paste/url-menu.ts): URL, or the block
  the address can be (Embed, Video, Image), as Notion's. The caret stays in the text: the keys
  move the highlight in the editor's plugin, and a row's press picks it.

-->
<script lang="ts">
	import type { EditorView } from 'prosemirror-view'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { pointerIntent } from '@parasolui/ui/pointer'
	import { menuActionTextClass, menuItemClass, menuLabelClass, menuSurfaceClass } from '@parasolui/ui/overlay'
	import type { UrlMenuState } from '../extensions/menus'
	import { highlightUrlForm, pickUrlForm, URL_FORMS } from '../extensions/paste'
	import { clamp, fixedAt, floating, windowArea } from './floating'

	let { url, view, near }: { url: UrlMenuState | null; view: EditorView; near: HTMLElement } = $props()

	let menuHeight = $state(0)
	const style = $derived.by(() => {
		if (!url) return ''
		// Below the caret, above it when there's no room; inside the window and the shell around it.
		const area = windowArea(near)
		const below = url.box.bottom + 6
		const top = below + menuHeight > area.bottom - 8 ? Math.max(area.top + 8, url.box.top - menuHeight - 6) : below
		return fixedAt(near, clamp(url.box.left, area.left + 8, area.right - 200), top)
	})
</script>

{#if url}
	<div
		use:floating={near}
		class="pm-float fixed flex w-48 flex-col {menuSurfaceClass}"
		data-slot="url-paste-menu"
		data-parasol-menu=""
		{style}
		bind:offsetHeight={menuHeight}
		role="listbox"
		aria-label="Paste as"
		tabindex="-1"
		onmousedown={(e) => e.preventDefault()}
		data-testid="url-paste-menu"
		{@attach pointerIntent({ onhover: (row) => highlightUrlForm(view, Number(row.dataset.index)), resetOn: url.forms })}
	>
		<p class={menuLabelClass} role="presentation">Paste as</p>
		{#each url.forms as form, i (form)}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<div
				class="{menuItemClass} {menuActionTextClass}"
				role="option"
				tabindex="-1"
				aria-selected={i === url.index}
				data-highlighted={i === url.index ? '' : undefined}
				data-index={i}
				onclick={() => pickUrlForm(view, form)}
				data-testid="url-paste-{form}"
				{@attach shellTooltip({ text: URL_FORMS[form].tip })}
			>
				<ParasolIcon name={URL_FORMS[form].icon} />
				<span class="min-w-0 flex-1 truncate">{URL_FORMS[form].label}</span>
				{#if form === url.form}<ParasolIcon name="lucide:check" class="ml-auto" aria-label="Now" />{/if}
			</div>
		{/each}
	</div>
{/if}

<style>
	/* The kit's menu surface (as SlashMenu): its bg, hairline edge and the popover shadow. */
	.pm-float {
		z-index: 60;
		box-shadow: var(--parasol-elevation-popover);
	}
</style>
