// Markdown shortcuts as you type.
// Typing goes through handleTextInput a character at a time, as the browser's input does,
// so each rule fires on the character that completes it. `it.fails` rows are targets: flip them to `it` once built.
import { InputRule } from 'prosemirror-inputrules';
import { Schema } from 'prosemirror-model';
import { EditorState, TextSelection, type Transaction } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { pageEditorExtensions, ruleRefused, schema, type Extension } from '../index';
import { storedCodePlugin } from '../extensions/marks/stored-code';
import { bullet, check, code, doc, dump, editorWith, em, expectDoc, h1, h2, h3, hr, inlineCode, keyTaken, link, numbered, p, press, quote, strike, strong, todo, toggle, type, type Case, type TaggedDoc } from '../testing';

const typing = (text: string) => ({ type: text });

describe('block rules', () => {
	const cases: Case[] = [
		['# makes a heading 1', doc(p('<>')), typing('# '), doc(h1('<>'))],
		['## makes a heading 2', doc(p('<>')), typing('## '), doc(h2('<>'))],
		['### makes a heading 3', doc(p('<>')), typing('### '), doc(h3('<>'))],
		['a heading rule keeps the text already on the line', doc(p('<>Title')), typing('# '), doc(h1('<>Title'))],
		['- makes a bullet', doc(p('<>')), typing('- '), doc(bullet('<>'))],
		['* makes a bullet', doc(p('<>')), typing('* '), doc(bullet('<>'))],
		['1. makes a numbered row', doc(p('<>')), typing('1. '), doc(numbered('<>'))],
		['[] makes a to-do', doc(p('<>')), typing('[] '), doc(todo('<>'))],
		['[ ] makes a to-do', doc(p('<>')), typing('[ ] '), doc(todo('<>'))],
		// The other list shortcuts.
		['+ makes a bullet', doc(p('<>')), typing('+ '), doc(bullet('<>'))],
		['1) makes a numbered row', doc(p('<>')), typing('1) '), doc(numbered('<>'))],
		['[x] makes a checked to-do', doc(p('<>')), typing('[x] '), doc(todo(true, '<>'))],
		// Decided: as in Notion, a number needs its dot or bracket.
		['1 (no dot) stays text', doc(p('<>')), typing('1 '), doc(p('1 <>'))],
		['a list rule keeps the text already on the line', doc(p('<>item')), typing('- '), doc(bullet('<>item'))],
		['a list rule on a heading makes it a row', doc(h2('<>T')), typing('- '), doc(bullet('<>T'))],
		// As in Notion, `"` makes a quote and `>` a toggle.
		['" makes a quote (smart typing has curled it by the space)', doc(p('<>ab')), typing('" '), doc(quote(p('<>ab')))],
		['a straight " typed over a line start makes a quote too', doc(p('"<>ab')), typing(' '), doc(quote(p('<>ab')))],
		['> makes a toggle, the line its summary, the caret staying there', doc(p('<>ab')), typing('> '), doc(toggle('<>ab'))],
		['> on a list row takes its nested rows inside', doc(bullet('<>a'), bullet(1, 'b')), typing('> '), doc(toggle('<>a', bullet('b')))],
		['" further along a line is a curly quote, not a quote block', doc(p('ab<>')), typing(' " '), doc(p('ab “ <>'))],
		['> further along a line stays text', doc(p('ab<>')), typing(' > '), doc(p('ab > <>'))],
		['``` makes a code block', doc(p('<>')), typing('```'), doc(code('<>'))],
		['``` keeps the text already on the line', doc(p('<>ab')), typing('```'), doc(code('<>ab'))],
		['--- makes a divider with a paragraph under it', doc(p('<>')), typing('---'), doc(hr(), p('<>'))],
		['*** makes a divider', doc(p('<>')), typing('***'), doc(hr(), p('<>'))],
		['___ makes a divider', doc(p('<>')), typing('___'), doc(hr(), p('<>'))],
		['—- (a smart dash, then -) makes a divider', doc(p('<>')), typing('—-'), doc(hr(), p('<>'))],
		['a rule only fires at the start of the line', doc(p('ab<>')), typing('- '), doc(p('ab- <>'))],
	];
	it.each(cases)('%s', check);
});

