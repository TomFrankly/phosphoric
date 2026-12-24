/** The `@` menu's hits: dates, typed dates and the app's own source. */
import { describe, expect, it } from 'vitest';
import { dateHits, dateInfo, dayOf, loadNaturalDates, mentionHits, mentionInfo, setMentionSource, typedDate, type MentionSource } from './core';

const NOON = new Date(2026, 10, 19, 12, 0);

describe('date mentions', () => {
	it('offers Today, Now, Tomorrow and Yesterday, filtered by what is typed', () => {
		expect(dateHits('', NOON).map((h) => h.label)).toEqual(['Today', 'Now', 'Tomorrow', 'Yesterday']);
		expect(dateHits('to', NOON).map((h) => h.label)).toEqual(['Today', 'Tomorrow']);
		expect(dateHits('now', NOON).map((h) => h.id)).toEqual(['date:now']);
	});
	it('keeps Today and Now live, and Tomorrow as a fixed day', () => {
		expect(dateHits('tomorrow', NOON)[0].id).toBe('date:2026-11-20');
		expect(dateInfo('date:today', NOON)?.label).toBe(dateInfo('date:today', NOON)?.label);
		expect(dateInfo('date:today', new Date(2026, 11, 1))?.label).not.toBe(dateInfo('date:today', NOON)?.label);
		expect(dayOf(NOON)).toBe('2026-11-19');
	});
	it('reads a typed day', () => {
		expect(dateHits('2026-12-01', NOON)[0].id).toBe('date:2026-12-01');
		expect(dateInfo('date:not-a-day')).toBeNull();
	});
});

describe('typed dates (chrono-node)', () => {
	it('reads a phrase as a day, or a day and time when one is said', async () => {
		await loadNaturalDates();
		expect(typedDate('3pm', NOON)).toBe('date:2026-11-19T15:00');
		expect(typedDate('next friday', NOON)).toMatch(/^date:2026-11-2\d$/);
		expect(typedDate('in 2 weeks', NOON)).toBe('date:2026-12-03');
		expect(dateInfo('date:2026-11-19T15:00')?.icon).toBe('lucide:calendar-clock');
	});
	it('takes only a whole phrase, and puts it first', async () => {
		await loadNaturalDates();
		expect(typedDate('call mom tomorrow', NOON)).toBeNull();
		expect(dateHits('3pm', NOON)[0].id).toBe('date:2026-11-19T15:00');
		// "tomorrow" is already a row: no second one.
		expect(dateHits('tomorrow', NOON).map((h) => h.label)).toEqual(['Tomorrow']);
	});
});

describe('the app source', () => {
	it('adds its things after the dates, and names a gone one by the name it was made with', () => {
		setMentionSource({ search: (q) => (q === 'sp' ? [{ id: 'tile:spikes', label: 'Spikes', group: 'Tile' }] : []), get: (id) => (id === 'tile:spikes' ? { label: 'Spikes' } : null) });
		expect(mentionHits('sp').map((h) => h.id)).toEqual(['tile:spikes']);
		expect(mentionInfo('tile:spikes').label).toBe('Spikes');
		expect(mentionInfo('tile:gone', 'Old name')).toMatchObject({ label: 'Old name', gone: true });
	});
	it('leaves the dates out when the source says dates: false', () => {
		const people: MentionSource = { dates: false, search: () => [{ id: 'person:1', label: 'Ada', group: 'In this thread' }], get: () => null };
		expect(mentionHits('', people).map((h) => h.id)).toEqual(['person:1']);
		expect(mentionHits('', { ...people, dates: true })[0].group).toBe('Date');
	});
});
