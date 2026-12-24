<!--
  Paper Mode's two submenus for a ⋯ menu, shown under Paper Mode while it's on: Paper Color (White,
  Sepia) and Paper Background (the desk: its colors, then its pictures in groups, each row with its
  swatch or thumbnail), each with its icon and showing what's picked. They change writingSetting.paper, the app's one
  set. Picking leaves the menu open, so desks can be tried in place. Opening the menu starts loading
  the desk's picture (preloadPaper). WritingMenu shows them in its Writing submenu; an app with a
  flat page menu places them itself. Place it inside a DropdownMenu.Content.

    {#if paper}<PaperMenu />{/if}

  With `page` (a page's id), Paper Background is that page's own (pageDesk), with Default at the top
  to follow the app's again. With `onmore`, Paper Background is no submenu: picking it closes the
  menu and the app opens the picture picker (PaperBackgroundPicker, the same one as Settings' and a
  cover's), with its colors, paintings and sources (a museum's, Commons').

    <PaperMenu page={note.id} onmore={() => (picking = true)} />
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import * as DropdownMenu from '../dropdown-menu'
	import { pageDesk, writingSetting, type PaperTone } from './setting.svelte'

	let {
		page = null,
		onmore,
	}: {
		/** The page whose own background this picks (pageDesk); without it, the app's (writingSetting.paper). */
		page?: string | null
		/** Paper Background opens the app's picture picker instead of a submenu of colors and paintings. */
		onmore?: () => void
	} = $props()
	import { PAPER_DESK_COLORS, paperBackground, paperBackgrounds } from '../paper/backgrounds.svelte'
	import { preloadPaper } from '../paper/preload'

	/** Paper Color and Background stay open on a pick (design rule 80's one exception). */
	const TRY = 'the paper behind the menu changes as you pick, to compare'

	const TONES: { value: PaperTone; label: string }[] = [
		{ value: 'white', label: 'White' },
		{ value: 'sepia', label: 'Sepia' },
	]
	const COLOR_GROUPS = [
		{ group: 'Light colors', colors: PAPER_DESK_COLORS.light },
		{ group: 'Dark colors', colors: PAPER_DESK_COLORS.dark },
	]
	const allColors = [...PAPER_DESK_COLORS.light, ...PAPER_DESK_COLORS.dark]
	const desk = $derived(writingSetting.paper)
	/** The background shown: the page's own, else the app's. */
	const shown = $derived(page ? pageDesk.desk(page) : desk)
	const own = $derived(page ? pageDesk.of(page) : null)
	const deskImage = $derived(shown.image ? paperBackground(shown.image) : undefined)
	/** The desk as one radio value: 'default', a picture's id, or `color:<hex>`. */
	const deskValue = $derived(page && !own ? 'default' : deskImage ? deskImage.id : `color:${shown.color.toLowerCase()}`)
	const deskName = $derived(page && !own ? 'Default' : (deskImage?.label ?? allColors.find((c) => c.value.toLowerCase() === shown.color.toLowerCase())?.label ?? 'Color'))
	const toneName = $derived(TONES.find((t) => t.value === desk.tone)?.label ?? 'White')

	function pickDesk(value: string) {
		if (page) {
			if (value === 'default') pageDesk.set(page, null)
			else pageDesk.set(page, value.startsWith('color:') ? { color: value.slice('color:'.length), image: null } : { color: shown.color, image: value })
			return
		}
		if (value.startsWith('color:')) {
			desk.color = value.slice('color:'.length)
			desk.image = null
		} else {
			desk.image = value
		}
	}

	// Intent: the menu is open, so the desk's picture starts loading now.
	$effect(() => {
		preloadPaper(deskImage)
	})
</script>

<DropdownMenu.Sub>
	<DropdownMenu.SubTrigger data-testid="writing-paper-tone"
		><ParasolIcon name="lucide:palette" /><span class="whitespace-nowrap">Paper Color</span><span class="parasol-writing-menu-value">{toneName}</span></DropdownMenu.SubTrigger
	>
	<DropdownMenu.SubContent class="min-w-40">
		<DropdownMenu.RadioGroup value={desk.tone} onValueChange={(v) => v && (desk.tone = v as PaperTone)}>
			{#each TONES as t (t.value)}
				<DropdownMenu.RadioItem value={t.value} livePreview={TRY} data-testid="writing-paper-tone-{t.value}">{t.label}</DropdownMenu.RadioItem>
			{/each}
		</DropdownMenu.RadioGroup>
	</DropdownMenu.SubContent>
</DropdownMenu.Sub>
{#if onmore}
	<DropdownMenu.Item onSelect={onmore} data-testid="writing-paper-desk"
		><ParasolIcon name="lucide:image" /><span class="whitespace-nowrap">Paper Background…</span><span class="parasol-writing-menu-value">{deskName}</span></DropdownMenu.Item
	>
{:else}
<DropdownMenu.Sub>
	<DropdownMenu.SubTrigger data-testid="writing-paper-desk"
		><ParasolIcon name="lucide:image" /><span class="whitespace-nowrap">Paper Background</span><span class="parasol-writing-menu-value">{deskName}</span></DropdownMenu.SubTrigger
	>
	<DropdownMenu.SubContent class="min-w-80" data-testid="writing-paper-desks">
		<DropdownMenu.RadioGroup value={deskValue} onValueChange={(v) => v && pickDesk(v)}>
			{#if page}
				<DropdownMenu.RadioItem value="default" livePreview={TRY} data-testid="writing-paper-desk-default">Default</DropdownMenu.RadioItem>
				<DropdownMenu.Separator />
			{/if}
			{#each COLOR_GROUPS as g (g.group)}
				<DropdownMenu.Label>{g.group}</DropdownMenu.Label>
				{#each g.colors as c (c.value)}
					<DropdownMenu.RadioItem value="color:{c.value.toLowerCase()}" livePreview={TRY} data-testid="writing-paper-desk-color">
						<span class="parasol-writing-menu-swatch" style:background={c.value} aria-hidden="true"></span>{c.label}
					</DropdownMenu.RadioItem>
				{/each}
			{/each}
			{#each paperBackgrounds() as g (g.group)}
				<DropdownMenu.Separator />
				<DropdownMenu.Label>{g.group}</DropdownMenu.Label>
				{#each g.backgrounds as bg (bg.id)}
					<DropdownMenu.RadioItem value={bg.id} livePreview={TRY} onpointerenter={() => preloadPaper(bg)} onfocus={() => preloadPaper(bg)} data-testid="writing-paper-desk-image">
						<img class="parasol-writing-menu-thumb" src={bg.thumb} alt="" loading="lazy" decoding="async" />{bg.label}
					</DropdownMenu.RadioItem>
				{/each}
			{/each}
		</DropdownMenu.RadioGroup>
	</DropdownMenu.SubContent>
</DropdownMenu.Sub>
{/if}

<style>
	/* What a row's submenu has picked, at its end before the chevron. */
	.parasol-writing-menu-value {
		margin-inline-start: auto;
		padding-inline-start: var(--parasol-space-3);
		max-width: 9rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--muted-foreground);
	}
	.parasol-writing-menu-value + :global(svg) {
		margin-inline-start: 0;
	}
	.parasol-writing-menu-swatch {
		flex: 0 0 auto;
		width: var(--parasol-menu-icon);
		height: var(--parasol-menu-icon);
		border-radius: 999px;
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.parasol-writing-menu-thumb {
		flex: 0 0 auto;
		width: calc(var(--parasol-menu-icon) * 2.5);
		height: calc(var(--parasol-menu-icon) * 1.5);
		object-fit: cover;
		border-radius: var(--parasol-radius-4);
		box-shadow: inset 0 0 0 1px var(--border);
	}
</style>
