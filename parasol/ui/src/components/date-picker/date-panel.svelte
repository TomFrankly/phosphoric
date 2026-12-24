<!--
  The date picker's panel, without the popover: a typed field for the date (and one for the time),
  the month with Today and the arrows, End date and Include time switches, and Clear. Notion's date
  popover, with Google Calendar's and macOS's Today. Use it where its owner places it (a table
  cell's editor, a detail pane); `DatePicker` puts it in a Popover under a trigger.

  Values are text, as an app stores them: a day `YYYY-MM-DD`, a day and time `YYYY-MM-DDTHH:mm`
  (local). `end` is the range's last day, shown with End date.

  The month's name opens a month and year grid, for days far off (a click on a month or year, or
  the arrows and Enter). With `expandable`, an Expand button shows the wide panel: two months side by
  side, with presets (Last 7 days, Month to date … for a range; Tomorrow, In a week … for a date) on
  the left. `formats` adds a Date format menu (Short date, Full date, Month/Day/Year, Day/Month/Year,
  Year/Month/Day, Relative; 12 or 24 hour) that sets how dates are shown and read; the value
  stays `YYYY-MM-DD`.

  The keys are the kit Calendar's (Bits UI): ← → a day, ↑ ↓ a week, PageUp / PageDown a month
  (with Shift a year), Home / End the week's first and last day, Enter or Space picks. ↓ in the
  typed field goes to the days; Enter there reads what's typed, and what it will set shows under
  the field first; a letter typed on the days starts typing in the field; Esc asks to close. The panel only
  reports: `onchange` for every change and `onclose` when the person is done (and how), so its
  owner decides what to keep and when to shut it.

    <DatePanel bind:value={due} min="2026-01-01" onclose={() => (open = false)} />
