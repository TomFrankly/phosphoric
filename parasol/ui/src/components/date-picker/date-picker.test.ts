// DatePicker and DatePanel: typed dates, the month's keys, Today, Clear, End date, Include time,
// min and max. Values are text (`YYYY-MM-DD`, `YYYY-MM-DDTHH:mm`).
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import DatePanel from './date-panel.svelte'
import DatePicker from './date-picker.svelte'
import { addDays, daysBetween, formatDate, formatDay, loadDateParser, parseTime, parseTypedDate, RANGE_PRESETS, splitDate, todayKey } from './dates'

afterEach(cleanup)
// The reader for typed phrases loads on first use (the panel starts it as it opens); these read at once.
beforeAll(() => loadDateParser())

const NOW = new Date(2026, 10, 23, 15, 0)

describe('dates', () => {
	it('reads typed dates', () => {
		expect(parseTypedDate('2026-11-12', NOW)).toEqual({ day: '2026-11-12', time: null })
		expect(parseTypedDate('2026-11-12T09:30', NOW)).toEqual({ day: '2026-11-12', time: '09:30' })
		expect(parseTypedDate('Nov 12, 2026', NOW)).toEqual({ day: '2026-11-12', time: null })
		expect(parseTypedDate('Dec 3', NOW)).toEqual({ day: '2026-12-03', time: null })
		expect(parseTypedDate('tomorrow', NOW)).toEqual({ day: '2026-11-24', time: null })
		expect(parseTypedDate('today 3pm', NOW)).toEqual({ day: '2026-11-23', time: '15:00' })
		expect(parseTypedDate('Nov 12 2026 9:30 am', NOW)).toEqual({ day: '2026-11-12', time: '09:30' })
		expect(parseTypedDate('not a date', NOW)).toBeNull()
		// Natural phrases (chrono-node) and short forms.
		expect(parseTypedDate('tom', NOW)).toEqual({ day: '2026-11-24', time: null })
		expect(parseTypedDate('tmrw 9am', NOW)).toEqual({ day: '2026-11-24', time: '09:00' })
		expect(parseTypedDate('in 3 weeks', NOW)?.day).toBe('2026-12-14')
		expect(parseTypedDate('3 days ago', NOW)?.day).toBe('2026-11-20')
		expect(parseTypedDate('fri', NOW)?.day).toBe('2026-11-27')
		expect(parseTypedDate('dec 1 to dec 3', NOW)).toBeNull()
	})

	it('reads typed times', () => {
		expect(parseTime('9')).toBe('09:00')
		expect(parseTime('9:30 PM')).toBe('21:30')
		expect(parseTime('12am')).toBe('00:00')
		expect(parseTime('21:05')).toBe('21:05')
		expect(parseTime('930')).toBe('09:30')
		expect(parseTime('noon')).toBe('12:00')
		expect(parseTime('25:00')).toBeNull()
		expect(parseTime('13pm')).toBeNull()
	})

	it('splits, steps and shows values', () => {
		expect(splitDate('2026-11-12')).toEqual({ day: '2026-11-12', time: null })
		expect(splitDate('2026-11-12T08:05')).toEqual({ day: '2026-11-12', time: '08:05' })
		expect(splitDate('2026-02-30')).toBeNull()
		expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
		expect(daysBetween('2026-03-07', '2026-03-10')).toBe(3)
		expect(formatDate('2026-11-12', 'en-US')).toBe('Nov 12, 2026')
		expect(formatDate('2026-11-12T21:30', 'en-US')).toBe('Nov 12, 2026 9:30 PM')
	})
})

const day = (n: number) => screen.getAllByTestId('date-day').find((d) => d.textContent?.trim() === String(n) && !d.hasAttribute('data-outside-month'))!

