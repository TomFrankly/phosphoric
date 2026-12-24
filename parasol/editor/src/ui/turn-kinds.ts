import type { EditorState } from 'prosemirror-state';
import { slashItemsOf } from '../core/runtime';
import { turnIntoFor } from '../extensions/block-commands';

/** The block kinds Turn into offers on this page. */
export const turnKinds = (state: EditorState) => turnIntoFor(state.schema, slashItemsOf(state).map((item) => item.id));
