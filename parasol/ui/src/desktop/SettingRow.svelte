<!--
  One setting: its name at the start, its control at the end, one row tall, with the name tied to
  the control. A `description` sits under the name in muted text and wraps beside the control, which
  stays centered on the name and description together (Notion's and macOS's settings), so a long
  one takes another line rather than squeezing the control. Only when the row is too narrow for
  the text's least width beside the control does the control move under them. A page lists
  SettingRows under a PageHeader or in
  SettingsDialog; a dropdown (Select) picks from options and a Switch turns a thing on or off.
  Never a segmented switcher: those switch views in place (design rules 65, 83). A control that
  needs more than a row is a section of its own.

    <SettingRow label="Theme" description="Applies to the whole app."><Select.Root …><Select.Trigger size="sm" …/>…</Select.Root></SettingRow>

  `description`: muted text under the name, linked to the row for screen readers.
  `size="sm"`: a tighter row for a narrow panel of settings (a view's settings beside it), where a
  page's roomy rows would spread a few settings down the whole panel.
  In a Popover the rows are 32px apart whatever the size, as a menu's are.

  `disabled` greys the row and its control can't be used (it takes no hover); `reason` says why, on
  the line under it, in place of the description, and is read with the row (aria-describedby).
  `sub` is a setting that depends on the one above it: indented under it, and given `disabled`
  while that one is off. `badge` is a short tag after the name ("New", "Beta"). `info` sits right
  after the name too: an info button whose tooltip says more, for text that would crowd the row.

    <SettingRow label="Sync" ><Switch bind:checked={sync} /></SettingRow>
    <SettingRow label="Sync over cellular" sub disabled={!sync}><Switch bind:checked={cellular} /></SettingRow>
    <SettingRow label="Reduce motion" disabled reason="On because your system reduces motion">…</SettingRow>
    <SettingRow label="Double opt-in">{#snippet info()}<Button size="icon-xs" variant="ghost" aria-label="About double opt-in" {@attach shellTooltip(WHY)}><ParasolIcon name="lucide:info" /></Button>{/snippet}<Switch … /></SettingRow>

  The row itself takes focus (tabindex -1) and lights up under the keyboard: put `settingRows()`
  (setting-keys.ts) on the element that holds a page's rows, and ↑ ↓ move between the settings and
  ↵ works the one you're on. SettingsDialog's pages and ThemePicker's Look page have it.

  `scrub` makes the name a handle for a number setting, as in design apps: drag it left and right
  to change the number (Shift for round values, Cmd/Ctrl for fine), double-click it for `reset`
  (the kit's `scrub()`, the same drag as NumberField's unit). `changed` marks a setting that
  differs from where it started (a property panel's overridden value): a dot before the name and
  the name in medium weight.

    <SettingRow label="Size" size="sm" scrub={{ get: () => size, set: (v) => (size = v), min: 1, max: 200, reset: 16 }} changed={size !== 16}>
      <NumberField bind:value={size} min={1} max={200} unit="px" label="Size" reset={16} />
    </SettingRow>
-->
<script lang="ts">
	import { untrack, type Snippet } from 'svelte'
	import { Badge } from '../components/badge'
	import { scrub as scrubber, type ScrubOptions } from '../scrub'

	let {
		label,
		description,
		size = 'md',
		disabled = false,
		reason,
		sub = false,
		badge,
		scrub,
		changed = false,
		info,
		children,
	}: {
		/** The setting's name, at the row's start, tied to its control. */
		label: string
		/** Muted text under the name, beside the control (it wraps first), read with the row by a screen reader. */
		description?: string
		/** 'sm': a tighter row, for a side panel's settings. */
		size?: 'md' | 'sm'
		/** Grayed, and its control can't be used. */
		disabled?: boolean
		/** Why it's disabled: the line under the row while it is, in place of the description. */
		reason?: string
		/** Depends on the setting above: indented under it. */
		sub?: boolean
		/** A short tag after the name ("New", "Beta"). */
		badge?: string
		/** Drag the name to change the setting's number; double-click it for `reset`. */
		scrub?: ScrubOptions
		/** Differs from where it started: a dot before the name. */
		changed?: boolean
		/** Right after the name: an info button with a tooltip that says more. It stays usable while the row is disabled. */
		info?: Snippet
		/** The control, at the row's end: a Select, a Switch. */
		children: Snippet
	} = $props()
	const id = `parasol-setting-${Math.random().toString(36).slice(2, 8)}`
	const note = $derived(disabled && reason ? reason : description)
	// One drag handle for the row's life, reading the options as they are now: a new options object
	// each time the value changes mustn't end a drag partway.
	const now = () => scrub as ScrubOptions
	const drag = scrubber({
		get: () => now().get(),
		set: (v) => now().set(v),
		get min() { return now().min },
		get max() { return now().max },
		get step() { return now().step },
		get fine() { return now().fine },
		get perPx() { return now().perPx },
		get log() { return now().log },
		get reset() { return now().reset },
		get disabled() { return disabled || now().disabled },
	})
	// Untracked: the attachment's effect would otherwise follow the options it reads as it attaches
	// and start over (ending the drag) each time they change.
	const dragName = (node: HTMLElement) => untrack(() => drag(node))
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="parasol-setting" data-size={size} data-disabled={disabled || undefined} data-sub={sub || undefined} data-changed={changed || undefined} role="group" tabindex="-1" aria-labelledby={id} aria-describedby={note ? `${id}-d` : undefined} aria-disabled={disabled || undefined}>
	<div class="parasol-setting-text">
		<span class="parasol-setting-label"><span {id} class="parasol-setting-name" data-scrub={scrub ? '' : undefined} {@attach scrub ? dragName : undefined}>{label}</span>{#if badge}<Badge variant="secondary" class="parasol-setting-badge">{badge}</Badge>{/if}{#if info}<span class="parasol-setting-info">{@render info()}</span>{/if}</span>
		{#if note}<p class="parasol-setting-description" id="{id}-d" data-reason={disabled && reason ? '' : undefined}>{note}</p>{/if}
	</div>
	<div class="parasol-setting-control" inert={disabled || undefined}>{@render children()}</div>
</div>

<style>
	/* The row reaches a little past its text on every side, so the keyboard's ring has the same room
	   all round (never on the description's last line), and that room is also the space between two
	   settings: a column of rows needs no gap of its own, as in Notion's and macOS's settings. The
	   padding is always there, so nothing moves when the ring comes. */
	.parasol-setting {
		box-sizing: border-box;
		margin-inline: calc(var(--parasol-space-2) * -1);
		padding: var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		column-gap: var(--parasol-gap);
		row-gap: var(--parasol-space-1);
		min-height: calc(var(--parasol-control-h-md) + var(--parasol-inset));
	}
	/* A small control with room above and below it, so a column of rows doesn't read as cramped. */
	.parasol-setting[data-size='sm'] {
		min-height: var(--parasol-space-10);
		padding-block: var(--parasol-space-1);
	}
	/* In a popover (a View options panel on a button) the settings sit at a menu's pitch, 32px, as
	   Notion's and macOS's popover toggles do: a page's roomy rows would make a three-switch popover
	   twice as tall as it needs to be. A row with a description still grows to fit it. */
	:global([data-slot='popover-content']) .parasol-setting {
		min-height: var(--parasol-space-8);
		padding-block: var(--parasol-space-1);
	}
	/* A page just opened focuses its row quietly (data-quiet-focus): no fill or ring until a key. */
	.parasol-setting:focus-visible:not([data-quiet-focus]) {
		background: var(--parasol-tint-hover);
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset-inset);
	}
	/* At least 8em beside the control, so 200% text (flourish 45) drops the control under it. */
	.parasol-setting-text {
		flex: 1 1 8em;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
	}
	.parasol-setting-label {
		min-width: 0;
		overflow-wrap: anywhere;
		color: var(--foreground);
	}
	/* Every name on a page in the one weight, with a description under it or not (a row without one
	   read as a lesser setting beside one with). A side panel's tight rows stay regular, so Changed's
	   medium weight still stands out there. */
	.parasol-setting:not([data-size='sm']) .parasol-setting-label {
		font-weight: 500;
	}
	.parasol-setting-control {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		margin-inline-start: auto;
		max-width: 100%;
	}
	/* A setting that depends on the one above sits under its name. */
	.parasol-setting[data-sub] {
		margin-inline-start: calc(var(--parasol-space-6) - var(--parasol-space-2));
	}
	/* A name you drag: no text selection under the drag. */
	.parasol-setting-name[data-scrub] {
		user-select: none;
	}
	/* Changed from where it started: a dot in the room before the name, as design apps mark an
	   overridden property, and the name in medium weight. */
	.parasol-setting[data-changed] .parasol-setting-name {
		position: relative;
		font-weight: 500;
	}
	.parasol-setting[data-changed] .parasol-setting-name::before {
		content: '';
		position: absolute;
		inset-inline-start: calc(var(--parasol-space-1) * -1.5);
		top: 50%;
		width: 4px;
		height: 4px;
		margin-top: -2px;
		border-radius: 50%;
		background: var(--primary);
	}
	.parasol-setting[data-disabled] .parasol-setting-label {
		color: var(--muted-foreground);
	}
	/* Greyed and out of reach: no hover, no press (inert keeps the keyboard out too). */
	.parasol-setting[data-disabled] .parasol-setting-control {
		opacity: 0.5;
		pointer-events: none;
	}
	.parasol-setting-info {
		display: inline-flex;
		align-items: center;
		margin-inline-start: var(--parasol-space-1);
		vertical-align: middle;
		/* An icon button no taller than the name's line, so the row keeps its height. */
		margin-block: calc(var(--parasol-space-1) * -1);
		color: var(--muted-foreground);
	}
	:global(.parasol-setting-badge) {
		margin-inline-start: var(--parasol-space-2);
		vertical-align: middle;
	}
	/* A description stops well short of the control (Notion's Preferences): never past three
	   quarters of its column or a comfortable line, and its last line is never one word. */
	.parasol-setting-description {
		max-width: min(32rem, 75%);
		margin: 0;
		font-size: var(--parasol-type-label);
		line-height: 1.45;
		color: var(--muted-foreground);
		text-wrap: pretty;
	}
	/* On a phone the name and its control share a line and the description runs under both, as iOS's
	   settings do: beside a wide control it had room for three words a line. */
	@media (max-width: 719.98px) {
		.parasol-setting {
			row-gap: var(--parasol-space-2-5);
		}
		.parasol-setting-text {
			display: contents;
		}
		.parasol-setting-label {
			flex: 1 1 8em;
		}
		/* A field takes the room its name leaves, so it stays on the name's line however wide the phone is. */
		.parasol-setting:has(> .parasol-setting-control > :global([data-slot='input'])) {
			.parasol-setting-label {
				flex: 0 1 auto;
			}
			.parasol-setting-control {
				flex: 1 1 0;
				min-width: 0;
			}
		}
		.parasol-setting-description {
			order: 1;
			flex: 1 0 100%;
			max-width: none;
		}
	}
</style>