-->
<script lang="ts" module>
	/**
	 * How the person finished: picked a day (`pick`), pressed Enter in a typed field (`enter`),
	 * Today, Clear, or Esc.
	 */
	export type DatePanelClose = 'pick' | 'enter' | 'today' | 'clear' | 'escape' | 'done' | 'preset'
	/** Where focus goes when the panel appears: the days (the picked one, else today), the typed field, or nowhere. */
	export type DatePanelFocus = 'grid' | 'field' | false
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte'
	import type { HTMLAttributes } from 'svelte/elements'
	import { Calendar as CalendarPrimitive } from 'bits-ui'
	import { parseDate as calDate, type DateValue } from '@internationalized/date'
	import * as Cal from '../calendar/index.js'
	import { Button } from '../button/index.js'
	import { Switch } from '../switch/index.js'
	import * as DropdownMenu from '../dropdown-menu/index.js'
	import ParasolIcon from '../../icon.svelte'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { cn } from '../../utils.js'
	import { installFocusFit } from '../../focus-fit'
	import { addDays, DATE_FORMATS, dayDate, dayKey, DAY_PRESETS, formatDay, formatTime, inBounds, isDay, joinDate, loadDateParser, parseTime, parseTypedDate, RANGE_PRESETS, splitDate, TIME_FORMATS, todayKey, type DateFormat, type RangePreset, type TimeFormat } from './dates.js'

	type Which = 'start' | 'end'

	let {
		value = $bindable(null),
		end = $bindable(null),
		endDate = $bindable(false),
		includeTime = $bindable(),
		ranges = false,
		times = true,
		clearable = true,
		min,
		max,
		label = 'Date',
		seed = '',
		autofocus = 'grid',
		weekStartsOn = 0,
		locale,
		surface = true,
		format = $bindable('short'),
		timeFormat = $bindable(),
		formats = false,
		wide = $bindable(false),
		expandable = false,
		presets = true,
		fields = true,
		readonly = false,
		month,
		onchange,
		onclose,
		class: className,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'onchange' | 'onclose' | 'autofocus' | 'class'> & {
		/** The date: `YYYY-MM-DD`, or `YYYY-MM-DDTHH:mm` with a time. Null when empty. Bindable. */
		value?: string | null
		/** The range's last day, the same way, while End date is on. Bindable. */
		end?: string | null
		/** End date is on: the panel picks a start and an end. Bindable. */
		endDate?: boolean
		/** Include time is on: each date has a time field. Left out, it's on when the value has a time. Bindable. */
		includeTime?: boolean
		/** Offer End date (a range). Off by default. */
		ranges?: boolean
		/** Offer Include time. On by default. */
		times?: boolean
		/** Offer Clear. On by default. */
		clearable?: boolean
		/** The first day that can be picked, `YYYY-MM-DD`. */
		min?: string | null
		/** The last day that can be picked, `YYYY-MM-DD`. */
		max?: string | null
		/** The accessible name of the date (the property it sets: "Due date"). */
		label?: string
		/** Text the typed field starts with (the key that opened the panel); focus goes there. */
		seed?: string
		/** Where focus goes when the panel appears. */
		autofocus?: DatePanelFocus
		/** The week's first day: 0 Sunday … 6 Saturday. */
		weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6
		/** The locale for month and weekday names (the browser's when left out). */
		locale?: string
		/** Draw its own popover surface (off inside a Popover, which has one). */
		surface?: boolean
		/** How dates are shown and read in the fields: Short date by default. Bindable. */
		format?: DateFormat
		/** 12 or 24 hour; left out, the locale's. Bindable. */
		timeFormat?: TimeFormat
		/** Offer the Date format menu. Off by default. */
		formats?: boolean
		/** The wide panel: two months, presets on the left. Bindable. */
		wide?: boolean
		/** Offer Expand (and back), switching between one month and the wide panel. Off by default. */
		expandable?: boolean
		/** Show presets in the wide panel. On by default. */
		presets?: boolean
		/** Show the typed date fields above the month. On by default; off for an owner that has its own field for the date (a filter's type-or-pick list). */
		fields?: boolean
		/** A day (`YYYY-MM-DD`) in the month to show at first, when that isn't the value's: today's, for a range that ends today. Left out, the value's month (today's with no value). */
		month?: string | null
		/** Show the date or range without letting it be changed: the days can't be picked and Today is left out (the month still steps). For a range worked out elsewhere (a filter's "this week"). */
		readonly?: boolean
		/** After every change, with both ends. */
		onchange?: (change: { value: string | null; end: string | null }) => void
		/** The person is done; the owner closes the panel. */
		onclose?: (reason: DatePanelClose) => void
		/** Classes added to the panel. */
		class?: string
	} = $props()

	// The reader for typed dates ("next friday") loads as the panel opens, ahead of the typing.
	let readerIn = $state(false)
	$effect(() => {
		loadDateParser().then(
			() => (readerIn = true),
			(err) => console.error("The date reader didn't load", err),
		)
	})

	const uid = $props.id()
	const fd = (day: string) => formatDay(day, locale, format)
	/** What a typed field will set, shown under it before Enter ("Tomorrow" → Thu, Nov 26, 2026): null when it is the value already or can't be read. */
	function preview(w: Which): string | null {
		void readerIn
		const t = texts[w].trim()
		const p = part(w)
		if (!t || (p && t === fd(p.day))) return null
		const got = parseTypedDate(t, new Date(), format)
		if (!got) return null
		const d = dayDate(got.day).toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
		return got.time ? `${d}, ${ft(got.time)}` : d
	}
	const ft = (time: string) => formatTime(time, locale, timeFormat)
	/** The time a date gets when Include time comes on or a day is picked with it on. */
	const DEFAULT_TIME = '09:00'

	let timeOn = $state(untrack(() => includeTime ?? (!!splitDate(value)?.time || !!splitDate(end)?.time)))
	let active = $state<Which>('start')
	const startP = $derived(splitDate(value))
	const endP = $derived(endDate ? splitDate(end) : null)
	const part = (w: Which) => (w === 'start' ? startP : endP)

	// What's in the typed fields: the value as people read it, or what's being typed.
	let texts = $state<Record<Which, string>>(untrack(() => ({ start: seed || (startP ? fd(startP.day) : ''), end: endP ? fd(endP.day) : '' })))
	let timeTexts = $state<Record<Which, string>>(untrack(() => ({ start: startP?.time ? ft(startP.time) : '', end: endP?.time ? ft(endP.time) : '' })))
	let errors = $state<Record<string, string>>({})

	/** The month shown. */
	let placeholder = $state<DateValue>(untrack(() => calDate(month && isDay(month) ? month : startP?.day && isDay(startP.day) ? startP.day : clampDay(todayKey()))))
	// The calendar turns to its value's month as it mounts; `month` asks for another, once it has.
	$effect(() => {
		const first = untrack(() => month)
		if (!first || !isDay(first)) return
		void tick().then(() => (placeholder = calDate(first)))
	})
	const monthLabel = (d: DateValue) => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d.toDate('UTC')).replace(/\u200e/g, '')
	const stepName = (n: number) => (zoom === 'months' ? (n < 0 ? 'Previous year' : 'Next year') : zoom === 'years' ? (n < 0 ? 'Earlier years' : 'Later years') : n < 0 ? 'Previous month' : 'Next month')
	const minCal = $derived(min && isDay(min) ? calDate(min) : undefined)
	const maxCal = $derived(max && isDay(max) ? calDate(max) : undefined)
	const today = $derived(todayKey())

	function clampDay(day: string) {
		if (min && day < min) return min
		if (max && day > max) return max
		return day
	}

	function show(w: Which) {
		const p = part(w)
		texts[w] = p ? fd(p.day) : ''
		timeTexts[w] = p?.time ? ft(p.time) : ''
	}
	// A new format shows the fields again in it.
	let shownIn = untrack(() => `${format}|${timeFormat}`)
	$effect(() => {
		const now = `${format}|${timeFormat}`
		if (now === shownIn) return
		shownIn = now
		untrack(() => {
			show('start')
			show('end')
		})
	})

	function changed() {
		show('start')
		show('end')
		onchange?.({ value, end: endDate ? end : null })
	}

	/** Sets one end's day (keeping its time, or the default one when times are on) and keeps the range in order. */
	function setDay(w: Which, day: string, time?: string | null) {
		const t = timeOn ? (time ?? part(w)?.time ?? DEFAULT_TIME) : null
		const v = joinDate(day, t)
		if (w === 'start') value = v
		else end = v
		// A range runs forward: an end before the start swaps them.
		if (endDate && value && end && end < value) [value, end] = [end, value]
		placeholder = calDate(day)
		delete errors[w]
		changed()
	}

	/** A day picked on the calendar (a click, Enter or Space on a day). */
	function pick(day: string) {
		if (readonly || !inBounds(day, min, max)) return
		const w = active
		setDay(w, day)
		if (endDate) {
			// The start, then the end: after the end, done.
			active = w === 'start' ? 'end' : 'start'
			if (w === 'start') return
		}
		if (!timeOn) onclose?.('pick')
	}

	// The calendar's value is the end being picked. Bits clears it on a second press of the same day
	// (deselect); that's a pick of the same day here.
	const activeCal = $derived.by(() => {
		const p = part(active)
		return p && isDay(p.day) ? calDate(p.day) : undefined
	})
	const calValue = {
		get: () => activeCal,
		set: (v: DateValue | undefined) => {
			const day = v ? v.toString() : part(active)?.day
			if (day) pick(day)
		},
	}

	function outOfBounds(day: string) {
		const f = (d: string) => formatDay(d, locale)
		if (min && max) return `Pick a day from ${f(min)} to ${f(max)}`
		if (min && day < min) return `Pick a day on or after ${f(min)}`
		return `Pick a day on or before ${f(max!)}`
	}

	/** Reads a typed field. True when it holds a date (or is empty); else it says why under the field. */
	function readDay(w: Which): boolean {
		const t = texts[w].trim()
		const p = part(w)
		if (!t) {
			if (p) {
				if (w === 'start') value = null
				else end = null
				changed()
			}
			delete errors[w]
			return true
		}
		if (p && t === fd(p.day)) return true
		const got = parseTypedDate(t, new Date(), format)
		if (!got) {
			errors[w] = 'Type a date like Nov 12, 2026, or tomorrow'
			return false
		}
		if (!inBounds(got.day, min, max)) {
			errors[w] = outOfBounds(got.day)
			return false
		}
		if (got.time && times && !timeOn) setTime(true)
		setDay(w, got.day, got.time)
		return true
	}

	function readTime(w: Which): boolean {
		const t = timeTexts[w].trim()
		const p = part(w)
		const key = `${w}-time`
		if (!p) return true
		if (p.time && t === ft(p.time)) return true
		const time = t ? parseTime(t) : DEFAULT_TIME
		if (!time) {
			errors[key] = 'Type a time like 9:30 AM'
			return false
		}
		delete errors[key]
		setDay(w, p.day, time)
		return true
	}

	function fieldKey(e: KeyboardEvent, w: Which, kind: 'day' | 'time') {
		if (e.key === 'Enter') {
			e.preventDefault()
			const ok = kind === 'day' ? readDay(w) : readTime(w)
			if (ok) onclose?.('enter')
		} else if (e.key === 'ArrowDown' && kind === 'day' && !e.altKey) {
			e.preventDefault()
			readDay(w)
			focusDays()
		}
	}

	let root = $state<HTMLDivElement | null>(null)
	function focusDays() {
		// The day Bits keeps in the tab order: the picked one, else today, else the month's first.
		root?.querySelector<HTMLElement>('[data-bits-day][tabindex="0"]')?.focus()
	}

	function setEndDate(on: boolean) {
		endDate = on
		if (on) active = value ? 'end' : 'start'
		else {
			end = null
			active = 'start'
		}
		changed()
	}

	function setTime(on: boolean) {
		timeOn = on
		includeTime = on
		const re = (v: string | null) => {
			const p = splitDate(v)
			return p ? joinDate(p.day, on ? (p.time ?? DEFAULT_TIME) : null) : v
		}
		value = re(value)
		if (endDate) end = re(end)
		changed()
	}

	function pickToday() {
		const day = clampDay(today)
		setDay(active, day)
		if (endDate && active === 'start') active = 'end'
		else onclose?.('today')
	}

	function clear() {
		value = null
		end = null
		active = 'start'
		errors = {}
		changed()
		onclose?.('clear')
	}

	function step(months: number) {
		if (zoom === 'months') placeholder = placeholder.add({ years: months })
		else if (zoom === 'years') placeholder = placeholder.add({ years: 12 * months })
		else placeholder = placeholder.add({ months })
	}

	// The month and year grids, for days far off: the month's name opens the months, the year's the
	// years; a pick goes back down to the days.
	let zoom = $state<'days' | 'months' | 'years'>('days')
	const year = $derived(placeholder.year)
	const decade = $derived(year - (year % 12))
	const monthNames = $derived(Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(locale, { month: 'short' }).format(new Date(2000, i, 1))))
	const zoomCells = $derived(
		zoom === 'months'
			? monthNames.map((name, i) => ({ key: i + 1, name, now: year === Number(today.slice(0, 4)) && i + 1 === Number(today.slice(5, 7)), on: i + 1 === placeholder.month, off: !monthInBounds(year, i + 1) }))
			: Array.from({ length: 12 }, (_, i) => decade + i).map((y) => ({ key: y, name: String(y), now: y === Number(today.slice(0, 4)), on: y === year, off: !yearInBounds(y) })),
	)
	function monthInBounds(y: number, m: number) {
		const first = `${y}-${String(m).padStart(2, '0')}-01`
		const last = dayKey(new Date(y, m, 0))
		return (!max || first <= max) && (!min || last >= min)
	}
	const yearInBounds = (y: number) => (!max || `${y}-01-01` <= max) && (!min || `${y}-12-31` >= min)
	const zoomTitle = $derived(zoom === 'months' ? String(year) : `${decade} – ${decade + 11}`)

	function zoomOut() {
		zoom = zoom === 'days' ? 'months' : 'years'
		tick().then(focusZoom)
	}
	function zoomPick(key: number) {
		if (zoom === 'years') {
			placeholder = placeholder.set({ year: key })
			zoom = 'months'
			tick().then(focusZoom)
		} else {
			placeholder = placeholder.set({ month: key, day: 1 })
			zoom = 'days'
			tick().then(focusDays)
		}
	}
	function focusZoom() {
		root?.querySelector<HTMLElement>('[data-zoom-cell][data-on]')?.focus() ?? root?.querySelector<HTMLElement>('[data-zoom-cell]:not(:disabled)')?.focus()
	}
	/** Arrows move in the 4 × 3 grid of months or years (past its ends, a year or 12 on); Esc goes back to the days. */
	function zoomKeys(e: KeyboardEvent): boolean {
		const el = (e.target as HTMLElement).closest<HTMLElement>('[data-zoom-cell]')
		if (!el) return false
		if (e.key === 'Escape') {
			zoom = 'days'
			tick().then(focusDays)
			return true
		}
		const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key]
		if (!by) return false
		const i = Number(el.dataset.index) + by
		if (i < 0 || i > 11) {
			step(i < 0 ? -1 : 1)
			const j = (i + 12) % 12
			tick().then(() => root?.querySelector<HTMLElement>(`[data-zoom-cell][data-index="${j}"]`)?.focus())
		} else root?.querySelector<HTMLElement>(`[data-zoom-cell][data-index="${i}"]`)?.focus()
		return true
	}

	// The wide panel: presets on the left, two months. A range picker opens with End date on.
	function setWide(on: boolean) {
		wide = on
		zoom = 'days'
		if (on && ranges && !endDate) setEndDate(true)
		tick().then(focusDays)
	}
	const presetList = $derived<RangePreset[]>(
		endDate ? [...RANGE_PRESETS, ...(min ? [{ id: 'all', label: 'All time', range: (t: string): [string, string] => [min!, clampDay(t)] }] : [])] : DAY_PRESETS,
	)
	const presetOn = (p: RangePreset) => {
		const r = p.range(today)
		return !!r && startP?.day === r[0] && (endDate ? endP?.day === r[1] : true)
	}
	function pickPreset(p: RangePreset) {
		const r = p.range(today)
		if (!r) return
		const [a, b] = [clampDay(r[0]), clampDay(r[1])]
		setDay('start', a)
		if (endDate) {
			setDay('end', b)
			active = 'start'
			// Show the range's last month on the right.
			placeholder = calDate(a).set({ day: 1 })
			if (calDate(b).month !== placeholder.month || calDate(b).year !== placeholder.year) placeholder = calDate(b).set({ day: 1 }).subtract({ months: 1 })
		}
	}

	/**
	 * The month's keys Bits leaves out, on a focused day: PageUp / PageDown a month back or on
	 * (Shift: a year), Home / End to the week's first and last day. The day kept in a shorter month
	 * is its last (Jan 31 → Feb 28), and a move stops at min and max.
	 */
	function dayKeys(e: KeyboardEvent): boolean {
		const el = (e.target as HTMLElement).closest<HTMLElement>('[data-bits-day]')
		const from = el?.dataset.value
		if (!from || !isDay(from) || e.metaKey || e.ctrlKey || e.altKey) return false
		let to: string
		if (e.key === 'PageUp' || e.key === 'PageDown') {
			const n = (e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1)
			const d = dayDate(from)
			const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate()
			to = dayKey(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last)))
		} else if (e.key === 'Home' || e.key === 'End') {
			const back = (dayDate(from).getDay() - weekStartsOn + 7) % 7
			to = addDays(from, e.key === 'Home' ? -back : 6 - back)
		} else return false
		to = clampDay(to)
		placeholder = calDate(to)
		tick().then(() => root?.querySelector<HTMLElement>(`[data-bits-day][data-value="${to}"]`)?.focus())
		return true
	}

	function onkeydown(e: KeyboardEvent) {
		if (dayKeys(e) || zoomKeys(e)) {
			e.preventDefault()
			e.stopPropagation()
			return
		}
		// A letter or digit typed on the days starts typing a date in the field ("tomorrow", "nov 30"),
		// as in Notion, where the picker opens on its field.
		if ((e.target as HTMLElement).closest('[data-bits-day]') && e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey && !e.altKey) {
			const field = root?.querySelector<HTMLInputElement>(`[data-testid="date-input-${active}"]`)
			if (field) {
				e.preventDefault()
				e.stopPropagation()
				texts[active] = e.key
				delete errors[active]
				field.focus()
				field.setSelectionRange(1, 1)
				return
			}
		}
		// The days' own keys (Bits moves and picks on them) are the panel's: a table or list around
		// it never sees them (Enter would open the cell's editor again).
		if ((e.target as HTMLElement).closest('[data-bits-day]') && /^(Arrow|Enter$| $)/.test(e.key)) e.stopPropagation()
		if (e.key === 'Escape') {
			e.preventDefault()
			e.stopPropagation()
			onclose?.('escape')
		}
	}

	// The days take the focus when the panel shows (the picked day, else today), once it has drawn,
	// so a popover's own first-field focus doesn't win.
	$effect(() => {
		if (autofocus !== 'grid' || seed) return
		if (!root) return
		const id = requestAnimationFrame(focusDays)
		return () => cancelAnimationFrame(id)
	})

	const focusField = (el: HTMLInputElement) => {
		if (autofocus !== 'field' && !seed) return
		// No scroll: a panel that floats over a value focuses before it's placed, and the page would jump to where it was.
		el.focus({ preventScroll: true })
		el.setSelectionRange(el.value.length, el.value.length)
	}

	/** The range's days, for drawing the band between its ends. */
	const range = $derived(endDate && startP && endP ? { from: startP.day, to: endP.day } : null)
	const rows: Which[] = $derived(endDate ? ['start', 'end'] : ['start'])
	const nameOf = (w: Which) => (endDate ? (w === 'start' ? 'Start date' : 'End date') : label)
	const timeName = (w: Which) => (endDate ? (w === 'start' ? 'Start time' : 'End time') : 'Time')
	// The input's halo shows only for keyboard focus, which needs data-focus-source.
	$effect(() => void installFocusFit())
