<!--
  @component
  The format bar's colour panel: Text colour and Highlight, each Default and Notion's nine
  colours, drawn with Parasol UI's hues so they follow the theme. A swatch shows what it does: an "A"
  in the colour, or on its tint. The picked one has a ring; picking replaces the old colour in one
  step (setColor). It sits inside the bar, so pressing a swatch never takes the selection away.
-->
<script lang="ts">
	import { Button } from '@parasolui/ui/button'
	import { shellTooltip } from '@parasolui/ui/desktop'
	import { COLORS, colorLabel, textColorVar, tintVar, type ColorMark, type ColorName } from '../extensions/color'

	let {
		text,
		highlight,
		onpick,
	}: {
		/** The text colour all of the selection has (null: none, or more than one). */
		text: ColorName | null
		highlight: ColorName | null
		onpick: (mark: ColorMark, color: ColorName | null) => void
	} = $props()

	const rows: { mark: ColorMark; label: string; picked: () => ColorName | null }[] = [
		{ mark: 'textColor', label: 'Text color', picked: () => text },
		{ mark: 'highlight', label: 'Highlight', picked: () => highlight },
	]
	const swatches: (ColorName | null)[] = [null, ...COLORS]
	const name = (mark: ColorMark, color: ColorName | null) => `${color ? colorLabel(color) : 'Default'} ${mark === 'textColor' ? 'text' : 'highlight'}`
</script>

<div class="pm-color-panel absolute top-full left-0 mt-1 flex flex-col gap-1 rounded-md border border-parasol-menu-border bg-parasol-menu-bg p-1.5" role="group" aria-label="Color" data-testid="color-panel">
	{#each rows as row (row.mark)}
		<div class="px-0.5 text-caption font-medium text-subtle-foreground">{row.label}</div>
		<div class="flex gap-0.5">
			{#each swatches as color (color ?? 'default')}
				{@const picked = row.picked() === color}
				<Button
					variant="ghost"
					size="icon-xs"
					class={['font-semibold', picked && 'ring-2 ring-ring']}
					aria-label={name(row.mark, color)}
					aria-pressed={picked}
					data-testid="color-{row.mark}-{color ?? 'default'}"
					onclick={() => onpick(row.mark, color)}
					{@attach shellTooltip({ text: color ? colorLabel(color) : 'Default' })}
				>
					<span
						class={['grid size-5 place-items-center rounded-sm text-label', row.mark === 'highlight' && !color && 'border border-parasol-menu-border']}
						style:color={row.mark === 'textColor' && color ? textColorVar(color) : undefined}
						style:background-color={row.mark === 'highlight' && color ? tintVar(color) : undefined}>A</span
					>
				</Button>
			{/each}
		</div>
	{/each}
</div>

<style>
	.pm-color-panel {
		box-shadow: var(--parasol-elevation-popover);
	}
</style>
