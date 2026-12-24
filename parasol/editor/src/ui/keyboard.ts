/**
 * `@parasolui/editor/keyboard`: what a native shell (a web view in an iOS or Android app) and the
 * editor say to each other about its on-screen keyboard. `setKeyboardInset(px)` reports the
 * keyboard's height, so the keyboard toolbar, the format bar and the `/` menu dock on its top edge
 * where the visual viewport doesn't shrink for it. `setKeyboardToolbarHost` hands the keyboard
 * toolbar to the shell to draw (its tools as data, `keyboardTools`), with the page still running
 * each tool (`runKeyboardTool`).
 */
export { keyboardInset, setKeyboardInset } from '@parasolui/ui/viewport';
export { keyboardToolbarHost, setKeyboardToolbarHost, type KeyboardCardItem, type KeyboardGridItem, type KeyboardTool, type KeyboardToolbarHost } from './keyboard-host.svelte';
export { blockCard, blockItems, insertBlock, keyboardTools, runBlockCard, runKeyboardTool } from './keyboard-toolbar';