describe('on a list row', () => {
	const cases: Case[] = [
		['a list rule changes the kind and keeps the depth', doc(bullet('a'), bullet(1, '<>b')), typing('1. '), doc(bullet('a'), numbered(1, '<>b'))],
		['a to-do rule unchecks', doc(todo(true, '<>a')), typing('- '), doc(bullet('<>a'))],
		['the same kind: the marker is just removed', doc(bullet('x'), bullet(1, '<>a')), typing('- '), doc(bullet('x'), bullet(1, '<>a'))],
		['a heading rule keeps the row’s children under it', doc(bullet('<>a'), bullet(1, 'b'), bullet(2, 'c')), typing('# '), doc(h1('<>a'), bullet(1, 'b'), bullet(2, 'c'))],
		['``` keeps the row’s children under it', doc(bullet('<>'), bullet(1, 'b')), typing('```'), doc(code('<>'), bullet(1, 'b'))],
		['--- keeps the row’s children under the line after it', doc(bullet('<>'), bullet(1, 'b')), typing('---'), doc(hr(), p('<>'), bullet(1, 'b'))],
	];
	it.each(cases)('%s', check);
});

describe('in a quote', () => {
	const cases: Case[] = [
		['# makes a heading in the quote', doc(quote(p('<>'))), typing('# '), doc(quote(h1('<>')))],
		['``` makes code in the quote', doc(quote(p('<>'))), typing('```'), doc(quote(code('<>')))],
		// Lists inside quotes.
		['- makes a bullet in the quote', doc(quote(p('<>'))), typing('- '), doc(quote(bullet('<>')))],
		['1. makes a numbered row in the quote', doc(quote(p('<>'))), typing('1. '), doc(quote(numbered('<>')))],
		['[x] on a later line makes a checked to-do there', doc(quote(p('a'), p('<>b'))), typing('[x] '), doc(quote(p('a'), todo(true, '<>b')))],
		['--- (today): stays text', doc(quote(p('<>'))), typing('---'), doc(quote(p('---<>')))],
	];
	it.each(cases)('%s', check);
});

describe('in code', () => {
	// Rules refuse wrong sources. Typed in code, every rule's characters stay as typed.
	const cases: Case[] = [
		['block rules don’t fire', doc(code('<>')), typing('# - '), doc(code('# - <>'))],
		['mark rules don’t fire', doc(code('<>')), typing('**b** `c`'), doc(code('**b** `c`<>'))],
		['> doesn’t fire in a code block', doc(code('<>')), typing('> '), doc(code('> <>'))],
		['" doesn’t fire in a code block', doc(code('<>')), typing('" '), doc(code('" <>'))],
		['``` doesn’t fire in a code block', doc(code('<>')), typing('```'), doc(code('```<>'))],
		['--- doesn’t fire in a code block', doc(code('<>')), typing('---'), doc(code('---<>'))],
		['1. and [x] don’t fire in a code block', doc(code('<>')), typing('[x] 1. '), doc(code('[x] 1. <>'))],
		['a link doesn’t fire in a code block', doc(code('<>')), typing('[t](x.com) '), doc(code('[t](x.com) <>'))],
		['a link doesn’t fire in inline code', doc(p(inlineCode('a<>b'))), typing('[t](x.com) '), doc(p(inlineCode('a[t](x.com) <>b')))],
		['bold doesn’t fire in inline code', doc(p(inlineCode('a<>b'))), typing(' **t** '), doc(p(inlineCode('a **t** <>b')))],
		['a list rule doesn’t take an inline-code marker', doc(p(inlineCode('-'), '<>')), typing(' '), doc(p(inlineCode('-'), ' <>'))],
		['a heading rule doesn’t take an inline-code marker', doc(p(inlineCode('#'), '<>')), typing(' '), doc(p(inlineCode('#'), ' <>'))],
		['a quote rule doesn’t take an inline-code marker', doc(p(inlineCode('"'), '<>')), typing(' '), doc(p(inlineCode('"'), ' <>'))],
		['a toggle rule doesn’t take an inline-code marker', doc(p(inlineCode('>'), '<>')), typing(' '), doc(p(inlineCode('>'), ' <>'))],
		['``` doesn’t take inline-code backticks', doc(p(inlineCode('``'), '<>')), typing('`'), doc(p(inlineCode('``'), '`<>'))],
	];
	it.each(cases)('%s', check);

	it('a node whose spec says inputRules: false refuses every rule (a table cell, a toggle title)', () => {
		const schema = new Schema({
			nodes: {
				doc: { content: 'block+' },
				paragraph: { group: 'block', content: 'text*' },
				title: { group: 'block', content: 'text*', inputRules: false },
				text: {},
			},
		});
		const d = schema.node('doc', null, [schema.node('title', null, schema.text('# ')), schema.node('paragraph', null, schema.text('# '))]);
		const at = (pos: number) => EditorState.create({ doc: d, selection: TextSelection.create(d, pos) });
		expect(ruleRefused(at(3), 1, 3)).toBe(true);
		expect(ruleRefused(at(7), 5, 7)).toBe(false);
	});
});

