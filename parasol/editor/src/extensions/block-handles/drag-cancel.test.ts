// A block drag is called off when the window loses focus or the pointer leaves it, as on Escape.
import { describe, expect, it, vi } from 'vitest';
import { doc, editorWith, p } from '../../testing';
import { BlockDrag } from './drag';

function startDrag() {
	const view = editorWith(doc(p('a'), p('b<>')));
	const host = view.dom.parentElement!;
	const line = document.createElement('div');
	host.append(line);
	const cancel = vi.fn();
	const drag = new BlockDrag(view, host, line, [0], false, 0, false, cancel);
	return { drag, host, cancel };
}

describe('a block drag is called off', () => {
	it('on Escape (as before)', () => {
		const { drag, cancel } = startDrag();
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		expect(cancel).toHaveBeenCalledTimes(1);
		drag.end();
	});

	it('when the window loses focus (⌘-Tab mid-drag)', () => {
		const { drag, cancel } = startDrag();
		window.dispatchEvent(new FocusEvent('blur'));
		expect(cancel).toHaveBeenCalledTimes(1);
		drag.end();
	});

	it('when the pointer leaves the window, not when it only moves between the page’s elements', () => {
		const { drag, host, cancel } = startDrag();
		host.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body }));
		expect(cancel).not.toHaveBeenCalled();
		host.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: null }));
		expect(cancel).toHaveBeenCalledTimes(1);
		drag.end();
	});

	it('once it has ended, leaving the window does nothing more', () => {
		const { drag, cancel } = startDrag();
		drag.end();
		expect(drag.set).toEqual([0]);
		window.dispatchEvent(new FocusEvent('blur'));
		document.dispatchEvent(new MouseEvent('mouseout', { relatedTarget: null }));
		expect(cancel).not.toHaveBeenCalled();
		expect(document.querySelector('.pm-dragging')).toBeNull();
	});
});
