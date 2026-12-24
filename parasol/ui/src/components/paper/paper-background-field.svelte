<!--
  A Paper Background setting's control: a button with the desk's thumbnail and name that opens the
  picker (PaperBackgroundPicker) in a popover. A pick closes it.

    <PaperBackgroundField desk={{ color, image }} onpick={(d) => ((color = d.color), (image = d.image))} />
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import * as Popover from '../popover'
	import { Button } from '../button'
	import PaperBackgroundPicker from './paper-background-picker.svelte'
	import { PAPER_DESK_COLORS, paperBackground } from './backgrounds.svelte'
	import { chosenOf, type Desk } from './paper-sources'
	import { picturePicker } from '../picture-picker/picker-code.svelte'

	let {
		desk,
		onpick,
		label = 'Paper Background',
		'data-testid': testid = 'paper-background',
	}: {
		/** The desk now: its color and picture, shown on the button and marked in the picker. */
		desk: Desk
		/** Called with the picked desk; the popover closes. */
		onpick: (desk: Desk) => void
		/** The button's accessible name, before the desk's. */
		label?: string
		/** The button's test id; the popover takes it with `-picker` after it. */
		'data-testid'?: string
	} = $props()

	let open = $state(false)
	const colors = [...PAPER_DESK_COLORS.light, ...PAPER_DESK_COLORS.dark]
	const name = $derived(desk.image ? (paperBackground(desk.image)?.label ?? 'Image') : (colors.find((c) => c.value.toLowerCase() === desk.color.toLowerCase())?.label ?? 'Color'))
	const thumb = $derived(desk.image ? (paperBackground(desk.image)?.thumb ?? chosenOf(desk)) : null)
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
			<Button {...props} variant="outline" size="sm" class="parasol-desk-field" aria-label="{label}: {name}" onpointerenter={picturePicker.preload} data-testid={testid}>
				{#if thumb}<img class="parasol-desk-thumb" src={thumb} alt="" decoding="async" />{:else}<span class="parasol-desk-thumb" style:background={desk.color}></span>{/if}
				<span class="parasol-desk-name">{name}</span>
				<ParasolIcon name="lucide:chevron-down" class="text-muted-foreground size-4" />
			</Button>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content align="end" class="h-[min(30rem,70vh)] w-[min(32rem,calc(100vw-1rem))] p-0" trapFocus={false} sheet data-phone-sheet-size="full" aria-label="Change the {label.toLowerCase()}" data-testid="{testid}-picker">
		{#if open}<PaperBackgroundPicker
				{desk}
				onpick={(d) => {
					open = false
					onpick(d)
				}}
				data-testid="{testid}-body" />{/if}
	</Popover.Content>
</Popover.Root>

<style>
	:global(.parasol-desk-field) {
		max-width: calc(var(--parasol-space-12) * 4);
	}
	.parasol-desk-thumb {
		flex: none;
		width: var(--parasol-space-5);
		height: var(--parasol-space-3-5);
		border-radius: var(--parasol-radius-4);
		object-fit: cover;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--foreground) 15%, transparent);
	}
	.parasol-desk-name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
