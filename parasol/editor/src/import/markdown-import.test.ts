// Markdown import: front matter into fields, the rest as the body, and one file
// split into several documents at its headings.
import { describe, expect, it } from 'vitest';
import { importMarkdown, parseYaml, plainHeading, readFrontMatter, splitMarkdown } from '.';

describe('readFrontMatter', () => {
	it('reads the block at the top into fields and keeps the rest as the body', () => {
		const text = '---\ntitle: How to Study\ndraft: false\n---\n\n# Intro\n\nText.\n';
		expect(readFrontMatter(text)).toEqual({ fields: { title: 'How to Study', draft: false }, body: '# Intro\n\nText.\n' });
	});

	it('is all body without a block at the very top', () => {
		expect(readFrontMatter('Text\n---\na: 1\n---\n')).toEqual({ fields: {}, body: 'Text\n---\na: 1\n---\n' });
		expect(readFrontMatter('\n---\na: 1\n---\n').fields).toEqual({});
	});

	it('takes a byte-order mark, Windows line ends, an empty block and a `...` end', () => {
		expect(readFrontMatter('\uFEFF---\r\ntitle: A\r\n---\r\nBody')).toEqual({ fields: { title: 'A' }, body: 'Body' });
		expect(readFrontMatter('---\n---\nBody')).toEqual({ fields: {}, body: 'Body' });
		expect(readFrontMatter('---\na: 1\n...\nBody')).toEqual({ fields: { a: 1 }, body: 'Body' });
	});
});

describe('parseYaml', () => {
	it('reads scalars as YAML 1.2 does, and dates as text', () => {
		expect(
			parseYaml(
				[
					'n: 42',
					'f: -1.5',
					'yes: true',
					'no: False',
					'none: null',
					'tilde: ~',
					'empty:',
					'date: 2024-05-01',
					'time: 2024-05-01T10:00:00Z',
					'version: 1.2.3',
					'zip: "02134"',
					'plain: Hello: World',
					'url: https://example.com/a#b',
				].join('\n'),
			),
		).toEqual({ n: 42, f: -1.5, yes: true, no: false, none: null, tilde: null, empty: null, date: '2024-05-01', time: '2024-05-01T10:00:00Z', version: '1.2.3', zip: '02134', plain: 'Hello: World', url: 'https://example.com/a#b' });
	});

	it('reads quoted strings with their escapes, and drops comments outside them', () => {
		expect(parseYaml(`a: "line\\nnext \\"q\\" \\u00e9"\nb: 'it''s # here'\nc: plain # a comment\n# whole line\nd: it's fine`)).toEqual({
			a: 'line\nnext "q" é',
			b: "it's # here",
			c: 'plain',
			d: "it's fine",
		});
	});

	it('reads lists, block and flow, and lists of maps', () => {
		const yaml = ['tags:', '  - study', '  - "focus"', 'flat:', '- one', '- two', 'inline: [a, "b, c", 3]', 'authors:', '  - name: Tom', '    role: editor', '  - name: Ana'].join('\n');
		expect(parseYaml(yaml)).toEqual({
			tags: ['study', 'focus'],
			flat: ['one', 'two'],
			inline: ['a', 'b, c', 3],
			authors: [{ name: 'Tom', role: 'editor' }, { name: 'Ana' }],
		});
	});

	it('reads nested maps and flow maps', () => {
		expect(parseYaml('seo:\n  title: T\n  robots:\n    index: false\nimage: { src: /a.png, alt: "A" }\nafter: 1')).toEqual({
			seo: { title: 'T', robots: { index: false } },
			image: { src: '/a.png', alt: 'A' },
			after: 1,
		});
	});

	it('reads | and > blocks', () => {
		expect(parseYaml('lit: |\n  one\n  two\n\nfold: >\n  a\n  b\n\n  c\nstrip: |-\n  x\nnext: 1')).toEqual({ lit: 'one\ntwo\n', fold: 'a b\nc\n', strip: 'x', next: 1 });
	});

	it('never reaches the prototype, and skips what it can’t read', () => {
		const fields = parseYaml('__proto__:\n  polluted: true\nok: 1\n  : odd\n!!weird');
		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
		expect(Object.getPrototypeOf(fields)).toBe(Object.prototype);
		expect(Object.keys(fields)).toEqual(['__proto__', 'ok']);
		expect(fields.ok).toBe(1);
	});

	it('is empty for anything but a map', () => {
		expect(parseYaml('- a\n- b')).toEqual({});
		expect(parseYaml('')).toEqual({});
	});
});

describe('splitMarkdown', () => {
	const body = 'Before.\n\n# One\n\nFirst.\n\n## One A\n\nSub.\n\n```md\n# not a heading\n```\n\n# Two *bold* {#two}\nSecond.';

	it('splits at headings of the level and above, not inside code', () => {
		expect(splitMarkdown(body, 1)).toEqual([
			{ title: null, level: 0, body: 'Before.' },
			{ title: 'One', level: 1, body: 'First.\n\n## One A\n\nSub.\n\n```md\n# not a heading\n```' },
			{ title: 'Two bold', level: 1, body: 'Second.' },
		]);
		expect(splitMarkdown(body, 2).map((p) => p.title)).toEqual([null, 'One', 'One A', 'Two bold']);
	});

	it('keeps the heading in the body when asked', () => {
		expect(splitMarkdown('# A\ntext', 1, true)).toEqual([{ title: 'A', level: 1, body: '# A\ntext' }]);
	});

	it('leaves out blank text before the first heading', () => {
		expect(splitMarkdown('\n\n# A\n', 1)).toEqual([{ title: 'A', level: 1, body: '' }]);
	});
});

describe('importMarkdown', () => {
	const file = '---\ntitle: Guide\ntags: [a, b]\n---\nIntro.\n\n# Part 1\nOne.\n\n# Part 2\nTwo.';

	it('is one document by default, titled by the front matter', () => {
		expect(importMarkdown(file)).toEqual([{ fields: { title: 'Guide', tags: ['a', 'b'] }, title: 'Guide', body: 'Intro.\n\n# Part 1\nOne.\n\n# Part 2\nTwo.' }]);
		expect(importMarkdown('Just text')).toEqual([{ fields: {}, title: null, body: 'Just text' }]);
	});

	it('splits into a document per heading, each with the shared fields', () => {
		expect(importMarkdown(file, { split: 1 })).toEqual([
			{ fields: { title: 'Guide', tags: ['a', 'b'] }, title: 'Guide', body: 'Intro.' },
			{ fields: { tags: ['a', 'b'] }, title: 'Part 1', body: 'One.' },
			{ fields: { tags: ['a', 'b'] }, title: 'Part 2', body: 'Two.' },
		]);
	});

	it('gives each part its own copy of the fields', () => {
		const [a, b] = importMarkdown('# A\n# B', { split: 1 });
		a.fields.x = 1;
		expect(b.fields).toEqual({});
	});
});

describe('plainHeading', () => {
	it('is the heading as plain text', () => {
		expect(plainHeading('**How** to [study](/s) `fast` {#id}')).toBe('How to study fast');
		expect(plainHeading('1\\. First')).toBe('1. First');
	});
});
