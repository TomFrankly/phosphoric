/**
 * A database view block in Markdown: one leaf directive line naming the database and its tabs,
 *
 *   ::database[Tasks]{db="tasks" views="v1 v2" tabs="Table | Board" default="v1"}
 *
 * so the Markdown mirror reads as what the page shows, and reading it back gives the same block.
 * A block still waiting for a database writes `::database{pending="board"}`. No DOM or Svelte: a
 * server reads and writes it with this.
 */
import type { Node } from 'prosemirror-model';
import type { MarkdownRules } from '../../core/markdown';
import { readDirective, labelFrom, labelText } from '../directive';
import { attributeOf, withAttribute } from '../../markdown/attributes';

const NAME = 'database';
const SEP = ' | ';

/** The block as its line. */
export function writeDatabase(node: Node): string {
	const a = node.attrs as { database: string; title: string; default: string; pending: string };
	const views: string[] = [];
	const names: string[] = [];
	node.forEach((t) => {
		views.push(String(t.attrs.view));
		names.push(String(t.attrs.name ?? '').replaceAll('|', '/'));
	});
	let block: string | null = null;
	if (a.database) block = withAttribute(block, 'db', a.database);
	if (views.length) block = withAttribute(block, 'views', views.join(' '));
	if (names.some(Boolean)) block = withAttribute(block, 'tabs', names.join(SEP));
	if (a.default) block = withAttribute(block, 'default', a.default);
	if (a.pending) block = withAttribute(block, 'pending', a.pending);
	return `::${NAME}${a.title ? `[${labelFrom(a.title)}]` : ''}${block ?? ''}`;
}

/** A line as the block's parts, or null when it isn't one. */
export function readDatabase(line: string): { attrs: { database: string; title: string; default: string; pending: string }; tabs: { view: string; name: string }[] } | null {
	const d = readDirective(line);
	if (!d || d.name !== NAME) return null;
	const views = (attributeOf(d.attributes, 'views') ?? '').split(/\s+/).filter(Boolean);
	const names = (attributeOf(d.attributes, 'tabs') ?? '').split(SEP);
	return {
		attrs: { database: attributeOf(d.attributes, 'db') ?? '', title: labelText(d.label), default: attributeOf(d.attributes, 'default') ?? '', pending: attributeOf(d.attributes, 'pending') ?? '' },
		tabs: views.map((view, i) => ({ view, name: (names[i] ?? '').trim() })),
	};
}

export const databaseMarkdown: MarkdownRules = {
	blocks: [
		{
			name: 'database',
			// 95: before a host's directives (90), which would read any `::name` line.
			priority: 95,
			starts: (lines, at) => !!readDatabase(lines[at]),
			parse(lines, at, md) {
				const read = readDatabase(lines[at]);
				if (!read) return null;
				const { database_tab } = md.schema.nodes;
				return { node: md.schema.nodes.database.create(read.attrs, read.tabs.map((t) => database_tab.create(t))), lines: 1 };
			},
		},
	],
	write: { database: (node) => writeDatabase(node), database_tab: () => '' },
};
