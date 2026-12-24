// watchNear: one IntersectionObserver per distance, shared by every block, and a block that stops
// watching is let go of (the observer's callback never holds a block: a callback made in watchNear's
// own scope held the first block, and its whole page, for the life of the tab).
import v8 from 'node:v8';
import { runInNewContext } from 'node:vm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

type Entry = { target: Element; isIntersecting: boolean };
const made: FakeIO[] = [];
class FakeIO {
	targets = new Set<Element>();
	constructor(
		public callback: (entries: Entry[]) => void,
		public options: IntersectionObserverInit,
	) {
		made.push(this);
	}
	observe(el: Element) {
		this.targets.add(el);
	}
	unobserve(el: Element) {
		this.targets.delete(el);
	}
	disconnect() {
		this.targets.clear();
	}
}

const real = globalThis.IntersectionObserver;
beforeAll(() => {
	globalThis.IntersectionObserver = FakeIO as unknown as typeof IntersectionObserver;
});
afterAll(() => {
	globalThis.IntersectionObserver = real;
});

describe('watchNear', () => {
	it('shares one observer per distance and tells each block about itself', async () => {
		const { watchNear } = await import('./playback');
		const a = document.createElement('div');
		const b = document.createElement('div');
		const fa = vi.fn();
		const fb = vi.fn();
		const stopA = watchNear(a, '100% 0px', fa);
		const stopB = watchNear(b, '100% 0px', fb);
		const io = made.find((o) => o.options.rootMargin === '100% 0px')!;
		expect(made.filter((o) => o.options.rootMargin === '100% 0px')).toHaveLength(1);
		expect(io.options).toMatchObject({ scrollMargin: '100% 0px' });
		io.callback([{ target: b, isIntersecting: true }]);
		expect(fb).toHaveBeenCalledWith(true);
		expect(fa).not.toHaveBeenCalled();
		stopA();
		stopB();
		expect(io.targets.size).toBe(0);
		// A block that stopped watching hears nothing more.
		io.callback([{ target: a, isIntersecting: true }]);
		expect(fa).not.toHaveBeenCalled();
	});

	it('lets go of the first block it watched once that block stops watching', async () => {
		const { watchNear } = await import('./playback');
		v8.setFlagsFromString('--expose-gc');
		const gc = runInNewContext('gc') as () => void;
		let ref: WeakRef<Element> | null = null;
		(() => {
			// The first watcher at this distance makes the observer.
			const el = document.createElement('div');
			ref = new WeakRef(el);
			watchNear(el, '7% 0px', () => {})();
		})();
		for (let i = 0; i < 5 && ref!.deref(); i++) {
			await new Promise((r) => setTimeout(r, 0));
			gc();
		}
		expect(ref!.deref()).toBeUndefined();
	});
});
