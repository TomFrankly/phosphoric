// An app that stores each page as a Markdown file: opening a file and saving it, with nothing
// touched, must not take anything out of it or make it mean something else. The words each case
// looks for are what the file's writer would miss.
import { describe, expect, it } from 'vitest';
import { fromMarkdown, markdownFormat, writeMarkdown } from '../markdown';
import { pageSchemaWith } from '../presets/page';

const schema = pageSchemaWith({ directives: true, htmlComments: true, footnotes: true });
type Mode = 'space' | 'paragraph';
const resave = (file: string, lineBreaks: Mode) => writeMarkdown(fromMarkdown(file, schema, { lineBreaks }), { lineBreaks, format: markdownFormat(file) });

describe.each<Mode>(['space', 'paragraph'])('line breaks read as %s: a file opened and saved keeps', (mode) => {
	/** The file still says each of these. */
	const keeps = (file: string, ...words: string[]) => {
		for (const w of words) expect(resave(file, mode)).toContain(w);
	};
	/** The save adds nothing that would show on the page or change what it means. */
	const adds = (file: string, not: string | RegExp) => {
		if (typeof not === 'string') expect(resave(file, mode)).not.toContain(not);
		else expect(resave(file, mode)).not.toMatch(not);
	};

	it('a table row’s cells past the header’s', () => keeps('| a | b |\n| --- | --- |\n| 1 | 2 | EXTRA |\n', 'EXTRA'));
	it('a phone link', () => keeps('Call [me](tel:+15551234)\n', 'tel:+15551234'));
	it('an app link', () => keeps('[open](obsidian://open?vault=x) [n](notion://www.notion.so/x) [v](vscode://file/x)\n', 'obsidian://', 'notion://', 'vscode://'));
	it('a file link', () => keeps('[f](file:///Users/me/a.txt)\n', 'file:///Users/me/a.txt'));
	it('a page link in a sentence', () => keeps('See [P](page:abc) here\n', 'page:abc'));
	it('a link’s title', () => keeps('[a](https://e.com "The title")\n', 'The title'));
	it('a picture held in the file as SVG data', () => keeps('![logo](data:image/svg+xml;base64,PHN2Zz4=)\n\ntext\n', 'data:image/svg+xml'));
	it('a picture held in the file as PNG data', () => keeps('![logo](data:image/png;base64,iVBORw0KGgo=)\n\ntext\n', 'data:image/png'));
	it('a picture at a file: address', () => keeps('![shot](file:///Users/me/a.png)\n\ntext\n', 'file:///Users/me/a.png'));
	it('a picture at an app’s own address', () => keeps('![shot](app://local/a.png)\n\ntext\n', 'app://local/a.png'));
	it('a picture at an app’s own address, in a sentence', () => keeps('See ![shot](app://local/a.png) here\n', 'app://local/a.png'));
	it('headings 4 to 6', () => keeps('#### Four\n\n##### Five\n\n###### Six\n', '#### Four', '##### Five', '###### Six'));
	it('what follows a code fence’s language', () => keeps('```js title="app.js" {1,3}\nlet a\n```\n', 'title="app.js"', '{1,3}'));
	it('a numbered list’s first number', () => keeps('5. five\n6. six\n', '5. five'));
	it('indented code, line by line', () => keeps('para\n\n    let a = 1;\n      let b = 2;\n\nend\n', 'let a = 1;\n', '  let b = 2;'));
	it('raw HTML, line by line', () => keeps('<pre>\none\n  two\n</pre>\n', 'one\n  two'));
	it('an HTML block’s tags', () => keeps('<div align="center">\n  <img src="a.png" width="200">\n</div>\n', '<div align="center">', '<img src="a.png" width="200">'));
	it('a video or frame written as HTML', () => keeps('<iframe src="https://x.y/z"></iframe>\n', '<iframe src="https://x.y/z"></iframe>'));
	it('links written by reference', () => keeps('See [docs][d].\n\n[d]: https://e.com "T"\n', '[docs][d]', '[d]: https://e.com'));
	it('math', () => keeps('$$\nx = \\frac{a}{b}\n$$\n\nInline \\(x\\) and $\\alpha$\n', '\nx = \\frac{a}{b}\n', '\\(x\\)'));
	it('a heading underlined with =', () => keeps('Title\n=====\n\ntext\n', '# Title'));
	it('front matter', () => keeps('---\ntitle: Hi\ntags: [a, b]\n---\n\n# Body\n', '---\ntitle: Hi\ntags: [a, b]\n---'));
	it('a footnote’s second paragraph, in the footnote', () => keeps('a[^1]\n\n[^1]: one\n\n    second para\n\nafter\n', '    second para'));
	it('details with attributes', () => keeps('<details class="x">\n<summary>Hi</summary>\n\nBody\n\n</details>\n', '<details', '</details>\n'));
	it('details with attributes, without a stray backslash', () => adds('<details class="x">\n<summary>Hi</summary>\n\nBody\n\n</details>\n', '\\<'));
	it('a one-line details', () => adds('<details><summary>One</summary>Body</details>\n', '\\<'));
	it('a colored span the page can’t show', () => adds('a <span style="color: #ff0000">red</span>\n', '\\<'));
	it('a comment inside a sentence', () => adds('a <!-- hid --> b\n', '\\<'));
	it('a heading after a byte order mark', () => keeps('\ufeff# Title\n', '# Title\n'));
	it('a heading after a byte order mark, as a heading', () => adds('\ufeff# Title\n', '\\#'));
	it('columns with other attributes, without nesting them', () => {
		const file = '::::columns\n:::column{width=50 class="x"}\na\n:::\n:::column\nb\n:::\n::::\n';
		adds(file, /:::column\n:::column\{/);
	});
	it('a container directive’s lines', () => keeps(':::warning{title="x"}\nbody\n:::\n', ':::warning{title="x"}\n', '\n:::'));
	it('other kinds of task', () => adds('- [-] cancelled\n- [>] later\n', '\\['));
	it('a definition list', () => keeps('Term\n: Definition\n', 'Term\n: Definition'));
	it('Windows line endings', () => keeps('# T\r\n\r\none\r\n\r\ntwo\r\n', '\r\n'));
	it('a private-use character', () => keeps('icon \ue000 here\n', '\ue000'));
	it('a no-break space', () => keeps('10\u00a0kg\n', '10\u00a0kg'));

	it('a wiki link, a tag, a block id, an embed', () => keeps('[[Note|alias]] #tag ![[pic.png|200]]\n\ntext ^abc\n', '[[Note|alias]]', '#tag', '![[pic.png|200]]', '^abc'));
	it('a callout’s type, fold and title', () => keeps('> [!custom-type]- T\n> y\n', '[!custom-type]- T'));
	it('table cells with pipes, breaks and marks', () => keeps('| a \\| b | `x \\| y` |\n| --- | :-: |\n| l1<br>l2 | **b** [l](u) |\n', 'a \\| b', '`x \\| y`', 'l1<br>l2', '**b** [l](u)', ':'));
	it('fences inside a longer fence', () => keeps('````md\n```js\na\n```\n````\n', '````md\n```js\na\n```\n````'));
	it('a fence that never closes', () => keeps('a\n\n```\nnever\n\nmore\n', 'never\n\nmore'));
	it('comments', () => keeps('<!-- block\n\nmulti -->\n\nc\n', '<!-- block\n\nmulti -->'));
	it('nested lists of every kind', () => keeps('1. a\n   - b\n     1. c\n        - [x] d\n2. e\n', '1. a\n   - b\n     1. c\n        - [x] d\n2. e'));
	it('a picture’s attributes', () => keeps('![a](b.png "cap"){width=50% .cls}\n', '![a](b.png "cap"){width=50% .cls}'));
	it('right-to-left text and emoji', () => keeps('مرحبا **بكم** 👩‍👩‍👧\n', 'مرحبا **بكم** 👩‍👩‍👧'));
	it('a null character', () => keeps('a\u0000b\n', 'a', 'b'));
	it('text after a closing fence', () => keeps('```\nx\n``` AFTER\n\nend\n', 'AFTER', 'end'));
});

describe.each<Mode>(['space', 'paragraph'])('line breaks read as %s: a file saved once is the same when saved again', (mode) => {
	const files: Record<string, string> = {
		math: '$$\nx = \\frac{a}{b}\n$$\n',
		html: '<div align="center">\n  <img src="a.png">\n</div>\n',
		indented: 'para\n\n    code\n      more\n\nend\n',
		details: '<details class="x">\n<summary>Hi</summary>\n\nBody\n\n</details>\n',
		references: 'See [docs][d].\n\n[d]: https://e.com "T"\n',
		columns: '::::columns\n:::column{width=50 class="x"}\na\n:::\n:::column\nb\n:::\n::::\n',
		quote: '> a\n> b\n>\n> c\n\n> lazy\ncontinued\n',
	};
	for (const [name, file] of Object.entries(files)) it(name, () => {
			const once = resave(file, mode);
			expect(resave(once, mode)).toBe(once);
		});
});
