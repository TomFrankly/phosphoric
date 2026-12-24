/**
 * Callouts in Markdown, the callout extension's `markdown` (extensions/callout):
 * GitHub's alerts, `> [!NOTE]` (TIP, IMPORTANT, WARNING, CAUTION) on a quote's first line, then the
 * callout's blocks. A callout made in the editor is written that way, its kind upper case; one with
 * no kind is `> [!CALLOUT]`.
 *
 * Any `[!type]` reads as a callout, as Obsidian reads it: the type in any case (Obsidian's types,
 * `info`, `todo`, `success`, `bug` and the rest, take the kind nearest in colour: CALLOUT_TYPES;
 * one it doesn't know is a note), then a fold mark (`-` folded, `+` open) and a title, all
 * optional: `> [!faq]- Can it fold?`. The type as written (`marker`), the fold (`fold`) and the
 * title (`summary`) are kept and written back the same, so long as the kind isn't changed. The
 * title shows in place of the kind's name; the fold mark is only kept (a callout here doesn't fold).
 * A kind reads with its icon, as GitHub draws it, and an Obsidian type with Obsidian's; Markdown
 * keeps no other icon (nor colour, as for every block).
 *
 * Node: `callout` (blocks, `kind`: note, tip, important, warning, caution or null; `icon`;
 * `marker`, `fold`, `summary`).
 */
import type { MarkdownRules } from '../../core/markdown';

/** GitHub's five alert kinds, in GitHub's order. */
export const CALLOUT_KINDS = ['note', 'tip', 'important', 'warning', 'caution'] as const;
export type CalloutKind = (typeof CALLOUT_KINDS)[number];
export const calloutKind = (raw: unknown): CalloutKind => CALLOUT_KINDS.find((k) => k === String(raw ?? '').toLowerCase()) ?? 'note';
/** The kind, or null for a callout with none: anything that isn't one of the five. */
export const calloutKindOrNone = (raw: unknown): CalloutKind | null => CALLOUT_KINDS.find((k) => k === String(raw ?? '').toLowerCase()) ?? null;

/** Each kind's icon, as GitHub draws its alerts (Lucide's closest). */
export const CALLOUT_ICONS: Record<CalloutKind, `lucide:${string}`> = {
	note: 'lucide:info',
	tip: 'lucide:lightbulb',
	important: 'lucide:message-square-warning',
	warning: 'lucide:triangle-alert',
	caution: 'lucide:octagon-alert',
};
/** A kind's icon as a callout's `icon` holds it (an icon value, @parasolui/ui/icon-value). */
export const kindIcon = (kind: CalloutKind) => ({ type: 'icon', name: CALLOUT_ICONS[kind] });

/**
 * Obsidian's callout types and aliases that aren't GitHub's kinds, each with the kind nearest its
 * colour and Obsidian's icon (Lucide's, as Obsidian draws them). Quotes, grey in Obsidian, are notes.
 */
export const CALLOUT_TYPES: Record<string, { kind: CalloutKind; icon: `lucide:${string}` }> = {
	abstract: { kind: 'note', icon: 'lucide:clipboard-list' },
	summary: { kind: 'note', icon: 'lucide:clipboard-list' },
	tldr: { kind: 'note', icon: 'lucide:clipboard-list' },
	info: { kind: 'note', icon: 'lucide:info' },
	todo: { kind: 'note', icon: 'lucide:circle-check' },
	hint: { kind: 'tip', icon: 'lucide:flame' },
	success: { kind: 'tip', icon: 'lucide:check' },
	check: { kind: 'tip', icon: 'lucide:check' },
	done: { kind: 'tip', icon: 'lucide:check' },
	question: { kind: 'warning', icon: 'lucide:circle-help' },
	help: { kind: 'warning', icon: 'lucide:circle-help' },
	faq: { kind: 'warning', icon: 'lucide:circle-help' },
	attention: { kind: 'warning', icon: 'lucide:triangle-alert' },
	failure: { kind: 'caution', icon: 'lucide:x' },
	fail: { kind: 'caution', icon: 'lucide:x' },
	missing: { kind: 'caution', icon: 'lucide:x' },
	danger: { kind: 'caution', icon: 'lucide:zap' },
	error: { kind: 'caution', icon: 'lucide:zap' },
	bug: { kind: 'caution', icon: 'lucide:bug' },
	example: { kind: 'important', icon: 'lucide:list' },
	quote: { kind: 'note', icon: 'lucide:quote' },
	cite: { kind: 'note', icon: 'lucide:quote' },
};

