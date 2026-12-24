/**
 * The scroll arithmetic: block steps, the undo reveal, centring and its duration.
 */
import { describe, expect, it } from 'vitest';
import { centreDelta, centreDuration, revealDelta, stepDelta } from './geometry';

const view = { top: 0, bottom: 800 };
const s = (top: number, bottom: number) => ({ top, bottom });

describe('stepDelta', () => {
	it('stays put while the caret is 48px or more in from both edges', () => {
		expect(stepDelta(s(200, 220), s(180, 240), view)).toBe(0);
		expect(stepDelta(s(48, 68), s(48, 100), view)).toBe(0);
		expect(stepDelta(s(732, 752), s(700, 752), view)).toBe(0);
	});

	it('brings the whole block below into view with 48px to spare, not just the line', () => {
		// The caret's first line is 2px past the margin; its block is three lines tall.
		expect(stepDelta(s(734, 754), s(734, 794), view)).toBe(794 - 752);
	});

	it('brings the whole block above into view the same way', () => {
		expect(stepDelta(s(30, 50), s(-10, 50), view)).toBe(-(48 + 10));
	});

	it('works in a view that starts lower on the page', () => {
		expect(stepDelta(s(120, 140), s(120, 140), s(100, 500))).toBe(-28);
	});

	it('follows only the caret in a block taller than the view (a long code block)', () => {
		expect(stepDelta(s(760, 780), s(-500, 2000), view)).toBe(780 - 752);
		expect(stepDelta(s(20, 40), s(-500, 2000), view)).toBe(-28);
	});

	it('goes as far as it takes for a caret far off screen', () => {
		expect(stepDelta(s(1200, 1220), s(1200, 1220), view)).toBe(1220 - 752);
		expect(stepDelta(s(-400, -380), s(-400, -380), view)).toBe(-448);
	});

	it("never scrolls the caret's line out past the other edge", () => {
		// A block that fits only just: the step stops with the caret line 48px below the top.
		expect(stepDelta(s(760, 780), s(60, 790), view)).toBeLessThanOrEqual(760 - 48);
	});

	it('keeps half a short view for the caret', () => {
		// 100px tall: the margin shrinks to 25px.
		expect(stepDelta(s(70, 80), null, s(0, 100))).toBe(5);
	});
});

describe('revealDelta', () => {
	it('stays put while the caret shows at all', () => {
		expect(revealDelta(s(0, 20), view)).toBe(0);
		expect(revealDelta(s(780, 800), view)).toBe(0);
	});

	it('lands the caret 30% in from the edge it came past', () => {
		expect(revealDelta(s(900, 920), view)).toBe(920 - 800 + 240);
		expect(revealDelta(s(-100, -80), view)).toBe(-100 - 240);
	});
});

describe('centring', () => {
	it("puts the target's middle at the view's middle, even when in view", () => {
		expect(centreDelta(s(100, 120), view)).toBe(110 - 400);
		expect(centreDelta(s(390, 410.5), view)).toBe(0);
	});

	it('takes 120ms + 7√px, between 120 and 350ms', () => {
		expect(centreDuration(0)).toBe(120);
		expect(centreDuration(400)).toBe(120 + 140);
		expect(centreDuration(-400)).toBe(260);
		expect(centreDuration(100_000)).toBe(350);
	});
});
