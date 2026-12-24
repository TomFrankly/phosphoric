/**
 * Importing a Markdown file: its front matter as fields, its text as the body, and, if asked, one
 * file split into several documents at its headings.
 * Plain text in, plain data out: no DOM, no schema. The app turns each body into its editor's
 * document (`fromMarkdown(body, schema)`, or keeps it as Markdown) and each field into its own.
 *
 *   const [doc] = importMarkdown(text)                    // { fields, title, body }
 *   const chapters = importMarkdown(text, { split: 2 })   // one per `##` (and `#`) heading
 */
import { readFrontMatter, type FrontMatterFields } from './front-matter';

export type ImportedMarkdown = {
	/** The front matter's fields. A split file's parts all get them, less `title`. */
	fields: FrontMatterFields;
	/** The document's title: the heading a part starts at, else the front matter's `title`; null when there's neither. */
	title: string | null;
	/** The Markdown under the front matter (or the part's, without its heading). */
	body: string;
};

export type MarkdownImportOptions = {
	/**
	 * Split at headings of this level and above (2 splits at `#` and `##`): each starts a document
	 * titled by it, and text before the first is a document of its own (titled by the front
	 * matter), when there is any. Default: no split, one document.
	 */
	split?: 1 | 2 | 3 | 4 | 5 | 6 | null;
	/** Keep the heading a part starts at as its body's first line too. Default false: it's the title only, unless it holds what a title can't (a picture, a link). */
	keepHeading?: boolean;
};

export type MarkdownPart = { title: string | null; level: number; body: string };

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;

/** A picture, a link or an address in a heading: a title keeps only its words. */
const MORE_THAN_TITLE = /\]\(|\]\[|<\w+:/;

/** A heading's text as plain text: no trailing `{#id}`, emphasis, code ticks or link addresses. */
export function plainHeading(text: string): string {
	return text
		.replace(/\s*\{[#.][^}]*\}\s*$/, '')
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/(\*\*|__|\*|_|~~|`)(.+?)\1/g, '$2')
		.replace(/\\([\\`*_{}[\]()#+\-.!~])/g, '$1')
		.trim();
}

const trimBlank = (lines: string[]) => {
	let a = 0;
	let b = lines.length;
	while (a < b && lines[a].trim() === '') a++;
	while (b > a && lines[b - 1].trim() === '') b--;
	return lines.slice(a, b);
};

/**
 * Markdown split at its headings of `level` and above (`#` lines inside code fences aren't
 * headings). The text before the first is a part with no title (level 0), left out when blank.
 */
export function splitMarkdown(body: string, level: number, keepHeading = false): MarkdownPart[] {
	const parts: MarkdownPart[] = [];
	let current: { title: string | null; level: number; lines: string[] } = { title: null, level: 0, lines: [] };
	let fence: string | null = null;
	const close = () => {
		const lines = trimBlank(current.lines);
		if (current.title !== null || lines.length) parts.push({ title: current.title, level: current.level, body: lines.join('\n') });
	};
	for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
		const f = FENCE.exec(line);
		if (fence) {
			if (f && f[1][0] === fence[0] && f[1].length >= fence.length && line.trim() === f[1]) fence = null;
		} else if (f) fence = f[1];
		else {
			const h = HEADING.exec(line);
			if (h && h[1].length <= level) {
				close();
				current = { title: plainHeading(h[2] ?? ''), level: h[1].length, lines: keepHeading || MORE_THAN_TITLE.test(h[2] ?? '') ? [line] : [] };
				continue;
			}
		}
		current.lines.push(line);
	}
	close();
	return parts;
}

/** A Markdown file as documents to make: one, or one per heading with `split` (see the top of this file). */
export function importMarkdown(text: string, options: MarkdownImportOptions = {}): ImportedMarkdown[] {
	const { fields, body } = readFrontMatter(text);
	const named = typeof fields.title === 'string' || typeof fields.title === 'number' ? String(fields.title) : null;
	if (!options.split) return [{ fields, title: named, body }];
	const shared: FrontMatterFields = {};
	for (const [k, v] of Object.entries(fields)) if (k !== 'title') Object.defineProperty(shared, k, { value: v, enumerable: true, writable: true, configurable: true });
	const parts = splitMarkdown(body, options.split, options.keepHeading);
	if (!parts.length) return [{ fields, title: named, body: '' }];
	return parts.map((p) => (p.level === 0 ? { fields: { ...fields }, title: named, body: p.body } : { fields: { ...shared }, title: p.title, body: p.body }));
}
