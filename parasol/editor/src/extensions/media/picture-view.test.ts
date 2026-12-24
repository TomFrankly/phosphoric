// The picture in the editor: resizing from a side handle (one undo step), captions
// typed under it (one undo step, gone when left empty, Enter and Escape leave), and the selected
// ring that waits for a click or a pause.
import { NodeSelection, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { doc, editorWith, img, p } from '../../testing';
import { undo as undoCommand } from '../history';
import { POINTER_GRACE_MS, SETTLE_MS } from './selected-look';

const picture = (view: EditorView) => view.dom.querySelector('.ref-picture') as HTMLElement;
const image = (view: EditorView) => view.state.doc.child(1);
const selectPicture = (view: EditorView) => view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 3)));
const pointer = (type: string, at: { x?: number; id?: number } = {}) => {
	const e = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: at.x ?? 0 });
	Object.defineProperty(e, 'pointerId', { value: at.id ?? 1 });
	return e;
};
const undo = (view: EditorView) => undoCommand(view.state, view.dispatch, view);

describe('the selected look', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it('a selection the keyboard made shows its ring only once it stays', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		selectPicture(view);
		expect(picture(view).classList.contains('is-selected')).toBe(false);
		vi.advanceTimersByTime(SETTLE_MS);
		expect(picture(view).classList.contains('is-selected')).toBe(true);
	});

	it('arrowing past a picture never shows it', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		selectPicture(view);
		vi.advanceTimersByTime(SETTLE_MS / 2);
		view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, view.state.doc.content.size - 1)));
		vi.advanceTimersByTime(SETTLE_MS * 2);
		expect(picture(view).classList.contains('is-selected')).toBe(false);
	});

	it('a click shows it at once', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		picture(view).dispatchEvent(pointer('pointerdown'));
		selectPicture(view);
		expect(picture(view).classList.contains('is-selected')).toBe(true);
	});

	it('a click long before doesn’t count', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		picture(view).dispatchEvent(pointer('pointerdown'));
		vi.advanceTimersByTime(POINTER_GRACE_MS + 50);
		selectPicture(view);
		expect(picture(view).classList.contains('is-selected')).toBe(false);
	});
});

describe('resizing', () => {
	const rect = (width: number) => () => ({ width, height: 100, left: 0, top: 0, right: width, bottom: 100, x: 0, y: 0, toJSON() {} }) as DOMRect;
	const drag = (view: EditorView, side: 'left' | 'right', to: number) => {
		(picture(view).querySelector('.ref-picture-frame') as HTMLElement).getBoundingClientRect = rect(400);
		picture(view).getBoundingClientRect = rect(800);
		const handle = picture(view).querySelector(`.ref-resize-${side}`) as HTMLElement;
		handle.dispatchEvent(pointer('pointerdown', { x: 600 }));
		handle.dispatchEvent(pointer('pointermove', { x: (600 + to) / 2 }));
		handle.dispatchEvent(pointer('pointermove', { x: to }));
		return handle;
	};

	it('stores the width as a percent, once, when the pointer lets go', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		const handle = drag(view, 'right', 650);
		expect(image(view).attrs.width).toBeNull();
		handle.dispatchEvent(pointer('pointerup', { x: 650 }));
		expect(image(view).attrs.width).toBe(62.5);
		expect((picture(view).querySelector('.ref-picture-box') as HTMLElement).style.width).toBe('62.5%');
		undo(view);
		expect(image(view).attrs.width).toBeNull();
	});

	it('the left handle grows it when dragged left', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		drag(view, 'left', 550).dispatchEvent(pointer('pointerup', { x: 550 }));
		expect(image(view).attrs.width).toBe(62.5);
	});

	// A picture whose attribute block gives its width in pixels (an imported page's
	// `{align=right width=300}`) keeps pixels: a percent written over them changed what the site shows.
	const withBlock = (view: EditorView, attributes: string) => view.dispatch(view.state.tr.setNodeMarkup(3, null, { ...image(view).attrs, attributes }));

	it('a picture sized in pixels stays in pixels, its height scaled with it', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		withBlock(view, '{align=right width=300 height=200}');
		view.dom.getBoundingClientRect = rect(800);
		drag(view, 'right', 650).dispatchEvent(pointer('pointerup', { x: 650 }));
		expect(image(view).attrs.width).toBeNull();
		expect(image(view).attrs.attributes).toBe('{align=right width=500 height=333}');
		undo(view);
		expect(image(view).attrs.attributes).toBe('{align=right width=300 height=200}');
	});

	it('keeps a width written with px as px, centered or not', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		withBlock(view, '{width=300px}');
		drag(view, 'left', 550).dispatchEvent(pointer('pointerup', { x: 550 }));
		expect(image(view).attrs.width).toBeNull();
		expect(image(view).attrs.attributes).toBe('{width=500px}');
	});

	it('a percent in the block is still the picture’s own width', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		withBlock(view, '{align=left}');
		view.dom.getBoundingClientRect = rect(800);
		drag(view, 'right', 650).dispatchEvent(pointer('pointerup', { x: 650 }));
		expect(image(view).attrs.width).toBe(62.5);
		expect(image(view).attrs.attributes).toBe('{align=left}');
	});

	it('Escape puts it back', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		drag(view, 'right', 700);
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		expect(image(view).attrs.width).toBeNull();
		expect((picture(view).querySelector('.ref-picture-box') as HTMLElement).style.width).toBe('');
	});
});