describe('a stored code mark', () => {
	// In the page editor a later appended change drops stored marks anyway; the plugin makes it a
	// rule of its own, for any editor and a host's command that keeps marks (splitBlockKeepMarks).
	it('is dropped when a change leaves it where no code is', () => {
		const schema = editorWith(doc(p('<>'))).state.schema;
		const code = schema.marks.code.create();
		const start = EditorState.create({ schema, plugins: [storedCodePlugin()] });
		const keepsCode = (state: EditorState) => !!code.isInSet(state.storedMarks ?? []);
		// ⌘E with a bare caret: stored, no text changed, so it stays.
		const toggled = start.apply(start.tr.addStoredMark(code));
		expect(keepsCode(toggled)).toBe(true);
		// A change that leaves code stored with no code at the caret: dropped.
		expect(keepsCode(start.apply(start.tr.insertText('a ').ensureMarks([code])))).toBe(false);
		// Back right after code text (code `a`, then `b` typed and deleted): kept.
		const codeA = toggled.apply(toggled.tr.insertText('a'));
		const thenB = codeA.apply(codeA.tr.insertText('b'));
		expect(keepsCode(thenB.apply(thenB.tr.delete(2, 3).ensureMarks([code])))).toBe(true);
	});
	it('stays while the caret still touches code', () => {
		const view = editorWith(doc(p('a ', inlineCode('c<a>o<b>de'), ' b')));
		press(view, 'Backspace');
		type(view, 'x');
		expectDoc(view, doc(p('a ', inlineCode('cx<>de'), ' b')));
	});
	it('deleting all of an inline code span leaves plain typing', () => {
		const view = editorWith(doc(p('a ', inlineCode('<a>code<b>'), ' b')));
		press(view, 'Backspace');
		type(view, 'x');
		expectDoc(view, doc(p('a x<> b')));
	});
	it('⌘E with a bare caret still makes the next character code', () => {
		const view = editorWith(doc(p('a <>')));
		press(view, 'Mod-e');
		type(view, 'x');
		expectDoc(view, doc(p('a ', inlineCode('x<>'))));
	});
});

