<!--
  The theme picker: a GalleryPicker (@parasolui/ui/gallery-picker) of every theme in @parasolui/tokens in its
  groups (Standard, High contrast, Community, Playful), System first. Each card paints a small
  preview in its theme's own colours (the `ui-lab-<id>` class scopes a theme to one element). A pick
  applies at once and calls `onpick`; the picker stays, and its owner decides whether to close
  (ThemeMenu closes, as a macOS or Notion pick-one menu does; a settings pane stays).

  Pass the app's `look` (createLook) and a "Customize look" row under the cards drills into a Look
  page (LookSettings), with Back and Esc to return, as View settings' pages do. The picker sits
  beside the app, so each change to the look shows on the app as it's made. `page` is which page
  is showing; set it to 'look' to open there (the Settings dialog's Customize… does).

  Open it from a control labelled "Theme", never the current theme's name (rule 84), in a Popover
  with a height: ThemeMenu (@parasolui/ui/theme-picker) is that button and popover, ready made.

    <ThemePicker {theme} />          // theme = createTheme({ key: 'my-app:theme' }) (@parasolui/ui/theme)
    <ThemePicker {theme} {look} bind:page />
-->
<script lang="ts" module>
	export type ThemePickerPage = 'themes' | 'look'
</script>

<script lang="ts">
	import { tick } from 'svelte'
	import { themeInfo } from '@parasolui/tokens/themes'
	import GalleryPicker from '../gallery-picker/gallery-picker.svelte'
	import ThemeSwatch from './theme-swatch.svelte'
	import LookSettings from '../appearance-settings/look-settings.svelte'
	import { Button } from '../button'
	import ParasolIcon from '../../icon.svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { listFade } from '../../list-fade'
	import { focusSettingRow, settingRowToFocus, settingRows } from '../../desktop/setting-keys'
	import { themeGroups, type ThemeChoice, type ThemeState } from '../../theme.svelte'
	import { matchingPreset, type LookState } from '../../look.svelte'
	import { revealTheme } from '../../motion/theme-reveal'

	type Card = { id: ThemeChoice; label: string; full?: string; icon: string; keywords?: string[] }

	let {
		theme,
		look,
		page = $bindable('themes'),
		class: className = '',
		autofocus = true,
		onpick,
	}: {
		/** The app's theme state (createTheme): what the picker shows and sets. */
		theme: ThemeState
		/** The app's look: adds the Customize look row and its page. */
		look?: LookState
		/** The page showing: 'themes', or 'look' for the Customize look page. Bindable. Default: 'themes'. */
		page?: ThemePickerPage
		/** Classes added to the picker's root element. */
		class?: string
		/** Focuses the search when it mounts. Default: true. */
		autofocus?: boolean
		/** After a pick is applied: ThemeMenu closes here. */
		onpick?: (choice: ThemeChoice) => void
	} = $props()

	/** A card under its group's heading drops the group's words ("High Contrast Light" under "High
	 * contrast" is "Light"), so two cards' names fit on one line each. Search and screen readers get the full name (`fullName`). */
	const cardName = (label: string, group: string) => {
		const rest = label.toLowerCase().startsWith(`${group.toLowerCase()} `) ? label.slice(group.length + 1).trim() : ''
		return rest || label
	}
	const groups = themeGroups.map((g, i) => ({
		id: g.id,
		label: g.label,
		items: [
			...(i === 0 ? [{ id: 'system', label: 'System', icon: 'lucide:monitor', keywords: ['auto', 'computer'] } as Card] : []),
			...g.themes.map((t): Card => {
				const label = themeInfo[t].label
				return { id: t, label: cardName(label, g.label), full: label, icon: themeInfo[t].icon }
			}),
		],
	}))

	const presetName = $derived(look ? (matchingPreset(look.current)?.name ?? 'Custom') : '')
	const onLook = $derived(!!look && page === 'look')

	let box = $state<HTMLElement | null>(null)
	/** Back from the Look page: focus goes to the Customize row, not the search. */
	let returned = $state(false)
	/** Goes to a page: the keyboard on the Look page's first setting (↑ ↓ move, ↵ works it), or back on the row it came from. */
	async function go(to: ThemePickerPage) {
		page = to
		returned = to === 'themes'
		await tick()
		if (to === 'look') focusSettingRow(settingRowToFocus(box?.querySelector('.parasol-theme-look-body')))
		else box?.querySelector<HTMLElement>('[data-testid="theme-customize"]')?.focus()
	}
	/** A pick crossfades to the new theme (flourish 39, `revealTheme`). */
	function pickTheme(c: Card) {
		if (c.id !== theme.choice) {
			const card = box?.querySelector(`[data-gallery-card="${CSS.escape(c.id)}"]`)
			void revealTheme(() => theme.set(c.id), { from: card })
		}
		onpick?.(c.id)
	}
	// Esc on the Look page goes back to the themes; on the themes it goes on to the host (closing it).
	function onkeydown(e: KeyboardEvent) {
		if (e.key !== 'Escape' || e.defaultPrevented || !onLook) return
		// An open dropdown whose trigger keeps focus (a Select) takes this Esc to close itself.
		if (e.target instanceof Element && e.target.closest('[aria-expanded="true"]')) return
		e.preventDefault()
		e.stopPropagation()
		go('themes')
	}
</script>

{#snippet customize()}
	<!-- A drill-in row, as macOS Settings draws one: the setting's name, its value, a chevron. "Look"
	     names what the value is (the look's preset, "Today"); "Customize look · Today" read as two
	     things. -->
	<button type="button" class="parasol-theme-customize" onclick={() => go('look')} aria-label="Customize look, {presetName}" data-testid="theme-customize">
		<ParasolIcon name="lucide:sliders-horizontal" class="size-4 shrink-0 text-muted-foreground" />
		<span class="parasol-theme-customize-label">Look</span>
		<span class="parasol-theme-customize-value">{presetName}</span>
		<ParasolIcon name="lucide:chevron-right" class="size-3.5 shrink-0 text-muted-foreground" />
	</button>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="parasol-theme-picker {className}" bind:this={box} {onkeydown}>
	{#if onLook && look}
		<section class="parasol-theme-look" aria-labelledby="parasol-theme-look-title" data-testid="theme-look">
			<header class="parasol-theme-look-head">
				<Button variant="ghost" size="icon-sm" class="text-muted-foreground" aria-label="Back to themes" onclick={() => go('themes')} data-testid="theme-look-back" {@attach shellTooltip({ text: 'Back to themes', keys: 'esc' })}>
					<ParasolIcon name="lucide:chevron-left" class="size-4" />
				</Button>
				<h2 class="parasol-theme-look-title" id="parasol-theme-look-title">Look</h2>
			</header>
			<div class="parasol-theme-look-body parasol-scroll-inset" {@attach settingRows(() => ({ onleave: () => (go('themes'), true) }))} {@attach listFade()}>
				<LookSettings {theme} {look} size="sm" />
			</div>
		</section>
	{:else}
		<GalleryPicker
			class="min-h-0 flex-1"
			label="Theme"
			noun={['theme', 'themes']}
			{groups}
			autofocus={autofocus && !returned}
			chosen={theme.choice}
			key={(c) => c.id}
			name={(c) => c.label}
			fullName={(c) => c.full ?? c.label}
			icon={(c) => c.icon}
			keywords={(c) => c.keywords}
			onpick={pickTheme}
			footer={look ? customize : undefined}
			data-testid="theme-picker">
			{#snippet preview(c)}<ThemeSwatch id={c.id} />{/snippet}
		</GalleryPicker>
	{/if}
</div>

<style>
	/* One width for both pages, so going to the Look page doesn't resize the popover. */
	.parasol-theme-picker {
		display: flex;
		flex-direction: column;
		min-height: 0;
		max-height: 100%;
		width: 20rem;
		max-width: 100%;
	}
	.parasol-theme-customize {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		width: 100%;
		height: var(--parasol-space-8);
		padding: 0 var(--parasol-space-1-5);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		color: var(--foreground);
		text-align: start;
	}
	@media (hover: hover) {
		.parasol-theme-customize:hover {
			background: var(--parasol-tint-hover);
		}
	}
	.parasol-theme-customize:focus-visible {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset-inset);
	}
	.parasol-theme-customize-label {
		flex: 1;
		min-width: 0;
	}
	.parasol-theme-customize-value {
		min-width: 0;
		max-width: 50%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--muted-foreground);
	}
	.parasol-theme-look {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}
	.parasol-theme-look-head {
		/* bar-ok: the page's own top bar, as View settings' pages have (rule 64: Back at x 7). */
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		flex: none;
		height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
		padding-inline: var(--parasol-space-1-5) var(--parasol-space-2);
		border-bottom: 1px solid var(--border);
	}
	.parasol-theme-look-title {
		margin: 0;
		font-size: var(--parasol-type-body);
		font-weight: 500;
	}
	.parasol-theme-look-body {
		flex: 1;
		min-height: 0;
		overflow: clip auto;
		overscroll-behavior-y: none;
		padding: var(--parasol-space-1) var(--parasol-space-3) var(--parasol-space-3);
	}
</style>
