<!--
  The Teleprompter's settings, in a drawer that slides up from the bottom of the Teleprompter (its
  toolbar's Settings button): every one of TeleprompterSettings, changed while it
  plays. The controls draw in place (sliders, segmented controls, swatches and switches, no
  popovers), so they stay inside the Teleprompter's focus. The drawer wears the Dark theme
  (`ui-lab-dark`) over the black whatever the app's theme.

    <TeleprompterDrawer bind:settings open={drawer} onclose={() => (drawer = false)} />
-->
<script lang="ts">
	import { Slider } from '../slider'
	import { Switch } from '../switch'
	import { Button } from '../button'
	import ParasolIcon from '../../icon.svelte'
	import SegmentedControl from '../../desktop/SegmentedControl.svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import {
		MODES,
		READING_LINE_RANGE,
		SIZE_RANGE,
		SPACING_RANGE,
		SPEED_RANGE,
		SPLITS,
		TELEPROMPTER_COLORS,
		TELEPROMPTER_DEFAULTS,
		WIDTH_RANGE,
		dimLabel,
		spacingLabel,
		teleprompterSettings,
		type TeleprompterMode,
		type TeleprompterSettings,
		type TeleprompterSplit,
	} from './teleprompter'

	let {
		settings = $bindable(),
		open,
		lineHeight,
		onclose,
		id,
	}: {
		settings: TeleprompterSettings
		/** Shown (it slides up). */
		open: boolean
		/** A line's height in px now: Default spacing is half of it. */
		lineHeight: number
		onclose: () => void
		/** The drawer's id, for its button's aria-controls. */
		id: string
	} = $props()

	const s = $derived(teleprompterSettings(settings))
	const set = (change: Partial<TeleprompterSettings>) => (settings = { ...s, ...change })
	const changed = $derived(JSON.stringify(s) !== JSON.stringify(teleprompterSettings(TELEPROMPTER_DEFAULTS)))
	const half = $derived(Math.round(lineHeight / 2))
	/**
	 * A slider's change, unless it's only the slider snapping what it was given to its step (it
	 * reports that as it draws): Reading Line's third, Default spacing's half a line stay as they are.
	 */
	const slid = (now: number, step: number, change: (v: number) => void) => (v: number) => {
		if (Math.abs(v - now) >= step / 2) change(v)
	}
</script>