describe('formats and presets', () => {
	it('shows a day in each format, and reads Day/Month/Year as written', () => {
		expect(formatDay('2026-11-03', 'en-US', 'short')).toBe('Nov 3, 2026')
		expect(formatDay('2026-11-03', 'en-US', 'full')).toBe('November 3, 2026')
		expect(formatDay('2026-11-03', 'en-US', 'mdy')).toBe('11/03/2026')
		expect(formatDay('2026-11-03', 'en-US', 'dmy')).toBe('03/11/2026')
		expect(formatDay('2026-11-03', 'en-US', 'ymd')).toBe('2026/11/03')
		expect(formatDay('2026-11-24', 'en-US', 'relative', NOW)).toBe('Tomorrow')
		expect(formatDay('2026-11-26', 'en-US', 'relative', NOW)).toBe('Thursday')
		expect(formatDate('2026-11-24T21:05', 'en-US', 'ymd', '24')).toBe('2026/11/24 21:05')
		expect(parseTypedDate('03/11/2026', NOW, 'dmy')?.day).toBe('2026-11-03')
		expect(parseTypedDate('03/11/2026', NOW, 'mdy')?.day).toBe('2026-03-11')
	})

	it('works out preset ranges from today', () => {
		const r = Object.fromEntries(RANGE_PRESETS.map((p) => [p.id, p.range('2026-11-23')]))
		expect(r['7d']).toEqual(['2026-11-17', '2026-11-23'])
		expect(r['1m']).toEqual(['2026-10-01', '2026-10-31'])
		expect(r['3m']).toEqual(['2026-08-01', '2026-10-31'])
		expect(r.mtd).toEqual(['2026-11-01', '2026-11-23'])
		expect(r.qtd).toEqual(['2026-10-01', '2026-11-23'])
		expect(r.ytd).toEqual(['2026-01-01', '2026-11-23'])
	})
})