// Every rule, one by one: Backspace right after it gives back what was typed, and it is
// an undo step of its own between the typing before and after it.
const EVERY_RULE: Array<[name: string, before: TaggedDoc, typed: string, backspaced: TaggedDoc]> = [
	['# heading', doc(p('<>')), '# ', doc(p('# <>'))],
	['## heading', doc(p('<>')), '## ', doc(p('## <>'))],
	['### heading', doc(p('<>')), '### ', doc(p('### <>'))],
	['- bullet', doc(p('<>')), '- ', doc(p('- <>'))],
	['+ bullet', doc(p('<>')), '+ ', doc(p('+ <>'))],
	['1. numbered', doc(p('<>')), '1. ', doc(p('1. <>'))],
	['1) numbered', doc(p('<>')), '1) ', doc(p('1) <>'))],
	['[] to-do', doc(p('<>')), '[] ', doc(p('[] <>'))],
	['[x] checked to-do', doc(p('<>')), '[x] ', doc(p('[x] <>'))],
	['a list rule on a row', doc(bullet('<>')), '1. ', doc(bullet('1. <>'))],
	['" quote', doc(p('<>')), '" ', doc(p('“ <>'))],
	['> toggle', doc(p('<>')), '> ', doc(p('> <>'))],
	['``` code block', doc(p('<>')), '```', doc(p('```<>'))],
	// The divider's is the one exception: Backspace removes the blank line under it, as Notion
	// (divider/divider.test.ts); ⌘Z still takes it back.
	['--- divider', doc(p('<>')), '---', doc('<node>', hr())],
	['[text](url) link', doc(p('<>')), '[t](x.com) ', doc(p('[t](x.com) <>'))],
	['typed web address', doc(p('<>')), 'see www.x.com ', doc(p('see www.x.com <>'))],
	['**bold**', doc(p('<>')), '**b** ', doc(p('**b** <>'))],
	['*italic*', doc(p('<>')), '*i* ', doc(p('*i* <>'))],
	['***bold italic***', doc(p('<>')), 'a ***b*** ', doc(p('a ***b*** <>'))],
	['__bold__', doc(p('<>')), '__b__ ', doc(p('__b__ <>'))],
	['_italic_', doc(p('<>')), '_i_ ', doc(p('_i_ <>'))],
	['___bold italic___', doc(p('<>')), 'a ___b___ ', doc(p('a ___b___ <>'))],
	['~~strikethrough~~', doc(p('<>')), '~~s~~ ', doc(p('~~s~~ <>'))],
	['`code`', doc(p('<>')), '`c`', doc(p('`c`<>'))],
	['" quote mark', doc(p('<>')), '"', doc(p('"<>'))],
	['" closing quote mark', doc(p('<>')), 'a"', doc(p('a"<>'))],
	["' quote mark", doc(p('<>')), "'", doc(p("'<>"))],
	["' apostrophe", doc(p('<>')), "it'", doc(p("it'<>"))],
	['-- dash', doc(p('<>')), 'a --', doc(p('a --<>'))],
	['... ellipsis', doc(p('<>')), '...', doc(p('...<>'))],
	['-> arrow', doc(p('<>')), '->', doc(p('-><>'))],
	['<- arrow', doc(p('<>')), '<-', doc(p('<-<>'))],
	['>> arrow', doc(p('<>')), '>>', doc(p('>><>'))],
	['<< arrow', doc(p('<>')), '<<', doc(p('<<<>'))],
	['^^ arrow', doc(p('<>')), '^^', doc(p('^^<>'))],
	['^. arrow', doc(p('<>')), '^.', doc(p('^.<>'))],
	// `<>` is the builders' caret marker, so the typed text goes in as a node of its own.
	['<> arrow', doc(p('<>')), '<>', doc(p(schema.text('<>'), '<>'))],
];

describe('EVERY_RULE', () => {
	type Handler = (state: EditorState, match: RegExpMatchArray, start: number, end: number) => Transaction | null;
	type Internals = { match: RegExp; handler: Handler; undoable: boolean };

	it('has a row that fires each of the page editor\'s input rules', () => {
		const every = new Set<string>();
		const fired = new Set<string>();
		// Each rule's handler notes when it acts, on the preset's own extension objects (a copy would make another schema).
		const own = new Map<Extension, Extension['inputRules']>();
		for (const e of pageEditorExtensions) {
			const rules = e.inputRules;
			if (!rules) continue;
			own.set(e, rules);
			e.inputRules = (ctx) =>
				rules.call(e, ctx).map((entry, i) => {
					const rule = (entry instanceof InputRule ? entry : entry.rule) as unknown as InputRule & Internals;
					const id = `${e.name} #${i} ${rule.match}`;
					every.add(id);
					const handler: Handler = (...args) => {
						const tr = rule.handler(...args);
						if (tr) fired.add(id);
						return tr;
					};
					const counted = new InputRule(rule.match, handler, { undoable: rule.undoable, inCode: rule.inCode, inCodeMark: rule.inCodeMark === true });
					return entry instanceof InputRule ? counted : { ...entry, rule: counted };
				});
		}
		try {
			for (const [, before, typed] of EVERY_RULE) type(editorWith(before), typed);
		} finally {
			for (const [e, rules] of own) e.inputRules = rules;
		}
		expect(every.size).toBeGreaterThan(0);
		expect([...every].filter((id) => !fired.has(id))).toEqual([]);
	});
});

