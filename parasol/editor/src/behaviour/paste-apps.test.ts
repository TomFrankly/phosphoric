// Pasting what other apps and the editor itself put on the clipboard: lists from
// Google Docs, Slack, Notion, Word and Apple Notes (fixtures written by hand from each app's
// clipboard HTML, cut down), the editor's own type, pictures copied from the editor, Mod+Shift+V,
// the paste trace, one undo step a paste, and the `markdownText` option.
import { describe, expect, it } from 'vitest';
import { encodeBlocks, BLOCKS_TYPE } from '../extensions/clipboard';
import { pasteTrace } from '../extensions/paste';
import { bullet, check, doc, editorWith, em, expectAfter, expectDoc, h2, img, numbered, p, paste, press, strong, todo, type, type Case } from '../testing';

const html = (h: string, t = '') => ({ paste: { html: h, text: t } });

const GOOGLE_DOCS =
	'<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-5c1d2e3f-7fff-a1b2-c3d4-e5f6a7b8c9d0"><ul style="margin-top:0;margin-bottom:0;padding-inline-start:48px;">' +
	'<li dir="ltr" style="list-style-type:disc;font-size:11pt;" aria-level="1"><p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;" role="presentation"><span style="font-size:11pt;font-weight:700;">Tent</span></p></li>' +
	'<ul style="margin-top:0;margin-bottom:0;padding-inline-start:48px;"><li dir="ltr" style="list-style-type:circle;" aria-level="2"><p dir="ltr" role="presentation"><span style="font-weight:400;">Poles</span></p></li></ul>' +
	'<li dir="ltr" style="list-style-type:disc;" aria-level="1"><p dir="ltr" role="presentation"><span style="font-weight:400;font-style:italic;">Stove</span></p></li></ul></b>';
const GOOGLE_DOCS_CHECKLIST =
	'<b style="font-weight:normal;" id="docs-internal-guid-1"><ul><li dir="ltr" role="checkbox" aria-checked="true" aria-level="1"><p dir="ltr" role="presentation"><span>Book site</span></p></li>' +
	'<li dir="ltr" role="checkbox" aria-checked="false" aria-level="1"><p dir="ltr" role="presentation"><span>Pack</span></p></li></ul></b>';
const SLACK =
	'<ul data-stringify-type="unordered-list" data-indent="0" class="p-rich_text_list p-rich_text_list__bullet" data-border="0"><li data-stringify-indent="0" data-stringify-border="0">Tent</li></ul>' +
	'<ul data-stringify-type="unordered-list" data-indent="1" class="p-rich_text_list p-rich_text_list__bullet" data-border="0"><li data-stringify-indent="1" data-stringify-border="0">Poles</li></ul>';
const NOTION =
	'<meta charset="utf-8"><h2 data-block-id="a1">Packing</h2><p></p><ul><li>Tent<ul><li>Poles</li></ul></li></ul>' +
	'<ul class="to-do-list"><li><div class="checkbox checkbox-on"></div> <span class="to-do-children-checked">Book site</span></li></ul>';
const WORD =
	"<p class=MsoListParagraphCxSpFirst style='text-indent:-.25in;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol;mso-list:Ignore'>·<span style='font:7.0pt \"Times New Roman\"'>&nbsp;&nbsp;&nbsp; </span></span><![endif]>Tent</p>" +
	"<p class=MsoListParagraphCxSpLast style='margin-left:1.0in;text-indent:-.25in;mso-list:l0 level2 lfo1'><![if !supportLists]><span style='font-family:\"Courier New\";mso-list:Ignore'>o<span>&nbsp;</span></span><![endif]>Poles</p>" +
	"<p class=MsoListParagraph style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>1.<span>&nbsp;</span></span>First</p>" +
	'<p class=MsoNormal>After</p>';
const APPLE_NOTES = '<ul class="Apple-dash-list"><li>Tent</li><ul class="Apple-dash-list"><li>Poles</li></ul></ul>';