describe('DatePanel', () => {
	it('shows the value in its typed field and the month it falls in', () => {
		render(DatePanel, { value: '2026-11-12', locale: 'en-US' })
		expect((screen.getByTestId('date-input-start') as HTMLInputElement).value).toBe('Nov 12, 2026')
		expect(screen.getByTestId('date-month').textContent).toBe('November 2026')
		expect(day(12).hasAttribute('data-picked')).toBe(true)
	})

	it('`fields={false}` leaves the typed fields out and keeps the month, for an owner with its own field', async () => {
		const onchange = vi.fn()
		render(DatePanel, { value: '2026-11-12', locale: 'en-US', fields: false, onchange })
		expect(screen.queryByTestId('date-input-start')).toBeNull()
		expect(screen.getByTestId('date-month').textContent).toBe('November 2026')
		expect(day(12).hasAttribute('data-picked')).toBe(true)
		await fireEvent.click(day(20))
		expect(onchange).toHaveBeenLastCalledWith({ value: '2026-11-20', end: null })
		// A letter typed on the days has no field to go to, and breaks nothing.
		await fireEvent.keyDown(day(20), { key: 't' })
		expect(screen.queryByTestId('date-input-start')).toBeNull()
	})

	it('`readonly` shows a range and takes no pick: no Today, the days and their keys change nothing, the month still steps', async () => {
		const onchange = vi.fn()
		const onclose = vi.fn()
		render(DatePanel, { value: '2026-11-09', end: '2026-11-15', endDate: true, fields: false, readonly: true, clearable: false, times: false, locale: 'en-US', onchange, onclose })
		expect(screen.getByTestId('date-panel').hasAttribute('data-readonly')).toBe(true)
		expect(screen.queryByTestId('date-today')).toBeNull()
		expect(day(9).closest('[data-range-start]')).not.toBeNull()
		expect(day(15).closest('[data-range-end]')).not.toBeNull()
		expect(day(12).closest('[data-in-range]')).not.toBeNull()
		expect(day(16).closest('[data-in-range]')).toBeNull()
		await fireEvent.click(day(20))
		await fireEvent.keyDown(day(20), { key: 'Enter' })
		expect(onchange).not.toHaveBeenCalled()
		expect(onclose).not.toHaveBeenCalled()
		expect(day(9).hasAttribute('data-picked')).toBe(true)
		await fireEvent.click(screen.getByTestId('date-next'))
		expect(screen.getByTestId('date-month').textContent).toBe('December 2026')
	})

	it('`month` opens on that day\'s month instead of the value\'s', async () => {
		render(DatePanel, { value: '2023-12-06', end: '2026-12-06', endDate: true, month: '2026-12-06', locale: 'en-US' })
		await tick()
		await tick()
		expect(screen.getByTestId('date-month').textContent).toBe('December 2026')
		expect(day(6).closest('[data-range-end]')).not.toBeNull()
		expect(day(1).closest('[data-in-range]')).not.toBeNull()
		cleanup()
		// Something that isn't a day is ignored.
		render(DatePanel, { value: '2026-11-12', month: 'soon', locale: 'en-US' })
		await tick()
		expect(screen.getByTestId('date-month').textContent).toBe('November 2026')
	})

	it('a click on a day picks it and asks to close', async () => {
		const onchange = vi.fn()
		const onclose = vi.fn()
		render(DatePanel, { value: '2026-11-12', locale: 'en-US', onchange, onclose })
		await fireEvent.click(day(20))
		expect(onchange).toHaveBeenLastCalledWith({ value: '2026-11-20', end: null })
		expect(onclose).toHaveBeenCalledWith('pick')
	})

	it('picking the picked day again keeps it', async () => {
		const onchange = vi.fn()
		render(DatePanel, { value: '2026-11-12', locale: 'en-US', onchange })
		await fireEvent.click(day(12))
		expect(onchange).toHaveBeenLastCalledWith({ value: '2026-11-12', end: null })
	})

	it('Enter in the typed field reads it', async () => {
		const onchange = vi.fn()
		const onclose = vi.fn()
		render(DatePanel, { value: null, locale: 'en-US', onchange, onclose })
		const field = screen.getByTestId('date-input-start')
		await fireEvent.input(field, { target: { value: 'Mar 4 2027' } })
		await fireEvent.keyDown(field, { key: 'Enter' })
		expect(onchange).toHaveBeenLastCalledWith({ value: '2027-03-04', end: null })
		expect(onclose).toHaveBeenCalledWith('enter')
		expect(screen.getByTestId('date-month').textContent).toBe('March 2027')
	})

	it('says why it can’t read a typed date, and keeps the panel open', async () => {
		const onclose = vi.fn()
		render(DatePanel, { value: null, locale: 'en-US', onclose })
		const field = screen.getByTestId('date-input-start')
		await fireEvent.input(field, { target: { value: 'soonish' } })
		await fireEvent.keyDown(field, { key: 'Enter' })
		expect(onclose).not.toHaveBeenCalled()
		expect(field.getAttribute('aria-invalid')).toBe('true')
		expect(screen.getByTestId('date-error').textContent).toMatch(/Type a date/)
	})

	it('keeps to min and max', async () => {
		const onchange = vi.fn()
		render(DatePanel, { value: '2026-11-12', min: '2026-11-10', max: '2026-11-20', locale: 'en-US', onchange })
		expect(day(5).hasAttribute('data-disabled')).toBe(true)
		expect(day(25).hasAttribute('data-disabled')).toBe(true)
		const field = screen.getByTestId('date-input-start')
		await fireEvent.input(field, { target: { value: 'Nov 25 2026' } })
		await fireEvent.keyDown(field, { key: 'Enter' })
		expect(onchange).not.toHaveBeenCalled()
		expect(screen.getByTestId('date-error').textContent).toBe('Pick a day from Nov 10, 2026 to Nov 20, 2026')
	})

	it('Today picks today', async () => {
		const onchange = vi.fn()
		render(DatePanel, { value: '2020-01-01', locale: 'en-US', onchange })
		await fireEvent.click(screen.getByTestId('date-today'))
		expect(onchange).toHaveBeenLastCalledWith({ value: todayKey(), end: null })
	})

	it('Clear empties it', async () => {
		const onchange = vi.fn()
		const onclose = vi.fn()
		render(DatePanel, { value: '2026-11-12', locale: 'en-US', onchange, onclose })
		await fireEvent.click(screen.getByTestId('date-clear'))
		expect(onchange).toHaveBeenLastCalledWith({ value: null, end: null })
		expect(onclose).toHaveBeenCalledWith('clear')
	})

	it('Include time gives the date a time, typed in its own field', async () => {
		const onchange = vi.fn()
		render(DatePanel, { value: '2026-11-12', locale: 'en-US', onchange })
		await fireEvent.click(screen.getByTestId('date-time-switch'))
		expect(onchange).toHaveBeenLastCalledWith({ value: '2026-11-12T09:00', end: null })
		const time = screen.getByTestId('date-time-start')
		await fireEvent.input(time, { target: { value: '4:15 pm' } })
		await fireEvent.keyDown(time, { key: 'Enter' })
		expect(onchange).toHaveBeenLastCalledWith({ value: '2026-11-12T16:15', end: null })
	})

	it('End date picks a start, then an end, in order', async () => {
		const onchange = vi.fn()
		const onclose = vi.fn()
		render(DatePanel, { value: '2026-11-12', ranges: true, locale: 'en-US', onchange, onclose })
		await fireEvent.click(screen.getByTestId('date-end-switch'))
		await tick()
		expect(screen.getByTestId('date-input-end')).toBeTruthy()
		// The end is next: a day before the start swaps them.
		await fireEvent.click(day(9))
		expect(onchange).toHaveBeenLastCalledWith({ value: '2026-11-09', end: '2026-11-12' })
		expect(onclose).toHaveBeenCalledWith('pick')
		expect(day(10).closest('td')?.hasAttribute('data-in-range')).toBe(true)
	})

	it('PageUp / PageDown move a month (the month’s last day when it’s shorter), Home / End to the week’s ends', async () => {
		render(DatePanel, { value: '2027-01-31', locale: 'en-US' })
		await fireEvent.keyDown(day(31), { key: 'PageDown' })
		await tick()
		expect(screen.getByTestId('date-month').textContent).toBe('February 2027')
		expect(document.activeElement?.getAttribute('data-value')).toBe('2027-02-28')
		await fireEvent.keyDown(document.activeElement!, { key: 'Home' })
		await tick()
		expect(document.activeElement?.getAttribute('data-value')).toBe('2027-02-28')
		await fireEvent.keyDown(document.activeElement!, { key: 'End' })
		await tick()
		expect(document.activeElement?.getAttribute('data-value')).toBe('2027-03-06')
		await fireEvent.keyDown(document.activeElement!, { key: 'PageUp', shiftKey: true })
		await tick()
		expect(screen.getByTestId('date-month').textContent).toBe('March 2026')
	})

	it('the month’s name opens the months, then the years, for days far off', async () => {
		render(DatePanel, { value: '2026-11-12', locale: 'en-US' })
		await fireEvent.click(screen.getByTestId('date-month'))
		expect(screen.getByTestId('date-zoom-title').textContent).toBe('2026')
		await fireEvent.click(screen.getByTestId('date-zoom-title'))
		expect(screen.getByTestId('date-zoom-title').textContent).toBe('2016 – 2027')
		await fireEvent.click(screen.getByTestId('date-prev'))
		await fireEvent.click(screen.getByRole('button', { name: '2009' }))
		await fireEvent.click(screen.getByRole('button', { name: 'Mar' }))
		expect(screen.getByTestId('date-month').textContent).toBe('March 2009')
		// The keys: arrows in the grid, Esc back to the days.
		await fireEvent.click(screen.getByTestId('date-month'))
		await tick()
		const on = screen.getByRole('button', { name: 'Mar' })
		await fireEvent.keyDown(on, { key: 'ArrowDown' })
		expect(document.activeElement?.textContent).toBe('Jun')
		await fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
		expect(screen.getByTestId('date-month').textContent).toBe('March 2009')
	})

	it('Expand shows two months with presets; a preset picks its range', async () => {
		vi.useFakeTimers({ toFake: ['Date'] })
		vi.setSystemTime(NOW)
		const onchange = vi.fn()
		render(DatePanel, { ranges: true, expandable: true, locale: 'en-US', onchange })
		await fireEvent.click(screen.getByTestId('date-expand'))
		expect(screen.getByTestId('date-panel').hasAttribute('data-wide')).toBe(true)
		expect(screen.getAllByTestId('date-month')).toHaveLength(2)
		await fireEvent.click(screen.getByRole('button', { name: 'Last 7 days' }))
		expect(onchange).toHaveBeenLastCalledWith({ value: '2026-11-17', end: '2026-11-23' })
		expect(screen.getByRole('button', { name: 'Last 7 days' }).getAttribute('aria-pressed')).toBe('true')
		vi.useRealTimers()
	})

	it('Esc asks to close', async () => {
		const onclose = vi.fn()
		render(DatePanel, { value: null, onclose })
		await fireEvent.keyDown(screen.getByTestId('date-panel'), { key: 'Escape' })
		expect(onclose).toHaveBeenCalledWith('escape')
	})

	it('a seed goes in the typed field', () => {
		render(DatePanel, { value: null, seed: '12' })
		const field = screen.getByTestId('date-input-start') as HTMLInputElement
		expect(field.value).toBe('12')
		expect(document.activeElement).toBe(field)
	})
})