describe('captions', () => {
	const field = (view: EditorView) => picture(view).querySelector('.ref-caption') as HTMLElement;
	const typeCaption = (view: EditorView, text: string) => {
		field(view).textContent = text;
		field(view).dispatchEvent(new Event('input', { bubbles: true }));
	};
	const open = (view: EditorView) => (picture(view).querySelector('.ref-picture-caption-button') as HTMLButtonElement).click();

	it('none until asked for; the Caption button opens the field', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		expect(field(view).hidden).toBe(true);
		open(view);
		expect(field(view).hidden).toBe(false);
		expect(document.activeElement).toBe(field(view));
	});

	it('stored as it is typed, all in one undo step', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		open(view);
		typeCaption(view, 'The');
		typeCaption(view, 'The canvas');
		expect(image(view).attrs.caption).toBe('The canvas');
		field(view).blur();
		undo(view);
		expect(image(view).attrs.caption).toBeNull();
	});

	it('left empty, it is gone', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		open(view);
		typeCaption(view, 'x');
		typeCaption(view, '  ');
		field(view).blur();
		expect(image(view).attrs.caption).toBeNull();
		expect(field(view).hidden).toBe(true);
	});

	it('Enter leaves it for a new paragraph under the picture, trimmed', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		open(view);
		typeCaption(view, 'Hello ');
		field(view).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
		expect(image(view).attrs.caption).toBe('Hello');
		expect(view.state.doc.child(2).type.name).toBe('paragraph');
		expect(view.state.doc.child(2).content.size).toBe(0);
		expect(view.state.selection.from).toBe(view.state.doc.child(0).nodeSize + image(view).nodeSize + 1);
	});

	it('Escape leaves it with the picture selected', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		open(view);
		typeCaption(view, 'Hi');
		field(view).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
		expect(view.state.selection).toBeInstanceOf(NodeSelection);
		expect(view.state.doc.childCount).toBe(3);
	});

	it('a stored caption shows under the picture', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		view.dispatch(view.state.tr.setNodeMarkup(3, null, { ...image(view).attrs, caption: 'Kept' }));
		expect(field(view).hidden).toBe(false);
		expect(field(view).textContent).toBe('Kept');
	});
});

describe('loading', () => {
	const tag = (view: EditorView) => picture(view).querySelector('img') as HTMLImageElement;

	it('loads lazily and decodes off the main thread', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		expect(tag(view).getAttribute('loading')).toBe('lazy');
		expect(tag(view).getAttribute('decoding')).toBe('async');
		expect(tag(view).hasAttribute('srcset')).toBe(false);
	});

	it('keeps its space when the app knows its size, and offers the app’s copies', () => {
		const view = editorWith(doc(p('a<>'), img('m/a.jpg'), p('b')), {
			editor: {
				services: {
					mediaPaths: {
						url: (src) => `/files/${src}`,
						path: (url) => url.replace('/files/', ''),
						size: (src) => (src === 'm/a.jpg' ? { width: 1600, height: 900 } : null),
						srcset: (src) => `/files/${src}?w=650 650w, /files/${src}?w=1300 1300w`,
					},
				},
			},
		});
		expect(picture(view).hasAttribute('data-reserved')).toBe(true);
		expect(picture(view).style.getPropertyValue('--ref-picture-w')).toBe('1600');
		expect(picture(view).style.getPropertyValue('--ref-picture-h')).toBe('900');
		expect(tag(view).getAttribute('srcset')).toBe('/files/m/a.jpg?w=650 650w, /files/m/a.jpg?w=1300 1300w');
		expect(tag(view).getAttribute('sizes')).toBe('auto, 100vw');
		expect(tag(view).getAttribute('src')).toBe('/files/m/a.jpg');
	});

	it('reads its size from its attribute block, and keeps nothing without one', () => {
		const view = editorWith(doc(p('a<>'), img(), p('b')));
		expect(picture(view).hasAttribute('data-reserved')).toBe(false);
		view.dispatch(view.state.tr.setNodeMarkup(3, null, { ...image(view).attrs, attributes: '{width=800 height=600}' }));
		expect(picture(view).hasAttribute('data-reserved')).toBe(true);
		expect(picture(view).style.getPropertyValue('--ref-picture-h')).toBe('600');
		view.dispatch(view.state.tr.setNodeMarkup(3, null, { ...image(view).attrs, attributes: '{width=800}' }));
		expect(picture(view).hasAttribute('data-reserved')).toBe(false);
		expect(picture(view).style.getPropertyValue('--ref-picture-w')).toBe('');
	});
});
