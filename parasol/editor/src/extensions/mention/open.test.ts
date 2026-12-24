// A click on a mention goes to its thing through the source, with how the click asked:
// ⌘ or Ctrl, or a middle-click, a new tab; ⌥ a peek; a plain click `{}`. A date goes nowhere.
import { describe, expect, it, vi } from 'vitest';
import { doc, editorWith, mention, p } from '../../testing';
import type { MentionSource } from './core';

function setup() {
	const open = vi.fn();
	const source: MentionSource = { search: () => [], get: (id) => ({ label: id }), open };
	const view = editorWith(doc(p('See ', mention('page:starry', 'Starry Night'), ' and ', mention('date:2026-12-18', 'Today'))), { editor: { services: { mentions: source } } });
	const chip = (id: string) => view.dom.querySelector<HTMLElement>(`.pm-mention[data-mention="${id}"]`)!;
	const click = (id: string, init: MouseEventInit = {}, type = 'click') => {
		const e = new MouseEvent(type, { bubbles: true, cancelable: true, detail: 1, ...init });
		chip(id).dispatchEvent(e);
		return e.defaultPrevented;
	};
	return { open, click, view };
}

describe('a click on a mention', () => {
	it('opens its thing, saying how', () => {
		const { open, click } = setup();
		expect(click('page:starry')).toBe(true);
		expect(open).toHaveBeenLastCalledWith('page:starry', {});
		click('page:starry', { metaKey: true });
		expect(open).toHaveBeenLastCalledWith('page:starry', { newTab: true });
		click('page:starry', { button: 1 }, 'auxclick');
		expect(open).toHaveBeenLastCalledWith('page:starry', { newTab: true });
		click('page:starry', { altKey: true });
		expect(open).toHaveBeenLastCalledWith('page:starry', { peek: true });
		expect(open).toHaveBeenCalledTimes(4);
	});

	it('not a date, a Shift+click or a double-click’s second click', () => {
		const { open, click } = setup();
		expect(click('date:2026-12-18')).toBe(false);
		click('page:starry', { shiftKey: true });
		click('page:starry', { detail: 2 });
		expect(open).not.toHaveBeenCalled();
	});
});