describe('DatePicker', () => {
	it('shows the date on its button, or the placeholder', () => {
		render(DatePicker, { value: '2026-11-12', label: 'Due date', locale: 'en-US' })
		expect(screen.getByTestId('date-picker').textContent?.trim()).toBe('Nov 12, 2026')
		expect(screen.getByTestId('date-picker').getAttribute('aria-label')).toBe('Due date: Nov 12, 2026')
		cleanup()
		render(DatePicker, { value: null, label: 'Due date' })
		expect(screen.getByTestId('date-picker').textContent?.trim()).toBe('Pick a date')
	})

	it('opens the month and closes on a pick', async () => {
		render(DatePicker, { value: '2026-11-12', label: 'Due date', locale: 'en-US' })
		await fireEvent.click(screen.getByTestId('date-picker'))
		await tick()
		await fireEvent.click(day(14))
		await tick()
		expect(screen.queryByTestId('date-panel')).toBeNull()
		expect(screen.getByTestId('date-picker').textContent?.trim()).toBe('Nov 14, 2026')
	})
})

// Today is one shape everywhere (a red number, no fill), quieter than the chosen day's fill,
// and a wide panel keeps a margin from the window's edges.
describe('a range\'s band', () => {
	// The band is drawn by one rule on the days between the ends and on the ends themselves.
	it('fills the days between the ends, and the ends, with the range color', () => {
		const css = readFileSync(join(__dirname, 'date-panel.svelte'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
		const rule = css.split('}').find((r) => r.includes('[data-in-range]'))!
		expect(rule).toContain('background: var(--parasol-date-range-bg)')
		expect(rule).toContain('[data-range-start]:not([data-range-end])')
		expect(rule).toContain('[data-range-end]:not([data-range-start])')
		expect(rule).not.toContain('pointer-events')
		// Read-only stops picks on the days, and only that.
		const ro = css.split('}').find((r) => r.includes('[data-readonly]'))!
		expect(ro).toContain('pointer-events: none')
		expect(ro).not.toContain('data-in-range')
	})
})

describe('today and the window edge', () => {
	const read = (f: string) => readFileSync(join(__dirname, f), 'utf8')

	it('marks today with its number only, never a fill like the chosen day', () => {
		const kit = read('../../../styles/kit.css')
		expect(kit).toMatch(/--parasol-date-today-bg:\s*transparent;/)
		expect(kit).toMatch(/--parasol-date-today-fg:\s*var\(--destructive-text\);/)
		const tact = JSON.parse(read('../../../../tokens/tokens/semantic/tact.json'))
		expect(tact.tact['today-fill'].$value).toBe('transparent')
		// The calendar view's today is the same: no fill behind the number.
		for (const f of ['../../../../views/src/calendar/Calendar.svelte', '../../../../views/src/calendar/TimeGrid.svelte']) {
			const rule = read(f).match(/\.today \.dv-(?:cal|tg)-num \{[^}]*\}/)?.[0] ?? ''
			expect(rule).toContain('var(--destructive-text)')
			expect(rule).not.toContain('background')
		}
	})

	it('popovers keep 8px from the window edges, like the menus', () => {
		expect(read('../popover/popover-content.svelte')).toMatch(/collisionPadding = 8,/)
	})
})

describe('dates typed in words', () => {
	it('reads the everyday phrases', () => {
		// NOW is Monday, Nov 23, 2026.
		const day = (t: string) => parseTypedDate(t, NOW)?.day
		expect(day('today')).toBe('2026-11-23')
		expect(day('Tomorrow')).toBe('2026-11-24')
		expect(day('yesterday')).toBe('2026-11-22')
		expect(day('next monday')).toBe('2026-11-30')
		expect(day('in 3 days')).toBe('2026-11-26')
		expect(day('friday')).toBe('2026-11-27')
		expect(day('nov 30')).toBe('2026-11-30')
	})

	it('a letter typed on the days goes into the field, and what it will set shows before Enter', async () => {
		const onchange = vi.fn()
		render(DatePanel, { value: null, locale: 'en-US', onchange })
		await tick()
		const day = document.querySelector<HTMLElement>('[data-bits-day][tabindex="0"]')!
		day.focus()
		await fireEvent.keyDown(day, { key: 't' })
		const input = screen.getByTestId('date-input-start') as HTMLInputElement
		expect(document.activeElement).toBe(input)
		expect(input.value).toBe('t')
		await fireEvent.input(input, { target: { value: 'tomorrow' } })
		await tick()
		const t = new Date()
		t.setDate(t.getDate() + 1)
		expect(screen.getByTestId('date-preview')).toHaveTextContent(String(t.getDate()))
		expect(onchange).not.toHaveBeenCalled()
	})
})
