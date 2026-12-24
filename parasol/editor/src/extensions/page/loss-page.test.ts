// A page inside a page, held by a block nobody can see: what a key does to it.
import { expect, it } from 'vitest';
import { pagesService, Tree, type TreeNode } from '@parasolui/tree';
import { undo } from '../history';
import { doc, editorWith, p, page, press, summary, toggle } from '../../testing';

function home(blocks: Parameters<typeof editorWith>[0]) {
	const tree = new Tree<TreeNode>([
		{ id: 'home', parent: null, order: 'V', kind: 'page', title: 'Home' },
		{ id: 'child', parent: 'home', order: 'V', kind: 'page', title: 'Child' },
	]);
	const view = editorWith(blocks, { editor: { page: 'home', services: { pages: pagesService(tree) } } });
	return { view, kids: () => tree.children('home').map((n) => n.id) };
}

it('only the break after a closed toggle’s title deleted: the page the toggle hides stays out of the trash', () => {
	const { view, kids } = home(doc(toggle(summary('Title<a>'), page('child', 'Child')), p('<b>next')));
	press(view, 'Backspace');
	expect(kids()).toEqual(['child']);
});
it('undo takes it out of the trash again', () => {
	const { view, kids } = home(doc(toggle(summary('Title<a>'), page('child', 'Child')), p('<b>next')));
	press(view, 'Backspace');
	undo(view.state, view.dispatch, view);
	expect(kids()).toEqual(['child']);
});
