<!--
  A page's Font Size, Font Style and Text Width, as submenus of its ⋯ menu. Each one's first row, Default, follows the app's writing
  settings (writingSetting.text, Settings › Writing); any other row is this page's own, kept for
  this page only: in this browser (pageText) unless `store` keeps them elsewhere (an app's own
  PageTextStore, such as on the page for everyone). A store whose `can(id)` says no shows the
  submenus greyed. Each trigger shows what the page has now; Font Style draws every font in its
  own face. Place it inside a DropdownMenu.Content.

    <TextMenu id={pageId} />
    <TextMenu id={pageId} store={rowText} />

  `parts` picks which submenus show (all three by default). `appWidth` makes Text Width one setting
  for every page: the submenu has no Default row and a pick changes writingSetting.text.width.

    <TextMenu id={pageId} appWidth />
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import * as DropdownMenu from '../dropdown-menu'
	import { pageText, writingSetting, type PageTextStore } from './setting.svelte'
	import { FONT_SIZES, TEXT_WIDTHS, editorFont, editorFonts, textWidthLabel, type TextWidth } from './text'

	type Part = 'size' | 'font' | 'width'
	let {
		id,
		parts = ['size', 'font', 'width'],
		store = pageText,
		appWidth = false,
	}: {
		/** The page's id: its own text settings are kept under it. */
		id: string
		/** Which submenus show: 'size', 'font', 'width'. Default: all three. */
		parts?: Part[]
		/** Where the page's own settings are kept. Default: pageText, in this browser. */
		store?: PageTextStore
		/** Text Width is the app's, the same on every page: a pick sets writingSetting.text.width. */
		appWidth?: boolean
	} = $props()

	/** The Default row's value (it follows the app's setting). */
	const DEFAULT = '@default'
	/** Font Style stays open on a pick, to compare typefaces on the page (design rule 80's one exception). */
	const COMPARE_FONTS = 'the page’s text changes typeface as you pick, to compare'
	const own = $derived(store.of(id))
	const shown = $derived(store.text(id))
	const off = $derived(store.can?.(id) === false)
	const app = $derived(writingSetting.text)

	const sizeName = (size: number) => FONT_SIZES.find((s) => s.value === size)?.label ?? `${size} px`
	/** The app's own font ('default') is the UI font: named so beside the menu's Default. */
	const fontName = (font: string) => (font === 'default' ? 'UI font' : editorFont(font).label)
	const fonts = editorFonts().map((f) => (f.id === 'default' ? { ...f, label: 'UI font' } : f))
	const widths = TEXT_WIDTHS.filter((w) => w.value !== null)
	const widthKey = (w: TextWidth) => (w === null ? 'page' : String(w))

	const sizeValue = $derived(own.size === undefined ? DEFAULT : String(own.size))
	const fontValue = $derived(own.font === undefined ? DEFAULT : own.font)
	const widthValue = $derived(appWidth ? widthKey(app.width) : own.width === undefined ? DEFAULT : widthKey(own.width))

	function pickSize(v: string) {
		store.set(id, { size: v === DEFAULT ? undefined : Number(v) })
	}
	function pickFont(v: string) {
		store.set(id, { font: v === DEFAULT ? undefined : v })
	}
	function pickWidth(v: string) {
		const width = v === DEFAULT ? undefined : v === 'page' ? null : v === 'full' ? 'full' : Number(v)
		if (appWidth) {
			if (width !== undefined) writingSetting.text.width = width
		} else store.set(id, { width })
	}
</script>