<section {id} class="tp-drawer ui-lab-dark" class:open aria-label="Teleprompter settings" inert={!open} data-testid="teleprompter-drawer">
	<header class="tp-drawer-head">
		<h2>Settings</h2>
		<Button variant="ghost" size="sm" disabled={!changed} onclick={() => (settings = { ...TELEPROMPTER_DEFAULTS })} data-testid="teleprompter-reset">Reset</Button>
		<Button variant="ghost" size="icon-sm" aria-label="Close settings" onclick={onclose} {@attach shellTooltip({ text: 'Close settings', keys: 'Esc' })}>
			<ParasolIcon name="lucide:x" />
		</Button>
	</header>
	<div class="tp-drawer-grid">
		<div class="tp-field">
			<span class="tp-label">Scrolling</span>
			<SegmentedControl label="Scrolling" value={s.mode} onchange={(v: TeleprompterMode) => set({ mode: v })} options={MODES.map((m) => ({ value: m.value, label: m.label, title: m.description }))} />
		</div>
		<div class="tp-field">
			<span class="tp-label">Split by</span>
			<SegmentedControl label="Split by" value={s.split} onchange={(v: TeleprompterSplit) => set({ split: v })} options={SPLITS.map((o) => ({ value: o.value, label: o.label, title: o.description }))} />
		</div>
		<div class="tp-field">
			<span class="tp-label" id="{id}-speed">Speed</span>
			<div class="tp-slide">
				<Slider type="single" value={s.speed} onValueChange={slid(s.speed, SPEED_RANGE.step, (v) => set({ speed: v }))} min={SPEED_RANGE.min} max={SPEED_RANGE.max} step={SPEED_RANGE.step} aria-labelledby="{id}-speed" aria-valuetext="{s.speed} pixels a second" data-testid="teleprompter-speed-slider" />
				<span class="tp-value">{s.speed} px/s</span>
			</div>
		</div>
		<div class="tp-field">
			<span class="tp-label" id="{id}-size">Text Size</span>
			<div class="tp-slide">
				<Slider type="single" value={s.fontSize} onValueChange={slid(s.fontSize, SIZE_RANGE.step, (v) => set({ fontSize: v }))} min={SIZE_RANGE.min} max={SIZE_RANGE.max} step={SIZE_RANGE.step} aria-labelledby="{id}-size" aria-valuetext="{s.fontSize} px" data-testid="teleprompter-size-slider" />
				<span class="tp-value">{s.fontSize} px</span>
			</div>
		</div>
		<div class="tp-field">
			<span class="tp-label" id="{id}-width">Text Width</span>
			<div class="tp-slide">
				<Slider type="single" value={s.width} onValueChange={slid(s.width, WIDTH_RANGE.step, (v) => set({ width: v }))} min={WIDTH_RANGE.min} max={WIDTH_RANGE.max} step={WIDTH_RANGE.step} aria-labelledby="{id}-width" aria-valuetext="{s.width} px" data-testid="teleprompter-width-slider" />
				<span class="tp-value">{s.width} px</span>
			</div>
		</div>
		<div class="tp-field">
			<span class="tp-label" id="{id}-line">Reading Line</span>
			<div class="tp-slide">
				<Slider type="single" value={s.readingLine} onValueChange={slid(s.readingLine, READING_LINE_RANGE.step, (v) => set({ readingLine: v }))} min={READING_LINE_RANGE.min} max={READING_LINE_RANGE.max} step={READING_LINE_RANGE.step} aria-labelledby="{id}-line" aria-valuetext="{Math.round(s.readingLine)}% down" data-testid="teleprompter-line-slider" />
				<span class="tp-value">{Math.round(s.readingLine)}%</span>
			</div>
		</div>
		<div class="tp-field">
			<span class="tp-label" id="{id}-spacing">{spacingLabel(s.split)}</span>
			<div class="tp-slide">
				<Slider type="single" value={s.spacing ?? half} onValueChange={slid(s.spacing ?? half, SPACING_RANGE.step, (v) => set({ spacing: v }))} min={SPACING_RANGE.min} max={SPACING_RANGE.max} step={SPACING_RANGE.step} aria-labelledby="{id}-spacing" aria-valuetext={s.spacing === null ? 'Default' : `${s.spacing} px`} data-testid="teleprompter-spacing-slider" />
				{#if s.spacing === null}<span class="tp-value">Default</span>{:else}<Button variant="ghost" size="xs" class="tp-value" onclick={() => set({ spacing: null })} data-testid="teleprompter-spacing-default" {@attach shellTooltip({ text: 'Back to Default (half a line)' })}>{s.spacing} px</Button>{/if}
			</div>
		</div>
		<div class="tp-field tp-wide">
			<span class="tp-label" id="{id}-color">Text Color</span>
			<div class="tp-swatches" role="radiogroup" aria-labelledby="{id}-color">
				{#each TELEPROMPTER_COLORS as g (g.group)}
					{#each g.colors as c (c.id)}
						<Button
							variant="ghost"
							size="icon-sm"
							class="tp-swatch"
							role="radio"
							aria-checked={s.color === c.id}
							aria-label={c.label}
							onclick={() => set({ color: c.id })}
							data-testid="teleprompter-color"
							{@attach shellTooltip({ text: c.label })}><span style:--swatch={c.color || null}></span></Button>
					{/each}
				{/each}
			</div>
		</div>
		<label class="tp-field tp-toggle">
			<span class="tp-label">{dimLabel(s.split)}</span>
			<Switch checked={s.dim} onCheckedChange={(on) => set({ dim: on })} disabled={s.mode !== 'manual'} data-testid="teleprompter-dim" />
		</label>
		<label class="tp-field tp-toggle">
			<span class="tp-label">Mirror</span>
			<Switch checked={s.mirror} onCheckedChange={(on) => set({ mirror: on })} data-testid="teleprompter-mirror" />
		</label>
	</div>
</section>

<style>
	.tp-drawer {
		position: absolute;
		inset-inline: 0;
		bottom: 0;
		margin-inline: auto;
		width: min(calc(var(--parasol-space-12) * 15), 100%);
		max-height: 70%;
		overflow: auto;
		padding: var(--parasol-space-3) var(--parasol-space-5) var(--parasol-space-5);
		border: 1px solid var(--tp-line-colour);
		border-bottom: 0;
		border-radius: var(--parasol-radius-12) var(--parasol-radius-12) 0 0;
		background: var(--tp-bar);
		color: var(--tp-fg);
		box-shadow: var(--parasol-dialog-shadow);
		translate: 0 105%;
		transition: translate var(--parasol-duration-slow) var(--parasol-ease-sheet);
	}
	.tp-drawer.open {
		translate: 0 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.tp-drawer {
			transition: none;
		}
	}
	.tp-drawer-head {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		margin-block-end: var(--parasol-space-3);
	}
	.tp-drawer-head h2 {
		flex: 1;
		margin: 0;
		font-size: var(--parasol-type-body);
		font-weight: var(--parasol-font-weight-medium);
	}
	.tp-drawer-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(calc(var(--parasol-space-12) * 5), 1fr));
		gap: var(--parasol-space-4) var(--parasol-space-6);
	}
	.tp-field {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		min-width: 0;
	}
	.tp-wide {
		grid-column: 1 / -1;
	}
	.tp-toggle {
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
	}
	.tp-label {
		font-size: var(--parasol-type-label);
		font-weight: var(--parasol-font-weight-medium);
		color: var(--muted-foreground);
	}
	.tp-slide {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-3);
	}
	.tp-slide :global(.tp-value),
	.tp-value {
		flex: none;
		min-width: 7ch;
		text-align: end;
		font-size: var(--parasol-type-label);
		font-variant-numeric: tabular-nums;
	}
	.tp-swatches {
		display: flex;
		flex-wrap: wrap;
		gap: var(--parasol-space-1);
	}
	.tp-swatches :global(.tp-swatch) {
		border-radius: 50%;
	}
	.tp-swatches :global(.tp-swatch[aria-checked='true']) {
		box-shadow: 0 0 0 2px var(--tp-fg);
	}
	.tp-swatches :global(.tp-swatch span) {
		width: var(--parasol-space-4);
		height: var(--parasol-space-4);
		border-radius: 50%;
		background: var(--swatch, var(--tp-fg));
		box-shadow: inset 0 0 0 1px var(--tp-line-colour);
	}
</style>
