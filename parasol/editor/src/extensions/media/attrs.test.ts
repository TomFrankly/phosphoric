// A picture's link (refused when it would run script), Duplicate, and Delete that moves its
// file to the app's trash only when the app can, the file is the app's own, and no other picture
// on the page shows it; when the file can't be moved, the picture stays.
import { describe, expect, it, vi } from 'vitest';
import type { EditorView } from 'prosemirror-view';
import { doc, editorWith, img, p } from '../../testing';
import { undo as undoCommand } from '../history';
import type { MediaPaths } from '../../core/services';
import { deletePicture, duplicateBlock, setPictureLink } from './attrs';
import { canTrash } from './paths';

const undo = (view: EditorView) => undoCommand(view.state, view.dispatch, view);
const paths = (trash?: MediaPaths['trash']): MediaPaths => ({ url: (s) => s, path: (u) => u, ...(trash && { trash }) });
const names = (view: EditorView) => {
	const out: string[] = [];
	view.state.doc.forEach((n) => out.push(n.type.name === 'image' ? `image ${n.attrs.src}` : n.type.name));
	return out;
};

describe('setPictureLink', () => {
	it('stores a link as one undo step, and takes it away', () => {
		const view = editorWith(doc(p('a'), img('media/cat.png'), p('b')));
		expect(setPictureLink(view, 3, ' https://example.org/ ')).toBe(true);
		expect(view.state.doc.child(1).attrs.link).toBe('https://example.org/');
		expect(setPictureLink(view, 3, null)).toBe(true);
		expect(view.state.doc.child(1).attrs.link).toBe(null);
		undo(view);
		expect(view.state.doc.child(1).attrs.link).toBe('https://example.org/');
	});

	it('refuses an address that would run script', () => {
		const view = editorWith(doc(p('a'), img('media/cat.png'), p('b')));
		for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'vbscript:x']) expect(setPictureLink(view, 3, bad)).toBe(false);
		expect(view.state.doc.child(1).attrs.link).toBe(null);
	});
});

describe('duplicateBlock', () => {
	it('puts a copy right after it, selected, in one undo step', () => {
		const view = editorWith(doc(p('a'), img('media/cat.png'), p('b')));
		duplicateBlock(view, 3);
		expect(names(view)).toEqual(['paragraph', 'image media/cat.png', 'image media/cat.png', 'paragraph']);
		expect(view.state.selection.from).toBe(4);
		undo(view);
		expect(names(view)).toEqual(['paragraph', 'image media/cat.png', 'paragraph']);
	});
});

describe('canTrash', () => {
	it('is the app’s own files, never a web, data or blob address', () => {
		const trash = paths(async () => true);
		expect(canTrash('media/cat.png', trash)).toBe(true);
		expect(canTrash('Pictures/My cat.png', trash)).toBe(true);
		for (const src of ['https://example.com/cat.png', 'http://x/cat.png', '//example.com/cat.png', 'data:image/png;base64,AAAA', 'blob:http://localhost/1', 'file:///etc/passwd', '']) expect(canTrash(src, trash), src).toBe(false);
		expect(canTrash('media/cat.png', paths())).toBe(false);
	});
});

describe('deletePicture', () => {
	it('moves the file to the app’s trash, then takes the picture out (one undo step)', async () => {
		const trash = vi.fn(async () => true);
		const view = editorWith(doc(p('a'), img('media/cat.png'), p('b')));
		expect(await deletePicture(view, 3, paths(trash))).toBe(true);
		expect(trash).toHaveBeenCalledWith('media/cat.png');
		expect(names(view)).toEqual(['paragraph', 'paragraph']);
		undo(view);
		expect(names(view)).toEqual(['paragraph', 'image media/cat.png', 'paragraph']);
	});

	it('keeps the picture when the file wasn’t moved (refused, or the move failed)', async () => {
		for (const trash of [async () => false, async () => Promise.reject(new Error('no'))]) {
			const view = editorWith(doc(p('a'), img('media/cat.png'), p('b')));
			expect(await deletePicture(view, 3, paths(trash))).toBe(false);
			expect(names(view)).toEqual(['paragraph', 'image media/cat.png', 'paragraph']);
		}
	});

	it('only takes it out without `trash`, for a web address, or when another picture shows the same file', async () => {
		const trash = vi.fn(async () => true);
		for (const [v, ps] of [
			[editorWith(doc(p('a'), img('media/cat.png'), p('b'))), paths()],
			[editorWith(doc(p('a'), img('https://example.com/cat.png'), p('b'))), paths(trash)],
			[editorWith(doc(p('a'), img('media/cat.png'), img('media/cat.png'))), paths(trash)],
		] as const) {
			expect(await deletePicture(v, 3, ps)).toBe(true);
			expect(v.state.doc.childCount).toBe(2);
		}
		expect(trash).not.toHaveBeenCalled();
	});

	it('takes out the right picture when the page changed while the file moved', async () => {
		let done!: (moved: boolean) => void;
		const view = editorWith(doc(p('a'), img('media/cat.png'), p('b')));
		const deleting = deletePicture(view, 3, paths(() => new Promise((r) => (done = r))));
		view.dispatch(view.state.tr.insertText('more ', 1));
		done(true);
		expect(await deleting).toBe(true);
		expect(names(view)).toEqual(['paragraph', 'paragraph']);
		expect(view.state.doc.child(0).textContent).toBe('more a');
	});
});