/** Obsidian's type of that name; `[!constructor]` isn't one, though every object has it. */
const typeNamed = (t: string) => (Object.hasOwn(CALLOUT_TYPES, t) ? CALLOUT_TYPES[t] : undefined);

/** The kind a `[!type]` reads as: GitHub's kind of that name, Obsidian's type's, null for `callout`, else a note. */
export function typeKind(type: string): CalloutKind | null {
	const t = type.toLowerCase();
	if (t === 'callout') return null;
	return calloutKindOrNone(t) ?? typeNamed(t)?.kind ?? 'note';
}

/** The icon a `[!type]` reads with: its kind's, or for an Obsidian type, Obsidian's. Null for `callout`. */
export function typeIcon(type: string) {
	const kind = typeKind(type);
	const own = !calloutKindOrNone(type) && typeNamed(type.toLowerCase());
	return own ? { type: 'icon', name: own.icon } : kind ? kindIcon(kind) : null;
}

/**
 * The name a callout shows in place of its kind's: its title, or a type that isn't its kind's
 * name (`[!info]` shows Info, as Obsidian does); null to show the kind's.
 */
export function calloutTitle(attrs: { kind?: unknown; marker?: unknown; summary?: unknown }): string | null {
	if (typeof attrs.summary === 'string' && attrs.summary.trim()) return attrs.summary.trim();
	const type = typeof attrs.marker === 'string' ? attrs.marker : '';
	if (!type || typeKind(type) !== calloutKindOrNone(attrs.kind) || calloutKindOrNone(type)) return null;
	return type[0].toUpperCase() + type.slice(1).toLowerCase();
}

/**
 * `[!type]` on a quote's first line: the type (letters, digits, `-` and `_`), then optionally `-`
 * or `+` and, after a space, a title. `[!NOTE]` alone is GitHub's alert.
 */
export const CALLOUT_HEAD = /^ {0,3}\[!([A-Za-z0-9_-]+)\]([+-]?)(?:[ \t]+(.*?))?[ \t]*$/s;
const QUOTE = /^ {0,3}>/;
const unquote = (line: string) => line.replace(/^ {0,3}> ?/, '');

export const calloutMarkdown: MarkdownRules = {
	blocks: [
		{
			name: 'callout',
			// 55: before a plain quote (50).
			priority: 55,
			starts: (lines, at) => QUOTE.test(lines[at]) && CALLOUT_HEAD.test(unquote(lines[at])),
			parse(lines, at, md) {
				const inner: string[] = [];
				let i = at;
				for (; i < lines.length && QUOTE.test(lines[i]); i++) inner.push(unquote(lines[i]));
				const [, type, fold, title] = CALLOUT_HEAD.exec(inner[0])!;
				const body = md.blocks(inner.slice(1));
				const { callout, paragraph } = md.schema.nodes;
				const attrs = { kind: typeKind(type), icon: typeIcon(type), marker: type, fold: fold || null, summary: title || null };
				return { node: callout.create(attrs, body.length ? body : [paragraph.create()]), lines: i - at };
			},
		},
	],
	write: {
		callout(node, md) {
			const inner = md.blocks(node);
			const kind = calloutKindOrNone(node.attrs.kind);
			const { marker, fold, summary } = node.attrs;
			// The type as it was read, while the kind is still the one it reads as; else GitHub's.
			const type = typeof marker === 'string' && /^[A-Za-z0-9_-]+$/.test(marker) && typeKind(marker) === kind ? marker : (kind ?? 'callout').toUpperCase();
			const head = `[!${type}]${fold === '-' || fold === '+' ? fold : ''}${typeof summary === 'string' && summary.trim() ? ` ${summary.trim()}` : ''}`;
			return [head, ...(inner ? inner.split('\n') : [])].map((l) => (l ? `> ${l}` : '>')).join('\n');
		},
	},
};
