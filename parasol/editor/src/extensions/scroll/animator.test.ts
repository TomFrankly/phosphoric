/**
 * The retargeting animator: one run per scroller, a new scroll extends the target, reduced
 * motion jumps, a wheel stops it, a scroll from elsewhere is never pulled back, a lagging run
 * catches up, and a nudge moves it along. Frames are driven by hand.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ahead, animateBy, catchUp, nudge, scrolling, stopScroll } from './animator';

let frames: Array<FrameRequestCallback | null> = [];
let now = 0;

/** Runs the next frame `ms` later. */
function frame(ms = 16) {
	now += ms;
	const pending = frames;
	frames = [];
	pending.forEach((cb) => cb?.(now));
}

function scroller(top = 0, height = 5000, client = 500) {
	const el = document.createElement('div');
	let scrollTop = top;
	Object.defineProperty(el, 'scrollHeight', { value: height });
	Object.defineProperty(el, 'clientHeight', { value: client });
	Object.defineProperty(el, 'scrollTop', { get: () => scrollTop, set: (v: number) => (scrollTop = v) });
	el.scrollTo = ((opts: ScrollToOptions) => (scrollTop = opts.top ?? scrollTop)) as typeof el.scrollTo;
	return el;
}

let reduce = false;

beforeEach(() => {
	frames = [];
	now = 0;
	reduce = false;
	vi.spyOn(performance, 'now').mockImplementation(() => now);
	vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
	vi.stubGlobal('cancelAnimationFrame', (id: number) => {
		frames[id - 1] = null;
	});
	vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduce') }));
});

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe('animateBy', () => {
	it('eases to the target and returns its duration', () => {
		const el = scroller();
		expect(animateBy(el, 300, 150)).toBe(150);
		frame(50);
		expect(el.scrollTop).toBeGreaterThan(100);
		expect(el.scrollTop).toBeLessThan(300);
		frame(100);
		expect(el.scrollTop).toBe(300);
		expect(scrolling(el)).toBe(false);
	});

	it('extends a running scroll instead of restarting it (a held arrow key)', () => {
		const el = scroller();
		animateBy(el, 100, 150);
		frame(75);
		const mid = el.scrollTop;
		expect(ahead(el)).toBeCloseTo(100 - mid);
		animateBy(el, 100, 150);
		// Still one run, carrying on from where the page is, heading for 200.
		frame(16);
		expect(el.scrollTop).toBeGreaterThan(mid);
		frame(200);
		expect(el.scrollTop).toBe(200);
	});

	it('never aims past the ends of the scroll range', () => {
		const el = scroller(4400);
		animateBy(el, 1000, 150);
		frame(200);
		expect(el.scrollTop).toBe(4500);
		animateBy(el, -9000, 0);
		expect(el.scrollTop).toBe(0);
	});

	it('jumps with reduced motion or a duration of 0', () => {
		reduce = true;
		const el = scroller();
		expect(animateBy(el, 300, 150)).toBe(0);
		expect(el.scrollTop).toBe(300);
		expect(frames).toHaveLength(0);
	});

	it('a jump during a run lands from where the run was heading', () => {
		const el = scroller();
		animateBy(el, 100, 150);
		frame(30);
		animateBy(el, 50, 0);
		expect(el.scrollTop).toBe(150);
		expect(scrolling(el)).toBe(false);
	});

	it('stops when the reader turns the wheel', () => {
		const el = scroller();
		animateBy(el, 300, 150);
		frame(30);
		const at = el.scrollTop;
		el.dispatchEvent(new Event('wheel'));
		frame(200);
		expect(el.scrollTop).toBe(at);
		expect(scrolling(el)).toBe(false);
	});

	it('stopScroll leaves the page where it is', () => {
		const el = scroller();
		animateBy(el, 300, 150);
		frame(30);
		stopScroll(el);
		expect(ahead(el)).toBe(0);
	});
});

describe('a scroll from elsewhere', () => {
	it('is never pulled back: past the target, the run stops there', () => {
		const el = scroller();
		animateBy(el, 100, 150);
		frame(16);
		el.scrollTop = 400; // the browser kept a fast caret in view
		frame(16);
		expect(el.scrollTop).toBe(400);
		expect(scrolling(el)).toBe(false);
		// A new step measures from where the page is now, not the old target.
		expect(ahead(el)).toBe(0);
	});

	it('short of the target, the run carries on from there', () => {
		const el = scroller();
		animateBy(el, 300, 150);
		frame(16);
		el.scrollTop = 100;
		frame(16);
		frame(16);
		expect(el.scrollTop).toBeGreaterThan(100);
		frame(300);
		expect(el.scrollTop).toBe(300);
	});
});

describe('catchUp', () => {
	it('jumps a lagging run on towards its target, never past it', () => {
		const el = scroller();
		animateBy(el, 300, 150);
		catchUp(el, 120);
		expect(el.scrollTop).toBe(120);
		expect(ahead(el)).toBe(180);
		catchUp(el, 1000);
		expect(el.scrollTop).toBe(300);
		catchUp(el, -50);
		expect(el.scrollTop).toBe(300);
	});
});

describe('nudge', () => {
	it('scrolls at once and moves a running animation along with it', () => {
		const el = scroller();
		animateBy(el, 100, 150);
		frame(16);
		const before = el.scrollTop;
		nudge(el, 40);
		expect(el.scrollTop).toBeCloseTo(before + 40);
		frame(200);
		expect(el.scrollTop).toBe(140);
	});

	it('stops at the ends of the range', () => {
		const el = scroller(10);
		nudge(el, -50);
		expect(el.scrollTop).toBe(0);
	});
});