describe('lists from other apps', () => {
	const cases: Case[] = [
		['Google Docs: depth from aria-level, marks kept, its bold wrapper isn’t bold', doc(p('<>')), html(GOOGLE_DOCS, 'Tent\nPoles\nStove'), doc(bullet(strong('Tent')), bullet(1, 'Poles'), bullet(em('Stove'), '<>'))],
		['Google Docs: a checklist’s ticks', doc(p('<>')), html(GOOGLE_DOCS_CHECKLIST, 'Book site\nPack'), doc(todo(true, 'Book site'), todo('Pack<>'))],
		['Slack: depth from its indents', doc(p('<>')), html(SLACK, 'Tent\nPoles'), doc(bullet('Tent'), bullet(1, 'Poles<>'))],
		['Notion: nested lists, a ticked to-do, and its spacer paragraph dropped', doc(p('<>')), html(NOTION, 'Packing'), doc(h2('Packing'), bullet('Tent'), bullet(1, 'Poles'), todo(true, 'Book site<>'))],
		['Word: list paragraphs as rows, its markers dropped', doc(p('<>')), html(WORD, 'Tent'), doc(bullet('Tent'), bullet(1, 'Poles'), numbered('First'), p('After<>'))],
		['Apple Notes: lists nested in lists', doc(p('<>')), html(APPLE_NOTES, 'Tent\nPoles'), doc(bullet('Tent'), bullet(1, 'Poles<>'))],
	];
	it.each(cases)('%s', check);
});

describe('the editor’s own type', () => {
	const own = encodeBlocks([...bullet(1, 'a').nodes, ...bullet(2, 'b').nodes]);
	const cases: Case[] = [
		['wins over the HTML: a run that starts nested pastes at the top, its shape kept', doc(p('<>')), { paste: { [BLOCKS_TYPE]: own, html: '<ul><li><ul><li>a</li></ul></li></ul>', text: '- a' } }, doc(bullet('a'), bullet(1, 'b<>'))],
		['fits where it lands, like any pasted blocks', doc(bullet('p'), bullet(1, 'x<>')), { paste: { [BLOCKS_TYPE]: own, text: 'a' } }, doc(bullet('p'), bullet(1, 'xa<>'), bullet(2, 'b'))],
	];
	it.each(cases)('%s', check);
});

describe('a picture copied from the editor', () => {
	it('pastes back as the path it stored, not its data', () => {
		expectAfter(doc(p('<>')), html('<img src="data:image/png;base64,iVBORw0KGgo=" data-src="references/media/a.webp" alt="a">'), doc('<node>', img('references/media/a.webp', 'a')));
	});
});

describe('Mod+Shift+V', () => {
	const cases: Case[] = [
		['pastes the text as text: no Markdown, no formatting', doc(p('x<>')), ['Mod-Shift-v', html('<h1>T</h1><p><strong>b</strong></p>', '# T\n**b**')], doc(p('x# T'), p('**b**<>'))],
		['a line into a line', doc(p('a<>b')), ['Mod-Shift-v', html('<a href="https://x.com">x</a>', 'https://x.com')], doc(p('ahttps://x.com<>b'))],
		['lines into a list row: rows of its kind, the caret where the first line joined', doc(todo('x<>')), ['Mod-Shift-v', html('', 'a\nb')], doc(todo('xa<>'), todo('b'))],
		['only the paste right after it', doc(p('<>')), ['Mod-Shift-v', html('', 'a'), html('', '- b')], doc(p('a'), bullet('b<>'))],
	];
	it.each(cases)('%s', check);
});

describe('the paste pipeline', () => {
	it('notes which handlers were asked and which took the paste', () => {
		const view = editorWith(doc(p('<>')));
		paste(view, { text: '- a' });
		expect(pasteTrace(view)?.took).toBe('markdown');
		expect(pasteTrace(view)?.asked.slice(0, 5)).toEqual(['start', 'code', 'cells', 'own-type', 'image']);
		paste(view, { text: 'plain' });
		expect(pasteTrace(view)?.took).toBe('prosemirror');
		press(view, 'Mod-Shift-v');
		paste(view, { text: '- b' });
		expect(pasteTrace(view)?.took).toBe('plain');
	});
	it('a paste is one undo step, apart from the typing before and after it', async () => {
		const view = editorWith(doc(p('ab<>')));
		type(view, 'c');
		paste(view, { text: '- x\n- y' });
		await Promise.resolve();
		type(view, 'z');
		press(view, 'Mod-z');
		expectDoc(view, doc(p('abc'), bullet('x'), bullet('y')));
		press(view, 'Mod-z');
		expectDoc(view, doc(p('abc')));
	});
	it('with markdownText off, Markdown text pastes as text', () => {
		expectAfter(doc(p('<>')), { paste: { text: '- a' } }, doc(p('- a<>')), { editor: { markdownText: false } });
	});
});
