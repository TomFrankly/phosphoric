/**
 * `@parasolui/ui/undo`: ⌘Z for whatever was changed last, wherever focus is, and the app-wide stack of
 * named steps the toast and the History panel read.
 */
export { installUndoRouter, registerUndo, resetUndoRouter, routeUndo } from '../undo-router'
export type { UndoOptions, UndoRegistration, UndoSurface } from '../undo-router'
export { CommandStack, stepText } from '../command-stack.svelte'
export type { Command, CommandStackOptions, Done } from '../command-stack.svelte'
