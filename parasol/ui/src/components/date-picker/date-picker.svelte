<!--
  A date field that opens a month: a button showing the date ("Nov 12, 2026", or the placeholder),
  and DatePanel in a Popover under it, focus on the picked day. Picking a day closes it (unless a
  range or a time is still to come); Esc closes it and focus goes back to the button. Values are
  text: `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm` with Include time.

    <DatePicker bind:value={due} label="Due date" />
    <DatePicker bind:value={from} bind:end={to} bind:endDate ranges label="Trip" />
    <DatePicker bind:value={due} wide expandable={false} />   (always two months, no Expand)

  It offers Expand (two months with presets) and the Date format menu; `expandable={false}` and
  `formats={false}` leave them out. The button shows the date in the picked format.

  The two-month panel needs a window at least 48rem wide. In a narrower one (a phone) it opens with
  one month and offers no Expand, whatever `wide` says; `wide` keeps its value for a wider window.
-->
<script lang="ts">
	import type { ComponentProps } from 'svelte'
	import * as Popover from '../popover/index.js'
	import { buttonVariants } from '../button/index.js'
	import ParasolIcon from '../../icon.svelte'
	import { cn } from '../../utils.js'
	import DatePanel from './date-panel.svelte'
	import { formatDate } from './dates.js'
	import { MediaQuery } from 'svelte/reactivity'

	type PanelProps = ComponentProps<typeof DatePanel>

	let {
		value = $bindable(null),
		end = $bindable(null),
		endDate = $bindable(false),
		includeTime = $bindable(),
		open = $bindable(false),
		format = $bindable('short'),
		timeFormat = $bindable(),
		wide = $bindable(false),
		expandable = true,
		formats = true,
		label = 'Date',
		placeholder = 'Pick a date',
		disabled = false,
		id,
		class: className,
		onchange,
		...panel
	}: Omit<PanelProps, 'value' | 'end' | 'endDate' | 'includeTime' | 'format' | 'timeFormat' | 'wide' | 'expandable' | 'formats' | 'surface' | 'autofocus' | 'onclose' | 'class' | 'seed'> & {
		/** The date: `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm` with a time. Null when empty. Bindable. */
		value?: string | null
		/** The range's last day, the same way, while End date is on. Bindable. */
		end?: string | null
		/** End date is on: the picker sets a start and an end. Bindable. */
		endDate?: boolean
		/** Include time is on: each date has a time. Left out, it's on when the value has a time. Bindable. */
		includeTime?: boolean
		/** The popover is open. Bindable. */
		open?: boolean
		/** How the date is shown (the button and the fields). Bindable. */
		format?: PanelProps['format']
		/** 12 or 24 hour. Bindable. */
		timeFormat?: PanelProps['timeFormat']
		/** Two months with presets. Bindable. */
		wide?: boolean
		/** Offer Expand, to switch to two months and back. On by default. */
		expandable?: boolean
		/** Offer the Date format menu. On by default. */
		formats?: boolean
		/** The button's text with no date. */
		placeholder?: string
		/** Dims the button and stops it opening the popover. */
		disabled?: boolean
		/** The button's id, for a `<label for>`. */
		id?: string
		/** The button's classes. */
		class?: string
	} = $props()

	// Room for two months and the presets beside them (the wide panel is about 45rem, plus margins).
	const roomy = new MediaQuery('min-width: 48rem', true)

	const shown = $derived.by(() => {
		const a = formatDate(value, panel.locale, format, timeFormat)
		if (!a) return ''
		const b = endDate ? formatDate(end, panel.locale, format, timeFormat) : ''
		return b ? `${a} → ${b}` : a
	})
</script>

<Popover.Root bind:open>
	<Popover.Trigger
		{id}
		{disabled}
		class={cn(buttonVariants({ variant: 'outline' }), 'justify-start gap-2 rounded-lg font-normal', !shown && 'text-muted-foreground', className)}
		aria-label={shown ? `${label}: ${shown}` : label}
		data-testid="date-picker"
	>
		<ParasolIcon name="lucide:calendar" class="size-4 opacity-70" />
		<span class="truncate">{shown || placeholder}</span>
	</Popover.Trigger>
	<Popover.Content class="w-auto p-0 py-3 pb-1" align="start" aria-label={label} onOpenAutoFocus={(e) => e.preventDefault()}>
		<DatePanel bind:value bind:end bind:endDate bind:includeTime bind:format bind:timeFormat bind:wide={() => wide && roomy.current, (v) => (wide = v)} expandable={expandable && roomy.current} {formats} {label} surface={false} autofocus="grid" {onchange} onclose={() => (open = false)} {...panel} />
	</Popover.Content>
</Popover.Root>
