// The `/` menu ranks its matches, knows short aliases and offers only what fits the line.
import { describe, expect, it } from 'vitest';
import type { SlashItem } from '../../core/extension';
import { columns, column, doc, editorWith, p, table, td, tr } from '../../testing';
import { slashMatches, type MenuState, type SlashState } from './menus';
import { rankSlash, SLASH_QUERY, slashRank } from './slash-rank';

const ids = (items: { id: string }[]) => items.map((i) => i.id);
/** The `/` menu's rows for a query typed at the caret, as PageEditor asks for them. */
function menu(tagged: Parameters<typeof editorWith>[0], query: string) {
	const view = editorWith(tagged);
	const to = view.state.selection.from;
	return ids(slashMatches(view.state, query, { from: to - query.length - 1, to }));
}

describe('ranking', () => {
	const item = (id: string, label: string, words = '', aliases?: string[]) => ({ id, label, words, aliases });

	it('an alias typed whole, then a name that starts with the query, then an alias it starts, then a later word, then inside the name, then search words', () => {
		expect(slashRank(item('h1', 'Heading 1', '', ['#']), 'h1')).toBe(6);
		expect(slashRank(item('h1', 'Heading 1', '', ['#']), '#')).toBe(6);
		expect(slashRank(item('h1', 'Heading 1'), 'head')).toBe(5);
		expect(slashRank(item('rule', 'Divider', '', ['hr', '---']), '--')).toBe(4);
		expect(slashRank(item('bullet', 'Bulleted list'), 'list')).toBe(3);
		expect(slashRank(item('bullet', 'Bulleted list'), 'leted')).toBe(2);
		expect(slashRank(item('image', 'Image', 'image photo'), 'photo')).toBe(1);
		expect(slashRank(item('h2', 'Heading 2'), 'hd2')).toBe(0.5);
		expect(slashRank(item('todo', 'To-do list'), 'td')).toBe(0.5);
	});

	it('search words match from a word’s start: /to doesn’t find Image through “photo”', () => {
		expect(slashRank(item('image', 'Image', 'image photo screenshot'), 'to')).toBe(0);
		expect(slashRank(item('h2', 'Heading 2'), 'ea2')).toBe(0);
	});

	it('equal matches keep the menu’s order', () => {
		const items = [item('a', 'Table'), item('b', 'To-do list'), item('c', 'Toggle'), item('d', 'Text')];
		expect(ids(rankSlash(items, 't'))).toEqual(['a', 'b', 'c', 'd']);
		expect(ids(rankSlash(items, ''))).toEqual(['a', 'b', 'c', 'd']);
	});

	it('a query may hold the Markdown marks aliases use', () => {
		for (const q of ['#', '##', '-', '*', '---', '[]', '>', '```', '1.', 'h1']) expect(SLASH_QUERY.test(q), q).toBe(true);
		for (const q of ['(', '!', '%', '"']) expect(SLASH_QUERY.test(q), q).toBe(false);
	});
});

describe('the page’s / menu', () => {
	it('/h puts the headings first; /hd2 finds Heading 2; /td finds the to-do list', () => {
		expect(menu(doc(p('/h<>')), 'h').slice(0, 3)).toEqual(['h1', 'h2', 'h3']);
		expect(menu(doc(p('/hd2<>')), 'hd2')[0]).toBe('h2');
		expect(menu(doc(p('/td<>')), 'td')[0]).toBe('todo');
	});

	it('short aliases: /ul, /-, /ol, /1., /[], /---, /hr, /```, /p, /#', () => {
		const first = (q: string) => menu(doc(p(`/${q}<>`)), q)[0];
		expect([first('ul'), first('-'), first('ol'), first('1.'), first('[]'), first('---'), first('hr'), first('```'), first('p'), first('#'), first('##')]).toEqual([
			'bullet',
			'bullet',
			'ordered',
			'ordered',
			'todo',
			'rule',
			'rule',
			'code',
			'text',
			'h1',
			'h2',
		]);
	});

	it('/to lists the to-do list and toggle, not Image', () => {
		expect(menu(doc(p('/to<>')), 'to')).not.toContain('image');
		expect(menu(doc(p('/to<>')), 'to').slice(0, 2)).toEqual(['todo', 'toggle']);
	});

	it('only what fits the line: no columns inside a column', () => {
		expect(menu(doc(p('/col<>')), 'col')).toContain('columns-2');
		expect(menu(doc(columns(column(p('/col<>')), column(p('b')))), 'col')).not.toContain('columns-2');
	});

	it('a row that takes the line’s place shows only on a line with nothing else (emptyLine)', async () => {
		const { setHostSlashItems } = await import('../../core/runtime');
		const wide: SlashItem = { id: 'wide', label: 'Wide block', hint: '', words: '', run: () => true, emptyLine: true };
		setHostSlashItems([wide]);
		try {
			expect(menu(doc(p('/wi<>')), 'wi')).toContain('wide');
			expect(menu(doc(p('some words /wi<>')), 'wi')).not.toContain('wide');
		} finally {
			setHostSlashItems([]);
		}
	});

	it('a table cell has no / menu of blocks at all (as before)', () => {
		// slashState refuses it; slashMatches itself still lists rows, so this only checks the table row hides in a table.
		const view = editorWith(doc(table(tr(td(p('a<>'))))));
		expect(ids(slashMatches(view.state, 'tab', { from: view.state.selection.from, to: view.state.selection.from }))).not.toContain('table');
	});
});

describe('typing an alias keeps the menu open', () => {
	it('/---, /# and /[] open the / menu with that query', () => {
		for (const q of ['---', '#', '[]', '```']) {
			let slash: SlashState | null = null;
			const view = editorWith(doc(p('<>')), { editor: { onmenus: (s: MenuState) => (slash = s.slash) } });
			view.focus();
			// Typed straight into the text, as the menu reads it (no input rule runs on a / line).
			view.dispatch(view.state.tr.insertText(`/${q}`));
			expect((slash as SlashState | null)?.query, q).toBe(q);
		}
	});
});

