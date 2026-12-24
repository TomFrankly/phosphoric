// Which selected blocks share a box, how far two neighbors' boxes may reach toward each other, and
// that the layer comes and goes with what's selected. The drawn boxes themselves are measured in a
// browser (apps/catalog/tests/editor-selection.spec.ts): jsdom lays nothing out.
import { afterEach, describe, expect, it } from 'vitest';
import { docContainer } from '../model/blocks';
import { bullet, cleanup, doc, editorWith, h2, p } from '../testing';
import { BOX_GAP, blockRuns, sharedReach, showBoxes } from './block-boxes';

afterEach(cleanup);

describe('blockRuns', () => {
	const c = () => docContainer(editorWith(doc(bullet('0'), bullet(1, '1'), bullet(2, '2'), p(1, '3'), bullet('4'), p('5'), bullet(1, '6'))).state.doc);
	it('a block and the selected blocks nested under it are one run', () => {
		expect(blockRuns(c(), [0, 1, 2, 3, 4, 5, 6])).toEqual([[0, 1, 2, 3], [4], [5, 6]]);
	});
	it('nested blocks selected without their parent start at the first of them', () => {
		expect(blockRuns(c(), [1, 2, 3])).toEqual([[1, 2], [3]]);
		expect(blockRuns(c(), [2, 3])).toEqual([[2], [3]]);
	});
	it('a block that isn’t selected breaks a run', () => {
		expect(blockRuns(c(), [0, 2])).toEqual([[0], [2]]);
	});
});

it('neighbors share the space between them and leave a sliver', () => {
	expect(sharedReach(3, 3, 10)).toBe(3);
	expect(sharedReach(1, 1, 4)).toBe(1);
	for (const [a, b, gap] of [[3, 3, 6], [3, 1, 4], [1, 3, 4], [3, 3, 0], [-1, 3, 2]]) expect(gap - sharedReach(a, b, gap) - sharedReach(b, a, gap), `${a} ${b} ${gap}`).toBeGreaterThanOrEqual(BOX_GAP);
});

it('the layer is there only while a name shows boxes, beside the editor and not in it', async () => {
	const view = editorWith(doc(h2('a'), p('b')));
	const layers = () => document.querySelectorAll('.pm-block-boxes').length;
	showBoxes(view, 'one', []);
	await Promise.resolve();
	expect(layers()).toBe(0);
	showBoxes(view, 'one', [0]);
	showBoxes(view, 'two', [0]);
	await Promise.resolve();
	expect(layers()).toBe(1);
	expect(view.dom.querySelector('.pm-block-boxes')).toBeNull();
	showBoxes(view, 'one', []);
	await Promise.resolve();
	expect(layers()).toBe(1);
	showBoxes(view, 'two', []);
	expect(layers()).toBe(0);
	expect(view.dom.parentElement!.classList.contains('pm-has-boxes')).toBe(false);
});
