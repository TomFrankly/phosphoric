<script lang="ts">
	import type { ComponentProps } from "svelte";
	import type Calendar from "./calendar.svelte";
	import CalendarMonthSelect from "./calendar-month-select.svelte";
	import CalendarYearSelect from "./calendar-year-select.svelte";
	import { DateFormatter, getLocalTimeZone, type DateValue } from "@internationalized/date";

	let {
		captionLayout,
		months,
		monthFormat,
		years,
		yearFormat,
		month,
		locale,
		placeholder = $bindable(),
		monthIndex = 0,
	}: {
		/** The month and year as text (`label`), or as dropdowns: both, months only or years only. */
		captionLayout: ComponentProps<typeof Calendar>["captionLayout"];
		/** The months the month dropdown lists. */
		months: ComponentProps<typeof CalendarMonthSelect>["months"];
		/** How month names are written, e.g. `long` or `short`. */
		monthFormat: ComponentProps<typeof CalendarMonthSelect>["monthFormat"];
		/** The years the year dropdown lists. */
		years: ComponentProps<typeof CalendarYearSelect>["years"];
		/** How years are written, e.g. `numeric`. */
		yearFormat: ComponentProps<typeof CalendarYearSelect>["yearFormat"];
		/** The month this caption names. */
		month: DateValue;
		/** The calendar's placeholder date (which month it shows); picking a month or year moves it. */
		placeholder: DateValue | undefined;
		/** The locale month and year names are written in, e.g. `en-US`. */
		locale: string;
		/** This month's position among the months shown (0 for the first), so picking a month keeps the others after it. Default: 0. */
		monthIndex: number;
	} = $props();

	function formatYear(date: DateValue) {
		const dateObj = date.toDate(getLocalTimeZone());
		if (typeof yearFormat === "function") return yearFormat(dateObj.getFullYear());
		return new DateFormatter(locale, { year: yearFormat }).format(dateObj);
	}

	function formatMonth(date: DateValue) {
		const dateObj = date.toDate(getLocalTimeZone());
		if (typeof monthFormat === "function") return monthFormat(dateObj.getMonth() + 1);
		return new DateFormatter(locale, { month: monthFormat }).format(dateObj);
	}
</script>

{#snippet MonthSelect()}
	<CalendarMonthSelect
		{months}
		{monthFormat}
		value={month.month}
		onchange={(e) => {
			if (!placeholder) return;
			const v = Number.parseInt(e.currentTarget.value);
			const newPlaceholder = placeholder.set({ month: v });
			placeholder = newPlaceholder.subtract({ months: monthIndex });
		}}
	/>
{/snippet}

{#snippet YearSelect()}
	<CalendarYearSelect {years} {yearFormat} value={month.year} />
{/snippet}

{#if captionLayout === "dropdown"}
	{@render MonthSelect()}
	{@render YearSelect()}
{:else if captionLayout === "dropdown-months"}
	{@render MonthSelect()}
	{#if placeholder}
		{formatYear(placeholder)}
	{/if}
{:else if captionLayout === "dropdown-years"}
	{#if placeholder}
		{formatMonth(placeholder)}
	{/if}
	{@render YearSelect()}
{:else}
	{formatMonth(month)} {formatYear(month)}
{/if}
