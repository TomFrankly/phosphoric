// The block grip shows only when it is fully in view, with 4px to spare above and below.
import { describe, expect, it } from 'vitest';
import { gripInView } from './handles';

/** A scroll pane showing window pixels `top` to `top + height`. */
function pane(top: number, height: number) {
	const el = document.createElement('div');
	el.getBoundingClientRect = () => new DOMRect(0, top, 600, height);
	Object.defineProperty(el, 'clientHeight', { value: height });
	Object.defineProperty(el, 'clientTop', { value: 0 });
	return el;
}

describe('gripInView', () => {
	it('inside the pane with room to spare: shown', () => {
		expect(gripInView(200, 222, pane(100, 400))).toBe(true);
		expect(gripInView(104, 126, pane(100, 400))).toBe(true);
	});

	it('half under the pane’s top (a sticky header above it) or its bottom: not shown', () => {
		expect(gripInView(90, 112, pane(100, 400))).toBe(false);
		expect(gripInView(102, 124, pane(100, 400))).toBe(false);
		expect(gripInView(480, 502, pane(100, 400))).toBe(false);
	});

	it('with no scroll pane, the window is the edge', () => {
		expect(gripInView(2, 24, null)).toBe(false);
		expect(gripInView(10, 32, null)).toBe(true);
		expect(gripInView(window.innerHeight - 20, window.innerHeight + 2, null)).toBe(false);
	});
});
