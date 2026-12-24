<!--
  An app's look (createLook) as rows of settings, on top of whichever theme is shown: a preset, then
  the layout, tones, pattern, shadow, edges, backdrop, panels and grain, and Reset look. Each theme
  caps what it can keep readable (a tone it can't hold is off, a backdrop stops at its strongest),
  and High contrast themes keep their own colours, so only the layout settings show there. Rows are
  SettingRows: a Select or a Switch each (rules 65, 83).

  `size="sm"` is for a narrow panel beside the app (ThemePicker's Look page, where each change shows
  on the app at once): the rows alone, with no notes or descriptions; a choice a theme can't hold
  is still off in its list.
  AppearanceSettings puts the roomy size on a Settings page. `descriptions={false}` keeps the
  roomy rows but leaves out their descriptions and the note above them; a row that's off (Sidebar
  under Floating, Strength in a theme that can't show it) and the High contrast note still say why.

    <LookSettings {theme} {look} size="sm" />
-->
<script lang="ts">
	import * as Select from '../select'
	import { Switch } from '../switch'
	import { Button } from '../button'
	import { LookTile } from '../look-tile'
	import { TilePicker } from '../tile-picker'
	import SettingRow from '../../desktop/SettingRow.svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import type { ThemeState } from '../../theme.svelte'
	import { LOOK_LEVELS, LOOK_PRESETS, lookColours, matchingPreset, presetLook, shownStrength, sidebarFills, strengthCap, toneAvailable, type Effect, type Look, type LookState } from '../../look.svelte'
	import type { Tone } from '../../look-contrast'

	let { theme, look, size = 'md', descriptions = true }: {
		/** The app's theme (createTheme); the rows show the look in its colors. */
		theme: ThemeState
		/** The app's look (createLook) that the rows read and set. */
		look: LookState
		/** `sm` for a narrow panel: the rows without their descriptions. Default: 'md'. */
		size?: 'md' | 'sm'
		/** The rows' descriptions on a page. `false` leaves them out; a row that's off still says why. Default: true. */
		descriptions?: boolean
	} = $props()

	type Opt = { value: string; label: string; disabled?: boolean }
	type Level = Exclude<keyof Look, 'grain'>
	const opts = (k: Level): Opt[] => LOOK_LEVELS[k].map(([value, label]) => ({ value, label }))
	const brief = $derived(size === 'sm')
	/** The rows without their lines: a narrow panel, or a page that asked for none. */
	const quiet = $derived(brief || !descriptions)
	/**
	 * The row's description: on a page only. A narrow panel shows the rows alone (off choices stay
	 * off); a page without descriptions keeps only `why`, the part that says a choice is off.
	 */
	const say = (always: string, why = '') => (brief ? undefined : (descriptions ? always + why : why).trim() || undefined)

	const shown = $derived(look.theme ?? theme.shown)
	const colours = $derived(lookColours(shown))
	const tones = (k: 'windowTone' | 'sidebarTone' | 'mainTone') =>
		opts(k).map((o) => (o.value === 'theme' || o.value === 'window' || toneAvailable(o.value as Tone, shown) ? o : { ...o, disabled: true }))
	// Floating and Inset put the sidebar on the window: a filled sidebar beside the card reads as a
	// seam, so Window is its only choice there and the row says so rather than offering a dropdown.
	const sidebarFilled = $derived(sidebarFills(look.current.layout))
	const toneOff = (k: 'windowTone' | 'sidebarTone' | 'mainTone') => (tones(k).some((o) => o.disabled) ? ' Tones this theme can’t keep readable are off.' : '')

	// A pattern (Dither or Icons) is one choice, then where it goes, as Panels and See-through on are.
	const PATTERN: Opt[] = [
		{ value: 'none', label: 'None' },
		{ value: 'dither', label: 'Dither' },
		{ value: 'icons', label: 'Icons' },
	]
	const PATTERN_ON: Opt[] = [
		{ value: 'sidebar', label: 'Sidebar' },
		{ value: 'window', label: 'Window' },
		{ value: 'both', label: 'Both' },
	]
	const pattern = $derived<Effect>(look.current.sidebarEffect !== 'none' ? look.current.sidebarEffect : look.current.windowEffect)
	const patternOn = $derived(look.current.windowEffect !== 'none' ? (look.current.sidebarEffect !== 'none' ? 'both' : 'window') : 'sidebar')
	const setPattern = (kind: Effect, on: string) =>
		look.set({
			windowEffect: kind !== 'none' && (on === 'window' || on === 'both') ? kind : 'none',
			sidebarEffect: kind !== 'none' && (on === 'sidebar' || on === 'both') ? kind : 'none',
		})

	const ORDER = LOOK_LEVELS.strength.map(([s]) => s as string)
	const cap = $derived(strengthCap(look.current, shown))
	const strengths = $derived(opts('strength').map((o) => (cap === 'none' || ORDER.indexOf(o.value) > ORDER.indexOf(cap) ? { ...o, disabled: true } : o)))
	const strength = $derived(shownStrength(look.current, shown) ?? look.current.strength)
	const backdropOn = $derived(look.current.backdrop !== 'none' || look.current.windowEffect !== 'none' || look.current.sidebarEffect !== 'none')
	const strengthWhy = $derived(
		cap === 'none'
			? 'This theme can’t show a backdrop or pattern with these panels and tones: text would lose contrast.'
			: cap !== 'bold'
				? ` Stronger than ${LOOK_LEVELS.strength.find(([s]) => s === cap)?.[1]} is off in this theme, so text keeps its contrast.`
				: '',
	)
	const sidebarWhy = 'With Floating or Inset the sidebar sits on the window. Pick Flush to give it a fill.'

	const preset = $derived(matchingPreset(look.current))
	const presetGroups = [{ id: 'presets', items: LOOK_PRESETS }]
</script>

{#snippet choice(label: string, description: string | undefined, value: string, options: Opt[], onchange: (v: string) => void)}
	<SettingRow {label} {description} {size}>
		<Select.Root type="single" {value} onValueChange={(v) => v && onchange(v)}>
			<Select.Trigger size="sm" aria-label={label}>{options.find((o) => o.value === value)?.label}</Select.Trigger>
			<Select.Content align="end">
				{#each options as o (o.value)}<Select.Item value={o.value} label={o.label} disabled={o.disabled} />{/each}
			</Select.Content>
		</Select.Root>
	</SettingRow>
{/snippet}

<div class="parasol-look-settings" data-size={size}>
	{#if brief}
		<!-- A narrow panel shows the rows alone. -->
	{:else if !colours}
		<p class="parasol-look-note">High contrast themes keep their own colors, so tones, patterns, backdrop and see-through panels are off here.</p>
	{:else if !quiet}
		<p class="parasol-look-note">The look applies to every theme. A theme that can’t keep text readable with a setting turns that setting down.</p>
	{/if}
	<SettingRow label="Preset" description={say('A starting point. Change any setting below and it becomes Custom.')} {size}>
		<TilePicker label="Preset" noun={['preset', 'presets']} noneLabel="Custom" groups={presetGroups} value={preset?.id ?? null} key={(p) => p.id} name={(p) => p.name} note={(p) => p.note} onpick={(p) => look.set(presetLook(p))}>
			{#snippet preview(p)}<LookTile look={presetLook(p)} theme={shown} />{/snippet}
		</TilePicker>
	</SettingRow>
	{@render choice('Layout', say('Flush panes meet at a line. Floating makes the main area a card with a gap all round; Inset leaves a gap at the top and start; Islands makes the sidebar, the main area and an open page each a card on a darker frame.'), look.current.layout, opts('layout'), (v) => look.set({ layout: v as Look['layout'] }))}
	{#if colours}
		{@render choice('Window', say('The color behind the panes.', toneOff('windowTone')), look.current.windowTone, tones('windowTone'), (v) => look.set({ windowTone: v as Look['windowTone'] }))}
		{#if sidebarFilled}
			{@render choice('Sidebar', say('The sidebar’s fill. Window drops it, so the sidebar sits on the window.', toneOff('sidebarTone')), look.current.sidebarTone, tones('sidebarTone'), (v) => look.set({ sidebarTone: v as Look['sidebarTone'] }))}
		{:else}
			<SettingRow label="Sidebar" description={brief ? undefined : sidebarWhy} {size}>
				<span class="parasol-look-off" {@attach shellTooltip(brief ? sidebarWhy : undefined)}>Window</span>
			</SettingRow>
		{/if}
		{@render choice('Main area', say('The main area is always solid, for reading.', toneOff('mainTone')), look.current.mainTone, tones('mainTone'), (v) => look.set({ mainTone: v as Look['mainTone'] }))}
		{@render choice('Pattern', say('A band rising from the bottom of the sidebar or the window: Dither’s dots, or small icons dissolved the same way.'), pattern, PATTERN, (v) => setPattern(v as Effect, patternOn))}
		{#if pattern !== 'none'}
			{@render choice('Pattern on', say('Which surfaces the pattern rises up.'), patternOn, PATTERN_ON, (v) => setPattern(pattern, v))}
		{/if}
	{/if}
	{#if look.current.layout !== 'flush'}
		{@render choice('Shadow', say('The shadow under the main area’s card.'), look.current.shadow, opts('shadow'), (v) => look.set({ shadow: v as Look['shadow'] }))}
		{@render choice('Edges', say('The card’s edge: a hairline, a lit top edge, or a rim in the theme’s colors.'), look.current.edges, opts('edges'), (v) => look.set({ edges: v as Look['edges'] }))}
	{/if}
	{#if colours}
		{@render choice('Backdrop', say('A gradient on the window from the theme’s accent and colors.'), look.current.backdrop, opts('backdrop'), (v) => look.set({ backdrop: v as Look['backdrop'] }))}
		{#if backdropOn}
			{#if cap === 'none'}
				<SettingRow label="Strength" description={brief ? undefined : strengthWhy} {size}><span class="parasol-look-off">Off</span></SettingRow>
			{:else}
				{@render choice('Strength', say('How strong the backdrop and pattern are.', strengthWhy), strength, strengths, (v) => look.set({ strength: v as Look['strength'] }))}
			{/if}
		{/if}
		{@render choice('Panels', say('Solid, or panels that let the window through: Tint, Glass (blurred) or Frost (more blur).'), look.current.panels, opts('panels'), (v) => look.set({ panels: v as Look['panels'] }))}
		{#if look.current.panels !== 'solid'}
			{@render choice('See-through on', say('Which panels let the window through. The main area stays solid.'), look.current.panelsOn, opts('panelsOn'), (v) => look.set({ panelsOn: v as Look['panelsOn'] }))}
		{/if}
	{/if}
	<SettingRow label="Grain" description={say('A fine film grain over the window.')} {size}>
		<Switch checked={look.current.grain} onCheckedChange={(v) => look.set({ grain: v })} aria-label="Grain" />
	</SettingRow>
	<div class="parasol-look-reset">
		<Button size="sm" variant="secondary" disabled={look.isDefault} onclick={() => look.reset()}>Reset look</Button>
	</div>
</div>

<style>
	/* No gap: each SettingRow carries the room between settings (and its ring's) in its padding. */
	.parasol-look-settings {
		display: flex;
		flex-direction: column;
	}
	.parasol-look-note {
		margin: 0 0 var(--parasol-space-1);
		font-size: var(--parasol-type-label);
		color: var(--muted-foreground);
	}
	.parasol-look-off {
		color: var(--muted-foreground);
	}
	.parasol-look-reset {
		display: flex;
		justify-content: flex-end;
		margin-top: var(--parasol-space-2);
	}
</style>
