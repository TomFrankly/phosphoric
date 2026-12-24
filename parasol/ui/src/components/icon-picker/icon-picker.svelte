<!--
  Choose an icon: a page's, a row's, a folder's. PicturePicker's sibling. A rail down the left
  lists where icons come from, icons only and named in tooltips: each source, then Upload (an image
  of your own as the icon: dragged in, chosen, or pasted, as an image or its URL). The source chosen is searched in a grid beside the rail.
  Sources are plain objects (@parasolui/ui/icon-value): the app's (`setIconSources` at its root), else
  Recent, Lucide, Tabler, Iconify and Emoji. Recent leaves the rail while it's empty. The picker
  opens on the current icon's source (`iconSourceFor`; Upload for a picture of your own), as Notion
  opens on its icon's tab; with no icon, on the source used last.

    <IconPicker value={page.icon} onpick={(i) => (page.icon = i)} onremove={() => (page.icon = null)} />

  The simple one: a single source and no Upload has no rail, just the search and grid.

    <IconPicker sources={[lucideIcons()]} upload={false} link={false} value={icon} onpick={…} />

  Built on SourceBrowser (@parasolui/ui/source-browser), as PicturePicker is: icon sources are its
  plugins, searched a page at a time (fuzzy, on this device, for a set it has; at its API for a
  remote one) and the grid draws only the rows in view, so a set of 6,000 icons opens at once and a
  long search loads more as you scroll. Keys stay in the
  search field: ← → ↑ ↓ move across the grid (⌥ or ⌘ with ← → move in the text), PageUp and
  PageDown by a page, ↵ picks (the first result once you type), Shift+Tab goes back to the rail, and ⌘[ ⌘] (Ctrl off a Mac) go to the previous and next source.
  Escape clears the search (an empty one goes on to the host, which closes). A source whose icons take a colour
  (Lucide, Tabler) shows Colour beside the search; choosing one recolours the current icon and the
  grid. With `backgrounds`, for an app that draws a tile behind each icon, the Emoji source shows
  Background beside the search: a hue for the emoji's tile, or None (the emoji's `background`).
  Remove (with `onremove`) clears the icon. Big lists load when a source is first shown, never
  with the page.

  Right-click an icon (or ⇧F10) for what else you can do with it: Look closer (Space, a pane
  under the grid that follows the arrows and leaves the picker open), Copy icon name, Copy SVG (in
  the chosen colour), Copy emoji, Copy attribution (the set's author and licence), "Open on Lucide"
  (each source says where its icons live), and a source's own (Remove from Recent). The app adds
  its own for every IconPicker with `setIconActions`, and one picker more with `actions`.

  Content only: put it in a host with a height (a Popover, as Cover puts PicturePicker).
-->
<script lang="ts">
	import { untrack } from 'svelte'
	import type { Hue } from '@parasolui/tokens/hues'
	import { pictureHref } from '@parasolui/sources'
	import * as Popover from '../popover'
	import { Button } from '../button'
	import HuePicker from '../hue-picker/hue-picker.svelte'
	import ParasolIcon from '../../icon.svelte'
	import SourceBrowser from '../source-browser/source-browser.svelte'
	import Icon from './icon.svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { iconKey, iconLabel, type IconValue } from '../../icon-value/value'
	import { appIconActions, iconActions } from '../../icon-value/actions'
	import type { ItemAction } from '../../source-browser/actions'
	import { iconSourceFor, iconSources, noteRecentIcon, noteShownIconSources, onRecentIcons, recentIconList, recentIcons, type IconItem, type IconSource } from '../../icon-value/sources'
	import type { BrowseSource } from '../../source-browser/model'
	import { pictureUpload } from '../../source-browser/upload'

	let {
		sources = iconSources(),
		source = $bindable(''),
		value = null,
		onpick,
		onremove,
		onupload,
		upload = true,
		link = true,
		colors = true,
		backgrounds = false,
		autofocus = true,
		label = 'Icon',
		actions = [],
		'data-testid': testid = 'icon-picker',
	}: {
		/** Where icons come from, in the rail's order. */
		sources?: IconSource[]
		/** The rail's choice: a source's id, or 'upload'. When left out, the current icon's source, else the source used last. */
		source?: string
		/** The icon in use: marked in the grid, and recoloured by Color. */
		value?: IconValue | null
		/** Called with the icon picked (with its color, when it has one). */
		onpick: (icon: IconValue) => void
		/** Remove: the icon is cleared. Without it there's no Remove. */
		onremove?: () => void
		/** A file from Upload (or pasted): the app stores it and picks it. Without it the icon is kept in the document as a data URL, so only a raster picture of at most 1 MB is taken (no SVG). */
		onupload?: (file: File) => void
		/** Offer Upload: a file dragged in, chosen or pasted. */
		upload?: boolean
		/** Upload also takes a pasted image URL. */
		link?: boolean
		/** Offer Color for sources whose icons take one. */
		colors?: boolean
		/** Offer Background for emoji: the app draws a tile of that hue behind one (`background` on the value). */
		backgrounds?: boolean
		/** Focus the search when it opens. */
		autofocus?: boolean
		/** What is being picked: the grid's name ("Page icon"). */
		label?: string
		/** More in each icon's menu, for this picker only (`setIconActions` adds them for every one). */
		actions?: readonly ItemAction<IconItem>[]
		/** A test ID on the root element; its parts add a suffix (`-remove`, `-color`). Default: 'icon-picker'. */
		'data-testid'?: string
	} = $props()

	// Recent leaves the rail while it's empty, and searches again when it changes.
	let recentTick = $state(0)
	let browser = $state<{ refresh(): void } | null>(null)
	$effect(() =>
		onRecentIcons(() => {
			recentTick++
			if (source === recentIcons.id) browser?.refresh()
		}),
	)
	const shown = $derived.by(() => {
		void recentTick
		return sources.filter((s) => s !== recentIcons || recentIconList().length > 0)
	})
	$effect(() => noteShownIconSources(sources))
	// Opens on the icon being changed: its source, or Upload for a picture none of them has (once, as
	// it opens; SourceBrowser falls back to the remembered source). Not remembered: that's for a choice.
	untrack(() => {
		if (source || !value) return
		source = iconSourceFor(value, shown) ?? (value.type === 'picture' && (upload || link) ? 'upload' : '')
	})

	// ── Picking ──
	let color = $state<Hue | null>(null)
	$effect.pre(() => {
		if (value?.type === 'icon') color = value.color ?? null
	})
	const tintedBy = (s: BrowseSource<IconItem> | undefined) => colors && !!(s as IconSource | undefined)?.color
	const current = $derived(shown.find((s) => s.id === source))
	const tinted = $derived(tintedBy(current))
	/** The item as it's picked: in the chosen colour (or none, for Default) when its source takes one; Recent keeps each icon's own. */
	const withColor = (v: IconValue): IconValue => (v.type === 'emoji' ? withBackground(v, background) : v.type !== 'icon' || !tinted ? v : color ? { type: 'icon', name: v.name, color } : { type: 'icon', name: v.name })
	// An emoji's tile: kept from the emoji in use, and given to the next one picked.
	let background = $state<Hue | null>(null)
	$effect.pre(() => {
		if (value?.type === 'emoji') background = value.background ?? null
	})
	function withBackground(v: Extract<IconValue, { type: 'emoji' }>, h: Hue | null): IconValue {
		const { background: _, ...plain } = v
		return backgrounds && h ? { ...plain, background: h } : plain
	}
	const EMOJI_SOURCE = 'emoji'
	let backgroundOpen = $state(false)
	function chooseBackground(h: Hue | null) {
		background = h
		backgroundOpen = false
		if (value?.type === 'emoji') onpick(withBackground(value, h))
	}
	function use(v: IconValue) {
		noteRecentIcon(v)
		onpick(v)
	}
	let colorOpen = $state(false)
	function chooseColor(h: Hue | null) {
		color = h
		colorOpen = false
		if (value?.type === 'icon') onpick(h ? { type: 'icon', name: value.name, color: h } : { type: 'icon', name: value.name })
	}

	function useAddress(text: string): void {
		const src = /^https:\/\//i.test(text) ? pictureHref(text) : undefined
		if (!src) throw new Error('Paste an image URL that starts with https://')
		use({ type: 'picture', src })
	}
	// Copy SVG copies the icon as it's drawn: in the chosen colour where its source takes one.
	// The hue's tokens are oklch() of other tokens, so the browser works out the colour it draws.
	function drawnColor(h: Hue): string | undefined {
		const probe = document.createElement('span')
		probe.style.color = `var(--parasol-hue-${h}-text)`
		document.body.append(probe)
		const c = getComputedStyle(probe).color
		probe.remove()
		return c || undefined
	}
	const own = iconActions({ color: (it) => (it.value.type === 'icon' && tinted && color ? drawnColor(color) : undefined) })
	const menuActions = $derived([...own, ...appIconActions(), ...actions])
	const tileSize = (v: IconValue) => (v.type === 'emoji' ? '1.375rem' : v.type === 'picture' ? '1.5rem' : '1.125rem')
</script>

<SourceBrowser
	bind:this={browser}
	sources={shown}
	bind:source
	remember="parasol:icon-picker:source"
	names="never"
	railLabel="Where the icon comes from"
	key={(it) => iconKey(it.value)}
	name={(it) => it.label}
	chosen={value ? iconKey(value) : null}
	onpick={(it) => use(withColor(it.value))}
	size={32}
	{label}
	noun={['icon', 'icons']}
	{autofocus}
	upload={upload ? pictureUpload(onupload, (src, file) => use({ type: 'picture', src, title: file.name })) : null}
	link={link ? { use: useAddress } : null}
	{uploadFooter}
	{bar}
	actions={menuActions}
	{peek}
	data-testid={testid}>
	{#snippet tile(it)}
		<Icon value={withColor(it.value)} size={tileSize(it.value)} />
	{/snippet}
</SourceBrowser>

{#snippet peek(it: IconItem)}
	<Icon value={withColor(it.value)} size={it.value.type === 'picture' ? '4rem' : it.value.type === 'emoji' ? '3.25rem' : '3rem'} />
{/snippet}

{#snippet bar(s: BrowseSource<IconItem>)}
	{#if tintedBy(s)}
		<Popover.Root bind:open={colorOpen}>
			<Popover.Trigger>
				{#snippet child({ props })}
					<button {...props} type="button" class="parasol-icon-side parasol-focus" aria-label="Color" data-testid="{testid}-color" {@attach shellTooltip('Color')}>
						<span class="parasol-icon-dot" style:background={color ? `var(--parasol-hue-${color})` : 'var(--foreground)'}></span>
					</button>
				{/snippet}
			</Popover.Trigger>
			<Popover.Content align="end" class="w-auto p-2" data-testid="{testid}-colors">
				<button type="button" class="parasol-icon-default parasol-focus" aria-pressed={!color} onclick={() => chooseColor(null)} data-testid="{testid}-color-default">
					<span class="parasol-icon-dot" style:background="var(--foreground)"></span>Default
				</button>
				<HuePicker label="Icon color" value={color} onchange={(h) => chooseColor(h)} />
			</Popover.Content>
		</Popover.Root>
	{/if}
	{#if backgrounds && s.id === EMOJI_SOURCE}
		<Popover.Root bind:open={backgroundOpen}>
			<Popover.Trigger>
				{#snippet child({ props })}
					<button {...props} type="button" class="parasol-icon-side parasol-focus" aria-label="Background" data-testid="{testid}-background" {@attach shellTooltip('Background')}>
						<span class="parasol-icon-swatch" style:background={background ? `var(--parasol-hue-${background}-tint)` : undefined}></span>
					</button>
				{/snippet}
			</Popover.Trigger>
			<Popover.Content align="end" class="w-auto p-2" data-testid="{testid}-backgrounds">
				<button type="button" class="parasol-icon-default parasol-focus" aria-pressed={!background} onclick={() => chooseBackground(null)} data-testid="{testid}-background-none">
					<span class="parasol-icon-swatch"></span>None
				</button>
				<HuePicker label="Background color" value={background} onchange={(h) => chooseBackground(h)} />
			</Popover.Content>
		</Popover.Root>
	{/if}
	{#if onremove && value}
		<button type="button" class="parasol-icon-side parasol-icon-remove parasol-focus" aria-label="Remove" onclick={onremove} data-testid="{testid}-remove" {@attach shellTooltip('Remove')}>
			<ParasolIcon name="lucide:trash-2" class="parasol-icon-remove-icon size-3.5" /><span class="parasol-icon-remove-text">Remove</span>
		</button>
	{/if}
{/snippet}

{#snippet uploadFooter()}
	<!-- The image in use, when it's one of yours: Remove has something to remove. -->
	{#if value?.type === 'picture'}
		<div class="parasol-icon-now" data-testid="{testid}-current">
			<Icon {value} size="1.5rem" /><span class="min-w-0 truncate">{iconLabel(value)}</span>
			{#if onremove}<Button variant="ghost" size="sm" class="ml-auto" onclick={onremove}>Remove</Button>{/if}
		</div>
	{/if}
{/snippet}

<style>
	.parasol-icon-side {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		gap: var(--parasol-space-1-5);
		min-width: 2rem;
		height: 2rem;
		padding: 0 var(--parasol-space-2);
		border: 1px solid var(--border-subtle);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
		cursor: pointer;
		&[aria-expanded='true'] {
			border-color: var(--input-hover);
			background: var(--parasol-tint-hover);
			color: var(--foreground);
		}
		@media (hover: hover) {
			&:hover {
				border-color: var(--input-hover);
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
	}
	/* Remove says its name where there's room; in a narrow picker, the icon and a tooltip. */
	:global(.parasol-icon-remove-icon) {
		display: none;
	}
	@container (width < 22rem) {
		.parasol-icon-remove-text {
			display: none;
		}
		.parasol-icon-remove :global(.parasol-icon-remove-icon) {
			display: block;
		}
	}
	.parasol-icon-dot {
		width: 0.875rem;
		height: 0.875rem;
		border-radius: var(--parasol-radius-full);
	}
	/* An emoji's background: a small tile of its tint, or an empty one for None. */
	.parasol-icon-swatch {
		width: 0.875rem;
		height: 0.875rem;
		border-radius: var(--parasol-radius-4);
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.parasol-icon-default {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		width: 100%;
		height: var(--parasol-control-h-sm);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-label);
		&:hover,
		&[aria-pressed='true'] {
			background: var(--parasol-tint-hover);
		}
	}
	.parasol-icon-now {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		font-size: var(--parasol-type-label);
	}
</style>
