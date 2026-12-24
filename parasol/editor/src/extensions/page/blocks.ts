/**
 * Where a document's page blocks are, and the editor's own page: the small reads the sync plugin,
 * the commands and the tests share. Pure over ProseMirror.
 */
import type { Node } from 'prosemirror-model';
import type { EditorState } from 'prosemirror-state';
import { runtimeOf } from '../../core/runtime';

export type PageBlock = { pos: number; node: Node; page: string };

/** Every page block in the document, in order (in quotes too). */
export function pageBlocks(doc: Node): PageBlock[] {
	const out: PageBlock[] = [];
	doc.descendants((node, pos) => {
		if (node.type.name === 'page') out.push({ pos, node, page: String(node.attrs.page) });
		return !node.isTextblock && !node.isAtom;
	});
	return out;
}

/** The pages a document's page blocks hold, in order, each once. */
export const pageIds = (doc: Node): string[] => [...new Set(pageBlocks(doc).map((b) => b.page).filter(Boolean))];

/** The page this editor edits (`createEditor({ page })`, PageEditor's `id`); '' when it wasn't told. */
export const pageOf = (state: EditorState): string => String(runtimeOf(state)?.ctx.options.page ?? '');
