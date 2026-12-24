<!--
  The writing settings, for a SettingsDialog page (WRITING_SETTINGS_PAGE): the page's Text (width,
  size, font, line spacing, weight), View (toolbar, status bar, indent guides), then Focus mode,
  Hemingway mode, Paper mode and Teleprompter, each a section of SettingRows. In Paper mode the
  sheet is the text width plus its margins, so there is no separate page width. Paper's Default
  Paper Background (the desk, for every page that hasn't picked its own) is a PaperBackgroundField:
  a button with the desk's thumbnail and name that opens the picture picker on its Colors, Paintings
  (the kit's and any the app added) and the app's picture sources. Paper's motion effects are sliders with a Reset. A preview
  at the top of the section shows the sheet on the chosen desk, so every change shows as it's made. Every change shows at once and is remembered in this browser
  (writingSetting).

    {#if page.id === 'writing'}<WritingSettings />{/if}

  An app can split them over pages instead: `sections` draws only those, each under its page's own
  title (one section shows no heading of its own). WRITING_SECTION_PAGES has a page for each.
  'new' (Paper Mode on new pages) sits in Paper Mode's section unless it is asked for on its own.

    {#if page.id === 'editor'}<WritingSettings sections={['text', 'view', 'new']} />{/if}
    {#if page.id === 'paper'}<WritingSettings sections={['paper']} />{/if}
-->
<script lang="ts" module>
	import type { SettingsPage } from '../../desktop/SettingsDialog.svelte'

	/** Its page in an app's SettingsDialog. */
	export const WRITING_SETTINGS_PAGE: SettingsPage = {
		id: 'writing',
		label: 'Writing',
		icon: 'lucide:pen-line',
		keywords: ['Text width', 'Full width', 'Text size', 'Font size', 'Font', 'Typeface', 'Line spacing', 'Line height', 'Weight', 'Toolbar', 'Status bar', 'Indent guides', 'Focus Mode', 'Full screen', 'Hemingway Mode', 'Backspace', 'Navigation', 'Dim', 'Typewriter', 'Paper Mode', 'Paper Color', 'Paper Background', 'Default Paper Background', 'Desk', 'Background', 'Painting', 'Width', 'Sepia', 'Motion', 'Intensity', 'Displacement', 'Noise scale', 'Vignette', 'Frame rate', 'Resolution', 'Teleprompter', 'Speed', 'Text size', 'Mirror', 'Reading line', 'Manual', 'Auto', 'Split by', 'Row', 'Block', 'Sentence', 'Smart', 'Text color', 'Color', 'Spacing', 'Dim'],
	}

	/** A part of the writing settings: one of WritingSettings' sections. */
	export type WritingSection = 'text' | 'view' | 'new' | 'focus' | 'hemingway' | 'paper' | 'teleprompter'
	export const WRITING_SECTIONS: WritingSection[] = ['text', 'view', 'focus', 'hemingway', 'paper', 'teleprompter']

	/** A page for each mode, for an app that gives each its own (WritingSettings' `sections`). */
	export const WRITING_SECTION_PAGES = {
		focus: { id: 'focus', label: 'Focus Mode', icon: 'lucide:scan', keywords: ['Full screen', 'Hemingway Mode', 'Properties', 'Distraction free'] },
		hemingway: { id: 'hemingway', label: 'Hemingway Mode', icon: 'lucide:feather', keywords: ['Backspace', 'Delete', 'Navigation', 'Dim', 'Typewriter scrolling'] },
		paper: { id: 'paper', label: 'Paper Mode', icon: 'lucide:file-text', keywords: ['Paper Color', 'Paper Background', 'Default Paper Background', 'Desk', 'Background', 'Painting', 'Sepia', 'Motion', 'Intensity', 'Displacement', 'Noise scale', 'Vignette', 'Frame rate', 'Resolution', 'Color Range', 'Hue', 'Range'] },
		teleprompter: { id: 'teleprompter', label: 'Teleprompter', icon: 'lucide:presentation', keywords: ['Speed', 'Text size', 'Mirror', 'Reading line', 'Manual', 'Auto', 'Split by', 'Sentence', 'Text color', 'Spacing', 'Dim'] },
	} satisfies Record<string, SettingsPage>
</script>

<script lang="ts">
	import * as Select from '../select'
	import { Switch } from '../switch'
	import { Slider } from '../slider'
	import { Button } from '../button'
	import SettingRow from '../../desktop/SettingRow.svelte'
	import PaperBackgroundField from '../paper/paper-background-field.svelte'
	import { paperBackground } from '../paper/backgrounds.svelte'
	import PaperDesk from '../paper/paper-desk.svelte'
	import { PAPER_MOTION_DEFAULTS, paperMotionSupported, type PaperMotionSettings } from '../paper/paper-motion'
	import { WRITING_DEFAULTS, writingSetting, type PaperTone } from './setting.svelte'
	import { MODES, SPLITS, SPACING_RANGE, TELEPROMPTER_COLORS, dimLabel, spacingLabel, teleprompterColor, teleprompterSettings, type TeleprompterMode, type TeleprompterSplit } from '../teleprompter/teleprompter'
	import EditorFontPicker from './editor-font-picker.svelte'
	import { HUE_WHEEL } from './hue-wheel.palette'
	import { LINE_HEIGHT_BASE, LINE_HEIGHT_RANGE, TEXT_SIZE_BASE, TEXT_SIZES, TEXT_WEIGHTS, TEXT_WIDTHS, sheetWidth, snapLineHeight, textWidthLabel, type TextWidth } from './text'

	let {
		sections = WRITING_SECTIONS,
	}: {
		/** Which sections to draw, in order, so an app can give each mode a settings page of its own (WRITING_SECTION_PAGES). A single section hides its heading. Default: WRITING_SECTIONS (all but 'new'). */
		sections?: WritingSection[]
	} = $props()
	const has = (s: WritingSection) => sections.includes(s)
	/** One section on its page: the page's title names it, so it has no heading of its own. */
	const single = $derived(sections.length === 1)

	const tx = writingSetting.text
	const v = writingSetting.view
	/** A text width as a Select value: 'default', 'full' or its px. */
	const widthKey = (w: TextWidth) => (w === null ? 'default' : String(w))
	const widthOf = (k: string): TextWidth => (k === 'default' ? null : k === 'full' ? 'full' : Number(k))
	const widthChoices = $derived(TEXT_WIDTHS.some((o) => o.value === tx.width) ? TEXT_WIDTHS : [...TEXT_WIDTHS.slice(0, -1), { value: tx.width, label: textWidthLabel(tx.width) }, TEXT_WIDTHS[TEXT_WIDTHS.length - 1]])
	// A width is named by its pixels: "700 px" says more than "Standard". Default and Full width have none.
	const widthName = (w: TextWidth) => (typeof w === 'number' ? `${w} px` : textWidthLabel(w))
	const sizeName = (s: number) => (s === TEXT_SIZE_BASE ? `${s} px (Default)` : `${s} px`)
	const lineName = (v: number | null) => (v === null ? 'Default' : v.toFixed(2))
	/** Line spacing's stops: 1.3 to 2.2 in 0.05 steps. */
	const LINE_SPACINGS = Array.from({ length: Math.round((LINE_HEIGHT_RANGE.max - LINE_HEIGHT_RANGE.min) / LINE_HEIGHT_RANGE.step) + 1 }, (_, i) => snapLineHeight(LINE_HEIGHT_RANGE.min + i * LINE_HEIGHT_RANGE.step))
	const SPEEDS = [10, 20, 30, 40, 60, 80, 100, 140, 200]
	const SIZES = [32, 40, 48, 56, 64, 80, 96, 120]
	const TONES: { value: PaperTone; label: string }[] = [
		{ value: 'white', label: 'White' },
		{ value: 'sepia', label: 'Sepia' },
	]
	/** Keeps a saved number that isn't one of the choices listed, so the Select can show it. */
	const withValue = (list: number[], v: number) => (list.includes(v) ? list : [...list, v].sort((a, b) => a - b))

	const percent = (v: number) => `${Math.round(v * 100)}%`
	/** Paper's effects, with their tuned ranges and steps. */
	const EFFECTS: { key: Exclude<keyof PaperMotionSettings, 'mask' | 'maskHue' | 'maskHueWidth'>; label: string; description: string; min: number; max: number; step: number; format: (v: number) => string }[] = [
		{ key: 'intensity', label: 'Intensity', description: 'How strongly the image warps.', min: 0, max: 1, step: 0.01, format: percent },
		{ key: 'speed', label: 'Speed', description: 'How fast the warp drifts.', min: 0, max: 2, step: 0.01, format: (v) => `${v.toFixed(2)}×` },
		{ key: 'displacementPx', label: 'Displacement', description: 'How far the warp moves the image.', min: 0, max: 24, step: 0.05, format: (v) => `${v.toFixed(1)} px` },
		{ key: 'noiseScale', label: 'Noise scale', description: 'Higher is a finer, busier warp.', min: 0.1, max: 8, step: 0.05, format: (v) => v.toFixed(2) },
		{ key: 'vignette', label: 'Vignette', description: 'Darkens the corners.', min: 0, max: 0.8, step: 0.01, format: percent },
		{ key: 'fpsCap', label: 'Frame rate limit', description: 'Frames a second at most. Lower saves battery.', min: 12, max: 60, step: 1, format: (v) => `${Math.round(v)} fps` },
		{ key: 'dprScale', label: 'Resolution', description: 'A share of the screen’s resolution. Lower is faster.', min: 0.35, max: 1, step: 0.01, format: percent },
	]
	const webgl = paperMotionSupported()

	const previewImage = $derived(writingSetting.paper.image ? (paperBackground(writingSetting.paper.image) ?? null) : null)
	/** The sheet's share of the widest preview (1200 px; Full width fills it). */
	const PREVIEW_MAX = 1200
	const sheetShare = $derived.by(() => {
		const w = sheetWidth(tx.width)
		return w === 'full' ? 1 : Math.min(1, w / PREVIEW_MAX)
	})
	const textChanged = $derived(JSON.stringify(writingSetting.text) !== JSON.stringify(WRITING_DEFAULTS.text))
	const changed = $derived((Object.keys(PAPER_MOTION_DEFAULTS) as (keyof PaperMotionSettings)[]).some((k) => writingSetting.paper.effects[k] !== PAPER_MOTION_DEFAULTS[k]))
	const degrees = (v: number) => `${Math.round(v)}°`

	const f = writingSetting.focus
	const h = writingSetting.hemingway
	const p = writingSetting.paper
	const t = writingSetting.teleprompter
	/** The Teleprompter's settings with every field (an older saved set lacks the newer ones). */
	const tp = $derived(teleprompterSettings(t))
	const SPACINGS = Array.from({ length: (SPACING_RANGE.max - SPACING_RANGE.min) / 10 + 1 }, (_, i) => SPACING_RANGE.min + i * 10)
	const spacingName = (v: number | null) => (v === null ? 'Default' : `${v} px`)
	/** Where the reading line can sit: a fifth of the way down to four fifths. */
	const READING_LINES = [20, 25, 100 / 3, 40, 50, 60, 70, 80]
	const readingName = (v: number) => (Math.abs(v - 100 / 3) < 0.01 ? 'A third down' : v === 50 ? 'Middle' : `${Math.round(v)}% down`)
</script>

<div class="parasol-writing-settings" data-testid="writing-settings-page">
	{#if has('text')}
	<section class="parasol-writing-section" aria-labelledby={single ? undefined : 'parasol-writing-text'} aria-label={single ? 'Text' : undefined}>
		{#if !single}<h2 class="parasol-writing-heading" id="parasol-writing-text">Text</h2>{/if}
		<SettingRow label="Text width">
			<Select.Root type="single" value={widthKey(tx.width)} onValueChange={(k) => k && (tx.width = widthOf(k))}>
				<Select.Trigger size="sm" aria-label="Text width" data-testid="writing-text-width">{widthName(tx.width)}</Select.Trigger>
				<Select.Content align="end">
					{#each widthChoices as o (widthKey(o.value))}<Select.Item value={widthKey(o.value)} label={widthName(o.value)} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label="Text size" description="The page’s text. Headings grow and shrink with it.">
			<Select.Root type="single" value={String(tx.size)} onValueChange={(k) => k && (tx.size = Number(k))}>
				<Select.Trigger size="sm" aria-label="Text size" data-testid="writing-text-size">{sizeName(tx.size)}</Select.Trigger>
				<Select.Content align="end">
					{#each withValue([...TEXT_SIZES], tx.size) as s (s)}<Select.Item value={String(s)} label={sizeName(s)} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label="Font">
			<EditorFontPicker bind:value={tx.font} data-testid="writing-text-font" />
		</SettingRow>
		<SettingRow label="Line spacing" description="Room between lines, as a multiple of the text size.">
<Select.Root type="single" value={tx.lineHeight === null ? 'default' : String(tx.lineHeight)} onValueChange={(k) => k && (tx.lineHeight = k === 'default' ? null : Number(k))}>
				<Select.Trigger size="sm" aria-label="Line spacing" data-testid="writing-text-line">{lineName(tx.lineHeight)}</Select.Trigger>
				<Select.Content align="end">
					<Select.Item value="default" label="Default" />
					{#each LINE_SPACINGS as n (n)}<Select.Item value={String(n)} label={lineName(n)} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label="Weight">
			<Select.Root type="single" value={String(tx.weight)} onValueChange={(k) => k && (tx.weight = Number(k))}>
				<Select.Trigger size="sm" aria-label="Weight" data-testid="writing-text-weight">{TEXT_WEIGHTS.find((o) => o.value === tx.weight)?.label ?? tx.weight}</Select.Trigger>
				<Select.Content align="end">
					{#each TEXT_WEIGHTS as o (o.value)}<Select.Item value={String(o.value)} label={o.label} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label="Text settings" description="Width, size, font, spacing and weight, back to how they started.">
			<Button variant="outline" size="sm" disabled={!textChanged} onclick={() => writingSetting.resetText()} data-testid="writing-text-reset">Reset</Button>
		</SettingRow>
	</section>
	{/if}

	{#if has('view')}
	<section class="parasol-writing-section" aria-labelledby={single ? undefined : 'parasol-writing-view'} aria-label={single ? 'View' : undefined}>
		{#if !single}<h2 class="parasol-writing-heading" id="parasol-writing-view">View</h2>{/if}
		<SettingRow label="Show toolbar" description="Hidden, it comes back while the pointer is at the top of the page.">
			<Switch bind:checked={v.toolbar} aria-label="Show toolbar" data-testid="writing-view-toolbar" />
		</SettingRow>
		<SettingRow label="Show status bar" description="Hidden, it comes back while the pointer is at the bottom of the window.">
			<Switch bind:checked={v.statusBar} aria-label="Show status bar" data-testid="writing-view-status" />
		</SettingRow>
		<SettingRow label="Indent guides" description="A faint line down the left of nested blocks, one for each level.">
			<Switch bind:checked={v.indentGuides} aria-label="Indent guides" data-testid="writing-view-guides" />
		</SettingRow>
	</section>
	{/if}
	{#if has('new')}
	<section class="parasol-writing-section" aria-labelledby="parasol-writing-new">
		<h2 class="parasol-writing-heading" id="parasol-writing-new">New Pages</h2>
		{@render newPages()}
	</section>
	{/if}
	{#if has('focus')}
	<section class="parasol-writing-section" aria-labelledby={single ? undefined : 'parasol-writing-focus'} aria-label={single ? 'Focus Mode' : undefined}>
		{#if !single}<h2 class="parasol-writing-heading" id="parasol-writing-focus">Focus Mode</h2>{/if}
		<SettingRow label="Full screen" description="Focus Mode also fills the screen.">
			<Switch bind:checked={f.fullscreen} aria-label="Full screen" data-testid="writing-focus-fullscreen" />
		</SettingRow>
		<SettingRow label="Hemingway Mode too" description="Focus Mode also turns Hemingway Mode on.">
			<Switch bind:checked={f.hemingway} aria-label="Hemingway Mode too" data-testid="writing-focus-hemingway" />
		</SettingRow>
		<SettingRow label="Show properties" description="The page’s properties stay in Focus Mode.">
			<Switch bind:checked={f.details} aria-label="Show properties" data-testid="writing-focus-details" />
		</SettingRow>
		<SettingRow label="Show timer" description="A running writing timer floats in the corner.">
			<Switch bind:checked={f.timer} aria-label="Show timer" data-testid="writing-focus-timer" />
		</SettingRow>
	</section>
	{/if}

	{#if has('hemingway')}
	<section class="parasol-writing-section" aria-labelledby={single ? undefined : 'parasol-writing-hemingway'} aria-label={single ? 'Hemingway Mode' : undefined}>
		{#if !single}<h2 class="parasol-writing-heading" id="parasol-writing-hemingway">Hemingway Mode</h2>{/if}
		<SettingRow label="Allow navigation" description="Off, the cursor stays at the end: no arrow keys, clicks or scrolling back.">
			<Switch bind:checked={h.navigation} aria-label="Allow navigation" data-testid="writing-hemingway-navigation" />
		</SettingRow>
		<SettingRow label="Allow backspace" description="Off, Backspace and Delete do nothing. Write now, edit later.">
			<Switch bind:checked={h.backspace} aria-label="Allow backspace" data-testid="writing-hemingway-backspace" />
		</SettingRow>
		<SettingRow label="Dim other paragraphs" description="Every paragraph but the one you’re in fades.">
			<Switch bind:checked={h.dim} aria-label="Dim other paragraphs" data-testid="writing-hemingway-dim" />
		</SettingRow>
		<SettingRow label="Typewriter scrolling" description="The line you’re typing stays at one height on the screen.">
			<Switch bind:checked={h.anchor} aria-label="Typewriter scrolling" data-testid="writing-hemingway-anchor" />
		</SettingRow>
	</section>
	{/if}

	{#if has('paper')}
	<section class="parasol-writing-section" aria-labelledby={single ? undefined : 'parasol-writing-paper'} aria-label={single ? 'Paper Mode' : undefined}>
		{#if !single}<h2 class="parasol-writing-heading" id="parasol-writing-paper">Paper Mode</h2>{/if}
		<div class="parasol-writing-preview" data-parasol-paper data-testid="writing-paper-preview">
			<PaperDesk color={p.color} image={previewImage} motion={p.motion} motionSettings={p.effects} />
			<div class="parasol-writing-preview-sheet" data-parasol-paper-sheet data-parasol-paper-tone={p.tone} style:--parasol-writing-preview-width={sheetShare}>
				<span class="parasol-writing-preview-title">Paper</span>
				<span class="parasol-writing-preview-line"></span>
				<span class="parasol-writing-preview-line"></span>
				<span class="parasol-writing-preview-line" data-short></span>
			</div>
		</div>
		<SettingRow label="Default Paper Background" description="Behind the page in Paper Mode, for every note that hasn’t picked its own.">
			<PaperBackgroundField label="Default Paper Background" desk={{ color: p.color, image: p.image }} onpick={(d) => ((p.color = d.color), (p.image = d.image))} data-testid="writing-paper-desk" />
		</SettingRow>
		<SettingRow label="Paper Color">
			<Select.Root type="single" value={p.tone} onValueChange={(v) => v && (p.tone = v as PaperTone)}>
				<Select.Trigger size="sm" aria-label="Paper Color" data-testid="writing-paper-tone">{TONES.find((o) => o.value === p.tone)?.label}</Select.Trigger>
				<Select.Content align="end">
					{#each TONES as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		{#if !has('new')}{@render newPages()}{/if}
		<SettingRow label="Motion" description="The image moves gently behind the page.">
			<Switch bind:checked={p.motion} disabled={!p.image} aria-label="Motion" data-testid="writing-paper-motion" />
		</SettingRow>
		{#if !webgl}
			<p class="parasol-writing-note" data-testid="writing-paper-webgl">This browser can’t draw motion (no WebGL), so the image stays still.</p>
		{/if}
		{#each EFFECTS as e (e.key)}
			<SettingRow label={e.label} description={e.description}>
				<div class="parasol-writing-slider">
					<Slider
						type="single"
						bind:value={p.effects[e.key]}
						min={e.min}
						max={e.max}
						step={e.step}
						disabled={!webgl || !p.image || !p.motion}
						aria-label={e.label}
						aria-valuetext={e.format(p.effects[e.key])}
						data-testid="writing-paper-{e.key}"
					/>
					<span class="parasol-writing-value">{e.format(p.effects[e.key])}</span>
				</div>
			</SettingRow>
		{/each}
		<SettingRow label="Color Range" description="Only one color moves, such as a sky or the sea; the rest of the image stays still.">
			<Switch bind:checked={p.effects.mask} disabled={!webgl || !p.image || !p.motion} aria-label="Color Range" data-testid="writing-paper-mask" />
		</SettingRow>
		<SettingRow label="Hue" sub disabled={!webgl || !p.image || !p.motion || !p.effects.mask}>
			<div class="parasol-writing-slider">
				<Slider type="single" bind:value={p.effects.maskHue} min={0} max={360} step={1} class="parasol-writing-hue" style="--parasol-writing-hue-wheel: {HUE_WHEEL}" disabled={!webgl || !p.image || !p.motion || !p.effects.mask} aria-label="Hue" aria-valuetext={degrees(p.effects.maskHue)} data-testid="writing-paper-maskHue" />
				<span class="parasol-writing-swatch" style:background="hsl({p.effects.maskHue} 70% 50%)" aria-hidden="true"></span>
			</div>
		</SettingRow>
		<SettingRow label="Range" sub disabled={!webgl || !p.image || !p.motion || !p.effects.mask}>
			<div class="parasol-writing-slider">
				<Slider type="single" bind:value={p.effects.maskHueWidth} min={10} max={180} step={1} disabled={!webgl || !p.image || !p.motion || !p.effects.mask} aria-label="Range" aria-valuetext={degrees(p.effects.maskHueWidth)} data-testid="writing-paper-maskHueWidth" />
				<span class="parasol-writing-value">{degrees(p.effects.maskHueWidth)}</span>
			</div>
		</SettingRow>
		<SettingRow label="Motion effects" description="Intensity, speed, Color Range and the rest, back to how they started.">
			<Button variant="outline" size="sm" disabled={!changed} onclick={() => writingSetting.resetPaperEffects()} data-testid="writing-paper-effects-reset">Reset</Button>
		</SettingRow>
	</section>
	{/if}

	{#if has('teleprompter')}
	<section class="parasol-writing-section" aria-labelledby={single ? undefined : 'parasol-writing-prompter'} aria-label={single ? 'Teleprompter' : undefined}>
		{#if !single}<h2 class="parasol-writing-heading" id="parasol-writing-prompter">Teleprompter</h2>{/if}
		<SettingRow label="Scrolling" description="Auto scrolls on its own. Manual steps one part at a time with the arrow keys.">
			<Select.Root type="single" value={tp.mode} onValueChange={(v) => v && (t.mode = v as TeleprompterMode)}>
				<Select.Trigger size="sm" aria-label="Scrolling" data-testid="writing-prompter-mode">{MODES.find((m) => m.value === tp.mode)?.label}</Select.Trigger>
				<Select.Content align="end">
					{#each MODES as m (m.value)}<Select.Item value={m.value} label={m.label} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label="Speed" description="How fast the text scrolls. ↑ and ↓ change it while it plays.">
			<Select.Root type="single" value={String(t.speed)} onValueChange={(v) => v && (t.speed = Number(v))}>
				<Select.Trigger size="sm" aria-label="Speed" data-testid="writing-prompter-speed">{t.speed}</Select.Trigger>
				<Select.Content align="end">
					{#each withValue(SPEEDS, t.speed) as s (s)}<Select.Item value={String(s)} label={String(s)} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label="Text size">
			<Select.Root type="single" value={String(t.fontSize)} onValueChange={(v) => v && (t.fontSize = Number(v))}>
				<Select.Trigger size="sm" aria-label="Text size" data-testid="writing-prompter-size">{t.fontSize} px</Select.Trigger>
				<Select.Content align="end">
					{#each withValue(SIZES, t.fontSize) as s (s)}<Select.Item value={String(s)} label="{s} px" />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label="Split by" description="What one step is in Manual, and what dims around it.">
			<Select.Root type="single" value={tp.split} onValueChange={(v) => v && (t.split = v as TeleprompterSplit)}>
				<Select.Trigger size="sm" aria-label="Split by" data-testid="writing-prompter-split">{SPLITS.find((o) => o.value === tp.split)?.label}</Select.Trigger>
				<Select.Content align="end">
					{#each SPLITS as o (o.value)}<Select.Item value={o.value} label={o.label} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label="Text color">
			<Select.Root type="single" value={tp.color} onValueChange={(v) => v && (t.color = v)}>
				<Select.Trigger size="sm" aria-label="Text color" data-testid="writing-prompter-color">
					<span class="parasol-writing-swatch" style:--swatch={teleprompterColor(tp.color).color || null} aria-hidden="true"></span>{teleprompterColor(tp.color).label}
				</Select.Trigger>
				<Select.Content align="end">
					{#each TELEPROMPTER_COLORS as g (g.group)}
						<Select.Group>
							<Select.GroupHeading>{g.group}</Select.GroupHeading>
							{#each g.colors as c (c.id)}
								<Select.Item value={c.id} label={c.label}>
									<span class="parasol-writing-swatch" style:--swatch={c.color || null} aria-hidden="true"></span>{c.label}
								</Select.Item>
							{/each}
						</Select.Group>
					{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label={spacingLabel(tp.split)} description="Room between one part and the next. Default is half a line.">
			<Select.Root type="single" value={tp.spacing === null ? 'default' : String(tp.spacing)} onValueChange={(v) => v && (t.spacing = v === 'default' ? null : Number(v))}>
				<Select.Trigger size="sm" aria-label={spacingLabel(tp.split)} data-testid="writing-prompter-spacing">{spacingName(tp.spacing)}</Select.Trigger>
				<Select.Content align="end">
					<Select.Item value="default" label="Default" />
					{#each tp.spacing === null ? SPACINGS : withValue(SPACINGS, tp.spacing) as n (n)}<Select.Item value={String(n)} label={spacingName(n)} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label="Reading line position" description="How far down the window you read. Each part’s first line stops there.">
			<Select.Root type="single" value={String(tp.readingLine)} onValueChange={(v) => v && (t.readingLine = Number(v))}>
				<Select.Trigger size="sm" aria-label="Reading line position" data-testid="writing-prompter-line">{readingName(tp.readingLine)}</Select.Trigger>
				<Select.Content align="end">
					{#each withValue(READING_LINES, tp.readingLine) as n (n)}<Select.Item value={String(n)} label={readingName(n)} />{/each}
				</Select.Content>
			</Select.Root>
		</SettingRow>
		<SettingRow label={dimLabel(tp.split)} description="In Manual, everything but the part you’re on fades.">
			<Switch checked={tp.dim} onCheckedChange={(on) => (t.dim = on)} aria-label={dimLabel(tp.split)} data-testid="writing-prompter-dim" />
		</SettingRow>
		<SettingRow label="Mirror" description="Flips the text left to right, for a teleprompter’s glass.">
			<Switch bind:checked={t.mirror} aria-label="Mirror" data-testid="writing-prompter-mirror" />
		</SettingRow>
	</section>
	{/if}
</div>

{#snippet newPages()}
	<SettingRow label="Paper Mode on new pages" description="Pages you haven’t turned it on or off for open in Paper Mode.">
		<Switch bind:checked={p.newDocs} aria-label="Paper Mode on new pages" data-testid="writing-paper-new" />
	</SettingRow>
{/snippet}

<style>
	.parasol-writing-settings {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-settings-section-gap);
	}
	/* No gap: each SettingRow carries the room between settings in its padding. */
	.parasol-writing-section {
		display: flex;
		flex-direction: column;
	}
	.parasol-writing-slider {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		width: calc(var(--parasol-space-12) * 4);
	}
	/* A text colour's swatch; the kit's near-white for White. */
	.parasol-writing-swatch {
		flex: 0 0 auto;
		width: var(--parasol-space-3);
		height: var(--parasol-space-3);
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-full);
		background: var(--swatch, var(--parasol-media-white));
	}
	.parasol-writing-value {
		flex: 0 0 auto;
		min-width: 4.5em;
		text-align: end;
		font-variant-numeric: tabular-nums;
		color: var(--muted-foreground);
	}
	/* Hue: the track is the color wheel itself, and the swatch beside it the hue picked. */
	:global(.parasol-writing-hue [data-slot='slider-track']) {
		background: var(--parasol-writing-hue-wheel);
	}
	:global(.parasol-writing-hue [data-slot='slider-range']) {
		background: transparent;
	}
	.parasol-writing-swatch {
		flex: none;
		width: var(--parasol-space-4);
		height: var(--parasol-space-4);
		margin-inline: calc(4.5em - var(--parasol-space-4)) 0;
		border-radius: var(--parasol-radius-full, 999px);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--foreground) 15%, transparent);
	}
	/* The sheet on the chosen desk, its width the page width's share of the widest (1200px). */
	.parasol-writing-preview {
		position: relative;
		overflow: hidden;
		height: calc(var(--parasol-space-12) * 3);
		border-radius: var(--parasol-radius-8);
		box-shadow: inset 0 0 0 1px var(--border);
	}
	.parasol-writing-preview-sheet {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		width: calc(90% * var(--parasol-writing-preview-width));
		max-width: none;
		height: 100%;
		margin: var(--parasol-space-4) auto 0;
		padding: var(--parasol-space-4) var(--parasol-space-5);
	}
	.parasol-writing-preview-title {
		font-weight: var(--parasol-font-weight-semibold);
		color: var(--foreground-strong);
	}
	.parasol-writing-preview-line {
		display: block;
		height: var(--parasol-space-1-5);
		border-radius: 999px;
		background: var(--border);
	}
	.parasol-writing-preview-line[data-short] {
		width: 60%;
	}
	.parasol-writing-note {
		margin: 0;
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	.parasol-writing-heading {
		margin: 0;
		font-size: var(--parasol-type-caption);
		font-weight: var(--parasol-font-weight-semibold);
		color: var(--subtle-foreground);
	}
</style>
