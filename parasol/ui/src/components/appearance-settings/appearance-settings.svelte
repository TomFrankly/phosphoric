<!--
  An app's Appearance page: the theme, then the app's look (createLook) on top of it. The look is
  one per app and applies to whichever theme is chosen (LookSettings has its rows). For a
  SettingsDialog page.

  Pass `oncustomize` to keep the look's rows out of the dialog: the page shows the look's preset and
  a Customize… button, and the app opens ThemeMenu on its Look page beside the app, where each change
  shows as it's made (the dialog would cover it).

  Bind `collapse` (the app Sidebar's `collapse`) and a Sidebar section lets people pick what the
  sidebar collapses to: an icon rail, or hidden.

  Bind `textSize` and `reduceMotion` and an Accessibility section has their rows (macOS keeps both
  there): Text size, Default or Large, and Reduce motion. The app applies them: Large is the shell's
  `density="large"` (@parasolui/tokens' Large density), Reduce motion is `setMotion('reduced')`
  (@parasolui/ui/motion), and it remembers both.

    <AppearanceSettings {theme} {look} />
    <AppearanceSettings {theme} {look} oncustomize={() => ((settingsOpen = false), (themePage = 'look'), (themeOpen = true))} />
    <AppearanceSettings {theme} {look} bind:collapse />
    <AppearanceSettings {theme} {look} bind:textSize bind:reduceMotion />

  `descriptions={false}` leaves out the line under each row, for an app whose other settings pages
  have none. A row that's off still says why (Reduce motion while the computer's setting is on).

    <AppearanceSettings {theme} {look} descriptions={false} />
-->
<script lang="ts" module>
	/** Text size: Default, or Large (bigger text and controls, @parasolui/tokens' Large density). */
	export type TextSize = 'default' | 'large'
</script>

<script lang="ts">
	import * as Select from '../select'
	import { Button } from '../button'
	import { Switch } from '../switch'
	import ThemeMenu from '../theme-picker/theme-menu.svelte'
	import ParasolIcon from '../../icon.svelte'
	import SettingRow from '../../desktop/SettingRow.svelte'
	import { viewport } from '../../viewport.svelte'
	import type { SidebarCollapse } from '../../desktop/sidebar'
	import LookSettings from './look-settings.svelte'
	import { themeGroups, themeLabel, type ThemeChoice, type ThemeState } from '../../theme.svelte'
	import { matchingPreset, type LookState } from '../../look.svelte'
	import { revealTheme } from '../../motion/theme-reveal'
	import { osMotionReduced } from '../../motion/reduced'

	let {
		theme,
		look,
		oncustomize,
		collapse = $bindable(),
		textSize = $bindable(),
		reduceMotion = $bindable(),
		descriptions = true,
	}: {
		/** The app's theme (createTheme): the page's theme choice reads and sets it. */
		theme: ThemeState
		/** The app's look (createLook), shown on top of the theme. Left out, the page has no Look rows (a phone, where a layout has nothing to show). */
		look?: LookState
		/** Customize the look somewhere the app shows beside it (ThemeMenu's Look page). */
		oncustomize?: () => void
		/** What the app's Sidebar collapses to (its `collapse`): adds a Sidebar section to choose. */
		collapse?: SidebarCollapse
		/** The app's text size: adds a Text size row (Accessibility). */
		textSize?: TextSize
		/** Whether the app turns its animations off: adds a Reduce motion row (Accessibility). */
		reduceMotion?: boolean
		/** Each row's line under it. `false` leaves them out, but a row that's off still says why. Default: true. */
		descriptions?: boolean
	} = $props()
	/** A row's description, unless they're off. */
	const say = (text: string) => (descriptions ? text : undefined)
	// The computer's Reduce motion setting, kept current: while it's on, the app's switch reads on and
	// can't be turned off, with the line that says why (as macOS greys a forced setting).
	let systemReduces = $state(osMotionReduced())
	$effect(() => {
		let query: MediaQueryList | undefined
		try {
			query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
		} catch {
			return
		}
		if (!query) return
		const sync = () => (systemReduces = query.matches)
		sync()
		query.addEventListener?.('change', sync)
		return () => query.removeEventListener?.('change', sync)
	})
	const TEXT_SIZES: { value: TextSize; label: string }[] = [
		{ value: 'default', label: 'Default' },
		{ value: 'large', label: 'Large' },
	]
	const COLLAPSE: { value: SidebarCollapse; label: string }[] = [
		{ value: 'rail', label: 'Icon rail' },
		{ value: 'hidden', label: 'Hidden' },
	]

	const preset = $derived(look && matchingPreset(look.current))
	let trigger = $state<HTMLElement | null>(null)
	/** A new theme crossfades in (flourish 39, `revealTheme`). */
	function setTheme(v: string) {
		if (!v || v === theme.choice) return
		void revealTheme(() => theme.set(v as ThemeChoice), { from: trigger })
	}
	const THEME_CHOICES: { id: string; label?: string; choices: ThemeChoice[] }[] = [{ id: 'system', choices: ['system'] }, ...themeGroups.map((g) => ({ id: g.id, label: g.label, choices: g.themes as ThemeChoice[] }))]
</script>

<!-- A section of one row named like the row has no heading: "Theme" over "Theme" said it twice. -->
<section class="parasol-appearance" aria-label="Theme">
	<SettingRow label="Theme" description={say(`System follows your ${viewport.phone ? 'phone' : 'computer'}’s light or dark mode.`)}>
		{#if viewport.phone}
			<!-- The Theme page itself, over Settings: Back comes back here. -->
			<ThemeMenu {theme}>
				{#snippet trigger(props)}<Button {...props} variant="outline" size="sm" aria-label="Theme: {themeLabel(theme.choice)}" data-testid="appearance-theme">{themeLabel(theme.choice)}<ParasolIcon name="lucide:chevron-right" class="size-4 text-muted-foreground" /></Button>{/snippet}
			</ThemeMenu>
		{:else}
			<Select.Root type="single" value={theme.choice} onValueChange={setTheme}>
				<Select.Trigger size="sm" aria-label="Theme" bind:ref={trigger}>{themeLabel(theme.choice)}</Select.Trigger>
				<Select.Content align="end">
					{#each THEME_CHOICES as g (g.id)}
						<Select.Group>
							{#if g.label}<Select.GroupHeading>{g.label}</Select.GroupHeading>{/if}
							{#each g.choices as c (c)}<Select.Item value={c} label={themeLabel(c)} />{/each}
						</Select.Group>
					{/each}
				</Select.Content>
			</Select.Root>
		{/if}
	</SettingRow>
</section>

{#if look}
	<section class="parasol-appearance" aria-label={oncustomize ? 'Look' : undefined} aria-labelledby={oncustomize ? undefined : 'parasol-appearance-look'}>
		{#if !oncustomize}<h2 class="parasol-appearance-heading" id="parasol-appearance-look">Look</h2>{/if}
		{#if oncustomize}
			<SettingRow label="Look" description={say("Layout, tones, backdrop, glass and grain, on top of the theme. Customize it beside the app, so each change shows as you make it.")}>
				<span class="parasol-appearance-value">{preset?.name ?? 'Custom'}</span>
				<Button size="sm" variant="secondary" onclick={oncustomize} data-testid="appearance-customize">Customize…</Button>
			</SettingRow>
		{:else}
			<LookSettings {theme} {look} {descriptions} />
		{/if}
	</section>
{/if}

{#if collapse}
	<section class="parasol-appearance" aria-labelledby="parasol-appearance-sidebar">
		<h2 class="parasol-appearance-heading" id="parasol-appearance-sidebar">Sidebar</h2>
		<SettingRow label="Collapse to" description={say("What the sidebar’s button does: shrink it to its icons, or hide it, with a button at the start of the page’s header to bring it back.")}>
			<Select.Root type="single" value={collapse} onValueChange={(v) => v && (collapse = v as SidebarCollapse)}>
				<Select.Trigger size="sm" aria-label="Collapse sidebar to">{COLLAPSE.find((o) => o.value === collapse)?.label}</Select.Trigger>
				<Select.Content align="end">
					{#each COLLAPSE as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
	</section>
{/if}

{#if textSize !== undefined || reduceMotion !== undefined}
	<section class="parasol-appearance" aria-labelledby="parasol-appearance-access">
		<h2 class="parasol-appearance-heading" id="parasol-appearance-access">Accessibility</h2>
		{#if textSize !== undefined}
			<SettingRow label="Text size" description={say("Large makes text and controls bigger everywhere in the app.")}>
				<Select.Root type="single" value={textSize} onValueChange={(v) => v && (textSize = v as TextSize)}>
					<Select.Trigger size="sm" aria-label="Text size" data-testid="appearance-text-size">{TEXT_SIZES.find((o) => o.value === textSize)?.label}</Select.Trigger>
					<Select.Content align="end">
						{#each TEXT_SIZES as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
					</Select.Content>
				</Select.Root>
			</SettingRow>
		{/if}
		{#if reduceMotion !== undefined}
			<SettingRow label="Reduce motion" description={say("Turns off animations. Your computer’s Reduce motion setting does too.")} disabled={systemReduces} reason="On because your system reduces motion">
				<Switch checked={reduceMotion || systemReduces} disabled={systemReduces} onCheckedChange={(v) => (reduceMotion = v)} aria-label="Reduce motion" data-testid="appearance-reduce-motion" />
			</SettingRow>
		{/if}
	</section>
{/if}

<style>
	/* No gap: each SettingRow carries the room between settings in its padding, so rows with no
	   heading between them sit as one evenly spaced list; a heading starts a new group. */
	.parasol-appearance {
		display: flex;
		flex-direction: column;
	}
	.parasol-appearance + .parasol-appearance:has(> .parasol-appearance-heading) {
		margin-top: var(--parasol-settings-section-gap);
	}
	.parasol-appearance-heading {
		margin: 0;
		font-size: var(--parasol-type-caption);
		font-weight: var(--parasol-font-weight-semibold);
		color: var(--subtle-foreground);
	}
	.parasol-appearance-value {
		margin-inline-end: var(--parasol-space-2);
		color: var(--muted-foreground);
	}
</style>
