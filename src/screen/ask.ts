/** What the command box can be asked to show. */
export type Command = { label: string; hint?: string; run: () => void }
export type Ask =
	| { kind: 'list'; title: string; commands: Command[] }
	/** `secret` draws dots for what is typed. */
	| { kind: 'line'; title: string; value: string; secret?: boolean; done: (value: string) => void }
