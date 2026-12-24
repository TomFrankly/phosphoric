/**
 * The table's row and column menus (TableMenu.svelte, loaded once the page has shown) for the page editor: an extension with only
 * UI, so the table extension itself imports no Svelte.
 */
import type { Extension } from '../core/extension';
import TableMenu from './TableMenuLater.svelte';

export const tableUI: Extension = { name: 'table-menu', requires: ['table'], ui: [TableMenu] };
