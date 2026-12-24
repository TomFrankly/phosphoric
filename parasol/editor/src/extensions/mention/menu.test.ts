// Ways into a mention besides `@`: `[[` (Link to page, no dates) and the `/` menu's Mention a page;
// a chip for a thing the viewer can't see (the source's placeholder); chips drawn again on rename.
import { afterEach, describe, expect, it } from 'vitest';
import type { EditorView } from 'prosemirror-view';
import { doc, editorWith, p, type } from '../../testing';
import { runMention, runSlash, slashMatches, slashState } from '../menus';
import { toMarkdown } from '../../markdown';
import { mentionHits, mentionInfo, onMentionSource, redrawMentions, setMentionSource, type MentionSource } from './core';

const TASKS: MentionSource = {
	search: (q) => [{ id: 'task:t1', label: 'Fix the drawer', group: 'Tasks', icon: 'lucide:square-check' }].filter((h) => h.label.toLowerCase().includes(q)),
	get: (id) => (id === 'task:t1' ? { label: 'Fix the drawer', icon: 'lucide:square-check' } : null),
};

function focused(tagged: Parameters<typeof editorWith>[0], mentions: MentionSource = TASKS): EditorView {
	const view = editorWith(tagged, { editor: { services: { mentions } } });
	view.focus();
	return view;
}

afterEach(() => setMentionSource({ search: () => [], get: () => null }));

describe('[[ (Link to page)', () => {
	it('opens the mention menu anywhere in a line, with what follows as the query', () => {
		const view = focused(doc(p('See<>')));
		type(view, '[[fix');
		const s = slashState(view, null);
		expect(s).toMatchObject({ kind: 'mention', trigger: '[[', query: 'fix' });
		expect(view.state.doc.textBetween(s!.from, s!.to)).toBe('[[fix');
		// No dates: the app's things only.
		expect(mentionHits(s!.query, TASKS, { dates: false }).map((h) => h.id)).toEqual(['task:t1']);
		expect(mentionHits('', TASKS).some((h) => h.id.startsWith('date:'))).toBe(true);
	});

	it('a single [ or a [[ followed by two spaces is no menu', () => {
		const view = focused(doc(p('<>')));
		type(view, 'a [b');
		expect(slashState(view, null)).toBeNull();
		type(view, ' [[x  ');
		expect(slashState(view, null)).toBeNull();
	});

	it('picking puts the chip in place of [[query and a ]] typed after it', () => {
		const view = focused(doc(p('See [[fix<>]] now')));
		const s = slashState(view, null)!;
		runMention(view, s, TASKS.search('fix')[0]);
		const para = view.state.doc.firstChild!;
		expect(para.child(1).type.name).toBe('mention');
		expect(para.child(1).attrs).toMatchObject({ id: 'task:t1', label: 'Fix the drawer' });
		expect(para.textContent).toBe('See @Fix the drawer now');
		expect(toMarkdown(view.state.doc).trim()).toBe('See [@Fix the drawer](mention:task:t1) now');
	});
});

describe('the / menu’s Mention a page', () => {
	it('is found by /mention and /link to page', () => {
		const view = focused(doc(p('/mention<>')));
		expect(slashMatches(view.state, 'mention', { from: 1, to: 9 })[0].id).toBe('mention');
		expect(slashMatches(view.state, 'link to page', null)[0].id).toBe('mention');
	});

	it('types the @ that opens the mention menu, with a space before it against a word', () => {
		const view = focused(doc(p('Done/mention<>')));
		const at = view.state.selection.from;
		const item = slashMatches(view.state, 'mention', null)[0];
		runSlash(view, { kind: 'block', query: 'mention', from: at - 8, to: at, box: { left: 0, right: 0, top: 0, bottom: 0 } }, item);
		expect(view.state.doc.textContent).toBe('Done @');
		expect(slashState(view, null)).toMatchObject({ kind: 'mention', trigger: '@', query: '' });
	});
});

describe('a mention of something gone or hidden', () => {
	it('shows the source’s placeholder, not the name it was made with', () => {
		const hidden: MentionSource = { ...TASKS, missing: () => ({ label: 'No access', icon: 'lucide:lock', tip: 'You can’t see this page' }) };
		expect(mentionInfo('task:t9', 'Secret plan', hidden)).toEqual({ label: 'No access', icon: 'lucide:lock', tip: 'You can’t see this page', gone: true });
		// Without one, the made name, marked gone (as before).
		expect(mentionInfo('task:t9', 'Secret plan', TASKS)).toMatchObject({ label: 'Secret plan', gone: true });
		expect(mentionInfo('task:t1', 'Old name', hidden)).toEqual({ label: 'Fix the drawer', icon: 'lucide:square-check' });
	});
});

describe('redrawMentions', () => {
	it('tells every chip to draw again (a rename)', () => {
		let n = 0;
		onMentionSource(() => n++);
		redrawMentions();
		expect(n).toBe(1);
	});
});