<!-- A row's value takes the room of its longest choice, so picking one never makes the menu wider or narrower. -->
{#snippet fit(shown: string, all: string[])}
	<span class="parasol-text-menu-fit"
		><span>{shown}</span>{#each all as label (label)}<span class="parasol-text-menu-fit-ghost" aria-hidden="true">{label}</span>{/each}</span
	>
{/snippet}

{#if parts.includes('size')}
	<DropdownMenu.Sub>
		<DropdownMenu.SubTrigger disabled={off} data-testid="page-font-size"
			><span class="parasol-text-menu-icon" data-menu-icon aria-hidden="true">Aa</span><span class="whitespace-nowrap">Font Size</span><span class="parasol-text-menu-value">{@render fit(sizeName(shown.size), FONT_SIZES.map((x) => x.label))}</span></DropdownMenu.SubTrigger
		>
		<DropdownMenu.SubContent class="min-w-48" data-testid="page-font-sizes">
			<DropdownMenu.RadioGroup value={sizeValue} onValueChange={(v) => v && pickSize(v)}>
				<DropdownMenu.RadioItem value={DEFAULT} data-testid="page-font-size-default">Default<span class="parasol-text-menu-value">{sizeName(app.size)}</span></DropdownMenu.RadioItem>
				<DropdownMenu.Separator />
				{#each FONT_SIZES as s (s.value)}
					<DropdownMenu.RadioItem value={String(s.value)} data-testid="page-font-size-{s.value}">{s.label}</DropdownMenu.RadioItem>
				{/each}
			</DropdownMenu.RadioGroup>
		</DropdownMenu.SubContent>
	</DropdownMenu.Sub>
{/if}
{#if parts.includes('font')}
	<DropdownMenu.Sub>
		<DropdownMenu.SubTrigger disabled={off} data-testid="page-font-style"
			><span class="parasol-text-menu-icon parasol-text-menu-icon-italic" data-menu-icon aria-hidden="true">Ff</span><span class="whitespace-nowrap">Font Style</span><span class="parasol-text-menu-value">{@render fit(fontName(shown.font), fonts.map((x) => x.label))}</span></DropdownMenu.SubTrigger
		>
		<DropdownMenu.SubContent class="min-w-60" data-testid="page-font-styles">
			<DropdownMenu.RadioGroup value={fontValue} onValueChange={(v) => v && pickFont(v)}>
				<DropdownMenu.RadioItem value={DEFAULT} livePreview={COMPARE_FONTS} data-testid="page-font-style-default">Default<span class="parasol-text-menu-value">{fontName(app.font)}</span></DropdownMenu.RadioItem>
				<DropdownMenu.Separator />
				{#each fonts as f (f.id)}
					<DropdownMenu.RadioItem value={f.id} livePreview={COMPARE_FONTS} data-testid="page-font-style-{f.id === 'default' ? 'ui-font' : f.id}"><span class="truncate" style:font-family={f.stack || null}>{f.label}</span></DropdownMenu.RadioItem>
				{/each}
			</DropdownMenu.RadioGroup>
		</DropdownMenu.SubContent>
	</DropdownMenu.Sub>
{/if}
{#if parts.includes('width')}
	<DropdownMenu.Sub>
		<DropdownMenu.SubTrigger disabled={off && !appWidth} data-testid="page-text-width"
			><ParasolIcon name="lucide:move-horizontal" /><span class="whitespace-nowrap">Text Width</span><span class="parasol-text-menu-value">{@render fit(textWidthLabel(appWidth ? app.width : shown.width), TEXT_WIDTHS.map((x) => x.label))}</span></DropdownMenu.SubTrigger
		>
		<DropdownMenu.SubContent class="min-w-48" data-testid="page-text-widths">
			<DropdownMenu.RadioGroup value={widthValue} onValueChange={(v) => v && pickWidth(v)}>
				{#if !appWidth}
					<DropdownMenu.RadioItem value={DEFAULT} data-testid="page-text-width-default">Default<span class="parasol-text-menu-value">{textWidthLabel(app.width)}</span></DropdownMenu.RadioItem>
					<DropdownMenu.Separator />
				{/if}
				{#each widths as w (widthKey(w.value))}
					<DropdownMenu.RadioItem value={widthKey(w.value)} data-testid="page-text-width-{widthKey(w.value)}">{w.label}</DropdownMenu.RadioItem>
				{/each}
			</DropdownMenu.RadioGroup>
		</DropdownMenu.SubContent>
	</DropdownMenu.Sub>
{/if}

<style>
	/* "Aa" and "Ff" glyphs in the icon's place. */
	.parasol-text-menu-icon {
		flex: 0 0 auto;
		width: var(--parasol-menu-icon);
		text-align: center;
		font-weight: 600;
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	.parasol-text-menu-icon-italic {
		font-style: italic;
		font-family: Georgia, 'Times New Roman', serif;
	}
	.parasol-text-menu-value {
		margin-inline-start: auto;
		padding-inline-start: var(--parasol-space-3);
		max-width: 9rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--muted-foreground);
	}
	.parasol-text-menu-fit {
		display: inline-grid;
		justify-items: end;
	}
	.parasol-text-menu-fit > span {
		grid-area: 1 / 1;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.parasol-text-menu-fit-ghost {
		visibility: hidden;
	}
	.parasol-text-menu-value + :global(svg) {
		margin-inline-start: 0;
	}
</style>