</script>

{#snippet head(i: number, count: number)}
	{@const first = i === 0}
	{@const last = i === count - 1}
	<div class="parasol-date-head">
		{#if zoom === 'days'}
			{@const shown = placeholder.add({ months: i })}
			<button type="button" class="parasol-date-month parasol-focus" aria-label="{monthLabel(shown)}, pick a month" onclick={zoomOut} data-testid="date-month" {@attach shellTooltip({ text: 'Pick a month or year' })}>
				<span>{monthLabel(shown)}</span><ParasolIcon name="lucide:chevron-down" class="size-3.5 opacity-60" />
			</button>
		{:else}
			<button type="button" class="parasol-date-month parasol-focus" disabled={zoom === 'years'} onclick={zoomOut} data-testid="date-zoom-title">
				<span>{zoomTitle}</span>{#if zoom === 'months'}<ParasolIcon name="lucide:chevron-down" class="size-3.5 opacity-60" />{/if}
			</button>
		{/if}
		{#if first}
			<Button variant="ghost" size="icon-xs" aria-label={stepName(-1)} onclick={() => step(-1)} data-testid="date-prev" {@attach shellTooltip({ text: stepName(-1) })}><ParasolIcon name="lucide:chevron-left" /></Button>
			{#if !wide && !readonly}<Button variant="ghost" size="xs" onclick={pickToday} disabled={!inBounds(today, min, max)} data-testid="date-today">Today</Button>{/if}
		{/if}
		{#if last}
			<Button variant="ghost" size="icon-xs" aria-label={stepName(1)} onclick={() => step(1)} data-testid="date-next" {@attach shellTooltip({ text: stepName(1) })}><ParasolIcon name="lucide:chevron-right" /></Button>
			{#if expandable}
				<Button variant="ghost" size="icon-xs" aria-label={wide ? 'Collapse' : 'Expand'} onclick={() => setWide(!wide)} data-testid="date-expand" {@attach shellTooltip({ text: wide ? 'Show one month' : 'Show two months' })}><ParasolIcon name={wide ? 'lucide:minimize-2' : 'lucide:maximize-2'} /></Button>
			{/if}
		{/if}
	</div>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div bind:this={root} class={cn('parasol-date-panel', surface && 'parasol-date-surface', wide && 'parasol-date-wide', className)} role="group" aria-label={label} data-testid="date-panel" data-readonly={readonly ? '' : undefined} data-wide={wide ? '' : undefined} {onkeydown} {...rest}>
	{#if wide && presets}
		<div class="parasol-date-presets" role="group" aria-label="Presets" data-testid="date-presets">
			{#each presetList as p (p.id)}
				{@const r = p.range(today)}
				<button type="button" class="parasol-date-preset parasol-focus" class:on={presetOn(p)} aria-pressed={presetOn(p)} disabled={!r || !inBounds(clampDay(r[1]), min, max)} onclick={() => pickPreset(p)} data-testid="date-preset">{p.label}</button>
			{/each}
		</div>
	{/if}
	<div class="parasol-date-main">
	{#if fields}
	<div class="parasol-date-fields">
		{#each rows as w (w)}
			<div class="parasol-date-row" class:active={endDate && active === w}>
				<input
					class="parasol-date-input parasol-field-focus"
					type="text"
					bind:value={texts[w]}
					placeholder={w === 'end' ? 'End date' : wide && endDate ? 'Start date' : 'Empty'}
					aria-label={nameOf(w)}
					aria-invalid={errors[w] ? 'true' : undefined}
					aria-describedby={errors[w] ? `${uid}-${w}-error` : undefined}
					autocomplete="off"
					spellcheck="false"
					data-testid="date-input-{w}"
					onfocus={() => (active = w)}
					oninput={() => delete errors[w]}
					onblur={() => readDay(w)}
					onkeydown={(e) => fieldKey(e, w, 'day')}
					{@attach w === 'start' ? focusField : undefined}
				/>
				{#if timeOn && part(w)}
					<input
						class="parasol-date-input parasol-date-time parasol-field-focus"
						type="text"
						bind:value={timeTexts[w]}
						placeholder="Time"
						aria-label={timeName(w)}
						aria-invalid={errors[`${w}-time`] ? 'true' : undefined}
						aria-describedby={errors[`${w}-time`] ? `${uid}-${w}-time-error` : undefined}
						autocomplete="off"
						spellcheck="false"
						data-testid="date-time-{w}"
						onfocus={() => (active = w)}
						onblur={() => readTime(w)}
						onkeydown={(e) => fieldKey(e, w, 'time')}
					/>
				{/if}
			</div>
		{/each}
		{#each rows as w (w)}
			{@const hint = errors[w] ? null : preview(w)}
			{#if errors[w]}<p class="parasol-date-error" id="{uid}-{w}-error" data-testid="date-error">{errors[w]}</p>
			{:else if hint}<p class="parasol-date-preview" aria-live="polite" data-testid="date-preview">{hint}</p>{/if}
			{#if errors[`${w}-time`]}<p class="parasol-date-error" id="{uid}-{w}-time-error" data-testid="date-error">{errors[`${w}-time`]}</p>{/if}
		{/each}
	</div>
	{/if}

	<Cal.CalendarRoot
		type="single"
		bind:value={calValue.get, calValue.set}
		bind:placeholder
		minValue={minCal}
		maxValue={maxCal}
		{weekStartsOn}
		{locale}
		fixedWeeks
		numberOfMonths={wide ? 2 : 1}
		weekdayFormat="short"
		initialFocus={autofocus === 'grid' && !seed}
		calendarLabel={label}
		class="parasol-date-cal"
		data-parasol-date=""
	>
		{#snippet children({ months, weekdays })}
			{#if zoom !== 'days'}
				{@render head(0, 1)}
				<div class="parasol-date-zoom" role="group" aria-label={zoom === 'months' ? `Months of ${year}` : 'Years'} data-testid="date-zoom">
					{#each zoomCells as c, i (c.key)}
						<button
							type="button"
							class="parasol-date-zoom-cell"
							data-zoom-cell=""
							data-index={i}
							data-on={c.on ? '' : undefined}
							data-now={c.now ? '' : undefined}
							tabindex={c.on ? 0 : -1}
							disabled={c.off}
							aria-pressed={c.on}
							onclick={() => zoomPick(c.key)}
							data-testid="date-zoom-cell">{c.name}</button
						>
					{/each}
				</div>
			{:else}
				<div class="parasol-date-months">
					{#each months as month, mi (month.value.toString())}
						<div class="parasol-date-month-box">
							{@render head(mi, months.length)}
							<Cal.Grid look="parasol" class="parasol-date-grid">
								<Cal.GridHead look="parasol">
									<Cal.GridRow look="parasol" class="parasol-date-week">
										{#each weekdays as day (day)}
											<Cal.HeadCell look="parasol" class="parasol-date-weekday">{day.slice(0, 2)}</Cal.HeadCell>
										{/each}
									</Cal.GridRow>
								</Cal.GridHead>
								<Cal.GridBody look="parasol">
									{#each month.weeks as days (days.join())}
										<Cal.GridRow look="parasol" class="parasol-date-week">
											{#each days as date (date.toString())}
												{@const d = date.toString()}
												<Cal.Cell
													look="parasol"
													{date}
													month={month.value}
													class="parasol-date-cell"
													data-range-start={range && d === range.from ? '' : undefined}
													data-range-end={range && d === range.to ? '' : undefined}
													data-in-range={range && d > range.from && d < range.to ? '' : undefined}
												>
													<Cal.Day look="parasol" class="parasol-date-day" data-picked={startP?.day === d || endP?.day === d ? '' : undefined} data-testid="date-day" />
												</Cal.Cell>
											{/each}
										</Cal.GridRow>
									{/each}
								</Cal.GridBody>
							</Cal.Grid>
						</div>
					{/each}
				</div>
			{/if}
		{/snippet}
	</Cal.CalendarRoot>

	{#if ranges || times || clearable || formats || wide}
		<div class="parasol-date-options">
			{#if ranges}
				<label class="parasol-date-option">
					<span>End date</span>
					<Switch checked={endDate} onCheckedChange={setEndDate} aria-label="End date" data-testid="date-end-switch" />
				</label>
			{/if}
			{#if times}
				<label class="parasol-date-option">
					<span>Include time</span>
					<Switch checked={timeOn} onCheckedChange={setTime} aria-label="Include time" data-testid="date-time-switch" />
				</label>
			{/if}
			{#if formats}
				<DropdownMenu.Root>
					<DropdownMenu.Trigger class="parasol-date-format parasol-focus" data-testid="date-format">
						<span>Date format</span>
						<span class="parasol-date-option-value">{DATE_FORMATS.find((f) => f.id === format)?.label}<ParasolIcon name="lucide:chevron-right" class="size-3.5" /></span>
					</DropdownMenu.Trigger>
					<DropdownMenu.Content side={wide ? 'top' : 'right'} align="start" class="min-w-56" data-testid="date-format-menu">
						<DropdownMenu.RadioGroup value={format} onValueChange={(v) => (format = v as DateFormat)}>
							{#each DATE_FORMATS as f (f.id)}
								<DropdownMenu.RadioItem value={f.id} data-testid="date-format-{f.id}">
									<span class="flex-1">{f.label}</span>
									<span class="text-muted-foreground">{formatDay(startP?.day ?? today, locale, f.id)}</span>
								</DropdownMenu.RadioItem>
							{/each}
						</DropdownMenu.RadioGroup>
						{#if times}
							<DropdownMenu.Separator />
							<DropdownMenu.RadioGroup value={timeFormat ?? (ft('13:00').startsWith('13') ? '24' : '12')} onValueChange={(v) => (timeFormat = v as TimeFormat)}>
								{#each TIME_FORMATS as f (f.id)}
									<DropdownMenu.RadioItem value={f.id} data-testid="date-time-format-{f.id}">
										<span class="flex-1">{f.label}</span>
										<span class="text-muted-foreground">{formatTime('13:30', locale, f.id)}</span>
									</DropdownMenu.RadioItem>
								{/each}
							</DropdownMenu.RadioGroup>
						{/if}
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{/if}
			{#if clearable && !wide}
				<button type="button" class="parasol-date-option parasol-date-button parasol-focus" onclick={clear} disabled={!value && !end} data-testid="date-clear">Clear</button>
			{/if}
			{#if wide}
				<div class="parasol-date-actions">
					{#if clearable}<Button variant="ghost" size="sm" onclick={clear} disabled={!value && !end} data-testid="date-clear">Clear</Button>{/if}
					<Button size="sm" onclick={() => onclose?.('done')} data-testid="date-done">Done</Button>
				</div>
			{/if}
		</div>
	{/if}
	</div>
</div>

<style>
	.parasol-date-panel {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		/* Seven 38px days: room for the longest month name beside Today, the arrows and Expand. */
		width: calc((var(--parasol-space-8) + var(--parasol-space-1-5)) * 7 + var(--parasol-space-3) * 2);
		color: var(--popover-foreground);
		font-size: var(--parasol-type-body);
	}
	/* Its own popover surface, when its owner places it (a cell's editor). */
	.parasol-date-surface {
		padding: var(--parasol-space-3) 0 var(--parasol-space-1);
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		box-shadow: var(--parasol-elevation-popover-ring);
	}
	.parasol-date-fields {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-1);
		padding: 0 var(--parasol-space-3);
	}
	.parasol-date-row {
		display: flex;
		gap: var(--parasol-space-1);
	}
	.parasol-date-input {
		flex: 1;
		min-width: 0;
		height: var(--parasol-space-7);
		padding: 0 var(--parasol-space-2);
		/* The kit's text field: no fill of its own (it sits on the panel's surface), the input border. */
		border: 1px solid var(--input);
		border-radius: var(--parasol-radius-6);
		background: transparent;
		color: var(--foreground);
		font: inherit;
		outline: none;
		transition: border-color 120ms;
	}
	@media (hover: hover) {
		.parasol-date-input:hover {
			border-color: var(--input-hover);
		}
	}
	:global(:root[data-focus-source='keyboard']) .parasol-date-input:focus-visible {
		border-color: var(--input-focus);
		box-shadow: 0 0 0 var(--parasol-focus-ring-field-width) var(--parasol-focus-field-ring);
	}
	.parasol-date-input::placeholder {
		color: var(--muted-foreground);
	}
	.parasol-date-time {
		flex: 0 0 calc(var(--parasol-space-12) + var(--parasol-space-8));
	}
	/* The end being picked, in a range. */
	.parasol-date-row.active .parasol-date-input:not(.parasol-date-time) {
		border-color: var(--primary);
	}
	.parasol-date-input[aria-invalid='true'] {
		border-color: var(--destructive);
	}
	.parasol-date-preview {
		margin: 0;
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
	}
	.parasol-date-wide .parasol-date-preview {
		grid-column: 1 / -1;
	}
	.parasol-date-error {
		margin: 0;
		color: var(--destructive-text);
		font-size: var(--parasol-type-caption);
	}
	.parasol-date-head {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-0-5);
		padding: 0 var(--parasol-space-2) var(--parasol-space-1) var(--parasol-space-3);
	}
	/* The month's name: a button that opens the month and year grid. */
	.parasol-date-month {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		min-width: 0;
		height: var(--parasol-space-6);
		margin-inline-start: calc(var(--parasol-space-1) * -1);
		margin-inline-end: auto;
		padding: 0 var(--parasol-space-1);
		border: 0;
		border-radius: var(--parasol-radius-6);
		background: none;
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.parasol-date-month span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	@media (hover: hover) {
		.parasol-date-month:hover:not(:disabled) {
			background: var(--parasol-tint-hover);
		}
	}
	.parasol-date-month:disabled {
		cursor: default;
	}
	.parasol-date-panel :global(.parasol-date-cal) {
		padding: 0 var(--parasol-space-3);
	}
	.parasol-date-main {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		min-width: 0;
	}
	.parasol-date-months {
		display: flex;
		gap: var(--parasol-space-6);
	}
	.parasol-date-month-box {
		flex: 1;
		min-width: 0;
	}
	.parasol-date-month-box .parasol-date-head {
		padding-inline: 0;
	}
	/* The month or year grid: 4 rows of 3, the size of the days. */
	.parasol-date-zoom {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: var(--parasol-space-1);
		padding-bottom: var(--parasol-space-1);
	}
	.parasol-date-zoom-cell {
		height: calc(var(--parasol-space-12) + var(--parasol-space-1));
		border: 0;
		border-radius: var(--parasol-date-day-radius);
		background: none;
		color: var(--parasol-date-day-fg);
		font: inherit;
		cursor: pointer;
	}
	.parasol-date-zoom-cell[data-now]:not([data-on]) {
		background: var(--parasol-date-today-bg);
		color: var(--parasol-date-today-fg);
		font-weight: 600;
	}
	.parasol-date-zoom-cell[data-on] {
		background: var(--parasol-date-selected-bg);
		color: var(--parasol-date-selected-fg);
	}
	.parasol-date-zoom-cell:disabled {
		color: var(--parasol-date-outside-fg);
		opacity: 0.5;
		cursor: default;
	}
	/* focus-ok: the cell's own ring, inside its box like the days'. */
	.parasol-date-zoom-cell:focus-visible {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset-inset);
	}
	.parasol-date-panel :global(.parasol-date-grid) {
		width: 100%;
		border-collapse: collapse;
		margin-bottom: var(--parasol-date-grid-gap);
	}
	.parasol-date-panel :global(.parasol-date-weekday) {
		padding: var(--parasol-date-head-pad);
		color: var(--parasol-date-head-fg);
		font-size: var(--parasol-date-head-text);
		line-height: var(--parasol-date-head-line);
		font-weight: 400;
		text-align: center;
	}
	.parasol-date-panel :global(.parasol-date-cell) {
		position: relative;
		padding: 0;
		text-align: center;
	}
	/* Read-only: the days show a date or range and take no pick. */
	.parasol-date-panel[data-readonly] :global(.parasol-date-day) {
		pointer-events: none;
	}
	/* The band between a range's ends. */
	.parasol-date-panel :global(.parasol-date-cell[data-in-range]),
	.parasol-date-panel :global(.parasol-date-cell[data-range-start]:not([data-range-end])),
	.parasol-date-panel :global(.parasol-date-cell[data-range-end]:not([data-range-start])) {
		background: var(--parasol-date-range-bg);
	}
	.parasol-date-panel :global(.parasol-date-cell[data-range-start]) {
		border-start-start-radius: var(--parasol-date-day-radius);
		border-end-start-radius: var(--parasol-date-day-radius);
	}
	.parasol-date-panel :global(.parasol-date-cell[data-range-end]) {
		border-start-end-radius: var(--parasol-date-day-radius);
		border-end-end-radius: var(--parasol-date-day-radius);
	}
	.parasol-date-panel :global(.parasol-date-day) {
		display: flex;
		align-items: center;
		justify-content: center;
		width: var(--parasol-space-8);
		height: var(--parasol-space-8);
		margin: 0 auto;
		border-radius: var(--parasol-date-day-radius);
		color: var(--parasol-date-day-fg);
		font-size: var(--parasol-date-day-text);
		line-height: var(--parasol-date-day-line);
		cursor: pointer;
		user-select: none;
	}
	@media (hover: hover) {
		.parasol-date-panel :global(.parasol-date-day:hover) {
			background: var(--parasol-date-hover-bg);
		}
	}
	.parasol-date-panel :global(.parasol-date-day[data-outside-month]) {
		color: var(--parasol-date-outside-fg);
	}
	/* Today: its number in red and bold, no fill (--parasol-date-today-*), quieter than the chosen day. */
	.parasol-date-panel :global(.parasol-date-day[data-today]:not([data-picked])) {
		background: var(--parasol-date-today-bg);
		color: var(--parasol-date-today-fg);
		font-weight: 600;
	}
	.parasol-date-panel :global(.parasol-date-day[data-picked]) {
		background: var(--parasol-date-selected-bg);
		color: var(--parasol-date-selected-fg);
	}
	.parasol-date-panel :global(.parasol-date-day[data-disabled]) {
		color: var(--parasol-date-outside-fg);
		opacity: 0.5;
		cursor: default;
		pointer-events: none;
	}
	/* focus-ok: the day's own ring, inside its box so neighbours don't cover it. */
	.parasol-date-panel :global(.parasol-date-day:focus-visible) {
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		outline-offset: var(--parasol-focus-ring-offset-inset);
	}
	.parasol-date-options {
		display: flex;
		flex-direction: column;
		padding: var(--parasol-space-1) var(--parasol-space-1) 0;
		border-top: 1px solid var(--border);
	}
	.parasol-date-option {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: var(--parasol-space-8);
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		cursor: pointer;
	}
	/* Each option is a row the same height, lit on hover like a menu item. */
	@media (hover: hover) {
		.parasol-date-option:hover {
			background: var(--parasol-tint-hover);
		}
	}
	/* The Date format row: the menu's trigger, drawn like the option rows. */
	.parasol-date-options :global(.parasol-date-format) {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--parasol-space-2);
		min-height: var(--parasol-space-8);
		padding: 0 var(--parasol-space-2);
		border: 0;
		border-radius: var(--parasol-radius-6);
		background: none;
		color: inherit;
		font: inherit;
		white-space: nowrap;
		cursor: pointer;
	}
	.parasol-date-options :global(.parasol-date-format[data-state='open']) {
		background: var(--parasol-tint-hover);
	}
	@media (hover: hover) {
		.parasol-date-options :global(.parasol-date-format:hover) {
			background: var(--parasol-tint-hover);
		}
	}
	@media (hover: hover) {
		.parasol-date-preset:hover:not(.on):not(:disabled) {
			background: var(--parasol-tint-hover);
		}
	}
	.parasol-date-option-value {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		color: var(--muted-foreground);
	}
	.parasol-date-button {
		width: 100%;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
	}
	.parasol-date-button:disabled {
		color: var(--muted-foreground);
		cursor: default;
	}
	@media (hover: hover) {
		.parasol-date-button:disabled:hover {
			background: none;
		}
	}
	@media (hover: hover) {
		.parasol-date-panel :global(.parasol-date-zoom-cell:hover:not(:disabled):not([data-on])) {
			background: var(--parasol-date-hover-bg);
		}
	}

	/* The wide panel: presets on the left, two months, the options in one row under them. */
	.parasol-date-wide {
		flex-direction: row;
		gap: 0;
		width: auto;
	}
	.parasol-date-wide .parasol-date-main {
		width: calc(((var(--parasol-space-8) + var(--parasol-space-1-5)) * 7) * 2 + var(--parasol-space-6) + var(--parasol-space-3) * 2);
	}
	.parasol-date-wide .parasol-date-fields {
		display: grid;
		grid-template-columns: 1fr 1fr;
		column-gap: var(--parasol-space-6);
	}
	.parasol-date-wide .parasol-date-error {
		grid-column: 1 / -1;
	}
	.parasol-date-presets {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-0-5);
		width: calc(var(--parasol-space-12) * 3);
		margin-top: calc(var(--parasol-space-3) * -1);
		margin-bottom: calc(var(--parasol-space-1) * -1);
		padding: var(--parasol-space-2);
		border-inline-end: 1px solid var(--border);
	}
	.parasol-date-preset {
		min-height: var(--parasol-space-7);
		padding: 0 var(--parasol-space-2);
		border: 0;
		border-radius: var(--parasol-radius-6);
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.parasol-date-preset.on {
		background: var(--accent);
		color: var(--accent-foreground);
		font-weight: 500;
	}
	.parasol-date-preset:disabled {
		color: var(--muted-foreground);
		cursor: default;
	}
	.parasol-date-wide .parasol-date-options {
		flex-direction: row;
		align-items: center;
		gap: var(--parasol-space-1);
		padding-bottom: var(--parasol-space-1);
	}
	.parasol-date-wide .parasol-date-option {
		gap: var(--parasol-space-2);
	}
	.parasol-date-wide .parasol-date-button {
		width: auto;
	}
	.parasol-date-actions {
		display: flex;
		gap: var(--parasol-space-1);
		margin-inline-start: auto;
		padding-inline-end: var(--parasol-space-2);
	}
</style>
