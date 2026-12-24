<!--
  A theme in its own colours, small: a card with two lines of text and a button, painted with the
  theme's class (`ui-lab-<id>`; light's is light-mode), so it shows the theme whatever the window
  is in. System is Light on the left half and Dark on the right. ThemePicker's cards and the
  command palette's Set theme… page (`themeCard`, a gallery page's `card`) both draw it.

    <ThemeSwatch id="sepia" />
-->
<script lang="ts" module>
	import type { Item } from '../../actions'
	import type { ThemeChoice } from '../../theme.svelte'
	import ThemeSwatchSelf from './theme-swatch.svelte'
	/** A gallery page's card for a theme row (its id is the theme): CommandPalette's `card`. */
	export { themeCard }
</script>

<script lang="ts">
	import { baseThemes, themeInfo, type Theme } from '@parasolui/tokens/themes'

	import { loadThemeSheet, themeSheetLoaded } from '../../theme-sheets'

	let {
		id,
	}: {
		/** The theme to paint: a theme's id, or 'system' (Light and Dark side by side). */
		id: ThemeChoice
	} = $props()

	let card = $state<HTMLElement>()
	/** Each theme's file: true once loaded, false when it failed (the card shows the theme's Light or Dark). */
	const loaded = $state<Record<string, boolean>>({})

	// An app that loads only the theme on screen (theme-sheets.ts) loads this one's file for its preview, once the card
	// scrolls into view: opening a picker fetches the cards it shows, not every theme's.
	$effect(() => {
		const wanted = (id === 'system' ? [] : [id]).filter((t) => !themeSheetLoaded(t))
		if (!card || !wanted.length) return
		const load = () => {
			for (const t of wanted) void loadThemeSheet(t).then((ok) => (loaded[t] = ok))
		}
		if (typeof IntersectionObserver === 'undefined') return load()
		const seen = new IntersectionObserver((entries) => {
			if (!entries.some((e) => e.isIntersecting)) return
			seen.disconnect()
			load()
		})
		seen.observe(card)
		return () => seen.disconnect()
	})

	const base = new Set<string>(baseThemes)
	/**
	 * A theme's colours on one element: Parasol UI scopes each theme to a class (light's is light-mode). Until its file
	 * is in, or if it failed, Light or Dark (by the theme's mode) stands in.
	 */
	const previewClass = (t: Theme) => {
		if (t === 'light') return 'light-mode'
		if (base.has(t) || (loaded[t] ?? themeSheetLoaded(t))) return `ui-lab-${t}`
		// Dark's own scope: `.dark-mode` sets Dark's tokens only on <html>.
		return themeInfo[t].scheme === 'dark' ? 'ui-lab-dark' : 'light-mode'
	}
</script>

{#snippet surface()}
	<span class="flex flex-col gap-1 rounded-sm bg-card px-2 py-1.5">
		<span class="block h-1 w-full rounded-full bg-foreground"></span>
		<span class="block h-1 w-3/5 rounded-full bg-muted-foreground"></span>
		<span class="mt-1 block h-2 w-2/5 rounded-sm bg-primary"></span>
	</span>
{/snippet}

{#snippet themeCard(item: Item)}
	<ThemeSwatchSelf id={item.id as ThemeChoice} />
{/snippet}

{#if id === 'system'}
	<span class="relative block overflow-hidden rounded-md ring-1 ring-foreground/10 ring-inset">
		<span class="{previewClass('light')} block bg-background p-1.5">{@render surface()}</span>
		<span class="{previewClass('dark')} absolute inset-0 block bg-background p-1.5 [clip-path:inset(0_0_0_50%)]">{@render surface()}</span>
	</span>
{:else}
	<span bind:this={card} class="{previewClass(id)} block rounded-md bg-background p-1.5 ring-1 ring-foreground/10 ring-inset">{@render surface()}</span>
{/if}
