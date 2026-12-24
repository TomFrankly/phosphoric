import type { IconName } from '../icons'

/** A question to start a new chat with (ChatStarters). */
export type ChatStarter = { text: string; icon?: IconName }

/** Where a tool call stands (ChatToolCall). */
export type ChatToolStatus = 'running' | 'done' | 'failed'
