/**
 * Find and replace with its bar: the find extension (extensions/find, no Svelte) and the bar it
 * opens (FindBar.svelte). What PageEditor's `find` adds; any editor can add them the same way.
 */
import type { Extension } from '../core/extension';
import { find } from '../extensions/find';
import FindBar from './FindBar.svelte';

export const findBar: Extension = { name: 'find-bar', requires: ['find'], ui: [FindBar] };

/** Find and replace and its bar, to add after an editor's other extensions. */
export const findExtensions: Extension[] = [find, findBar];