describe('every rule: Backspace right after it takes it back (the divider aside)', () => {
	it.each(EVERY_RULE)('%s', (_name, before, typed, backspaced) => {
		const view = editorWith(before);
		type(view, typed);
		press(view, 'Backspace');
		expectDoc(view, backspaced);
	});
});

describe('Backspace after a block rule leaves the caret where it was typed', () => {
	// A rule that replaces its whole block (a toggle, a list row) once mapped the caret into the next block.
	const typed: Array<[string, string]> = [['> ', '> '], ['" ', '“ '], ['- ', '- '], ['1. ', '1. '], ['[] ', '[] '], ['# ', '# ']];
	it.each(typed)('%s', (keys, left) => {
		const view = editorWith(doc(p('<>ab'), p('x')));
		type(view, keys);
		press(view, 'Backspace');
		expect(dump(view, true)).toBe(`p "${left}<>ab"\np "x"`);
	});
});

describe('every rule: its own undo step', () => {
	it.each(EVERY_RULE)('%s', (_name, before, typed) => {
		const view = editorWith(before);
		// What the page held before the character that fired the rule.
		type(view, typed.slice(0, -1));
		const typedBefore = dump(view);
		type(view, typed.slice(-1));
		const ruled = dump(view);
		type(view, 'zz');
		press(view, 'Mod-z');
		expect(dump(view)).toBe(ruled);
		press(view, 'Mod-z');
		expect(dump(view)).toBe(typedBefore);
	});
});

describe('smart typing', () => {
	const cases: Case[] = [
		['-> makes →', doc(p('<>')), typing('a -> b'), doc(p('a → b<>'))],
		['<- makes ←', doc(p('<>')), typing('a <- b'), doc(p('a ← b<>'))],
		['>> and << make arrows', doc(p('<>')), typing('a >> b << c'), doc(p('a → b ← c<>'))],
		['^^ makes ↑ and <> ↔', doc(p('<>')), typing('^^ <>'), doc(p('↑ ↔<>'))],
		['-- makes an em dash', doc(p('<>')), typing('a -- b'), doc(p('a — b<>'))],
		['--- at the start of a line still makes a divider', doc(p('<>')), typing('---'), doc(hr(), p('<>'))],
		['... makes an ellipsis', doc(p('<>')), typing('wait...'), doc(p('wait…<>'))],
		['quotes curl, opening and closing', doc(p('<>')), typing('say "hi" it\'s'), doc(p('say “hi” it’s<>'))],
		['not in inline code', doc(p(inlineCode('a<>b'))), typing(' -> "c" '), doc(p(inlineCode('a -> "c" <>b')))],
		['not in a code block', doc(code('<>')), typing('a -> "b" --'), doc(code('a -> "b" --<>'))],
	];
	it.each(cases)('%s', check);
	it('Backspace right after one gives back what was typed', () => {
		const view = editorWith(doc(p('<>')));
		type(view, 'a ->');
		press(view, 'Backspace');
		expectDoc(view, doc(p('a -><>')));
	});
});

describe('target', () => {
	it.todo('" makes a quote and > a toggle, as in Notion (decide)');
	it.todo('> on a list row moves its children into the quote with their depth rebased (decide with the quote rule)');
});
