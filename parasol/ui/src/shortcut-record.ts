/**
 * Recording a shortcut: a key press read as an ActionRegistry binding (`Mod+Shift+K`), or the
 * reason it can't be one. ShortcutSettings uses it; any app's own rebinding UI can too. Pure:
 * unit tested in shortcut-record.test.ts.
 *
 * - A letter or digit is saved as the typed character when it is a–z or 0–9, so AZERTY and Dvorak
 *   people get the key they see. Otherwise the physical key decides: a Cyrillic or Greek layout,
 *   or a character Option changed on a Mac (⌥K types ˚), still saves K. A symbol pressed with Shift
 *   or Alt is saved as its physical key (Shift+/ is `Shift+/`, not `?`).
 * - It needs ⌘, Ctrl or Alt (Shift alone doesn't count): a plain key would type.
 * - Tab, Esc and the modifier keys themselves can't be shortcuts; AltGr types characters, so it
 *   is refused; the Windows key belongs to Windows.
 * - Keys the browser or the system keeps for itself (⌘T, ⌘W, ⌘Q…) are refused with the reason.
 */
import { formatKey, isAltGr, normalBinding, type KeyEventLike, type Platform } from './actions'

/** A key that can't be rebound to anything, with what it does instead. */
export type ReservedKey = { binding: string; platforms: Platform[]; reason: string }

const both: Platform[] = ['mac', 'windows']

/**
 * Keys the browser or the system keeps: a page never sees them, or can't stop what they do.
 * From a keyboard audit (⌘N/T/W/Q, ⌘⇧N/T/W, ⌘L) and the systems' own.
 */
export const RESERVED_KEYS: ReservedKey[] = [
	{ binding: 'Mod+N', platforms: both, reason: 'the browser opens a new window' },
	{ binding: 'Mod+Shift+N', platforms: both, reason: 'the browser opens a private window' },
	{ binding: 'Mod+T', platforms: both, reason: 'the browser opens a new tab' },
	{ binding: 'Mod+Shift+T', platforms: both, reason: 'the browser reopens the last closed tab' },
	{ binding: 'Mod+W', platforms: both, reason: 'the browser closes the tab' },
	{ binding: 'Mod+Shift+W', platforms: both, reason: 'the browser closes the window' },
	{ binding: 'Mod+Q', platforms: ['mac'], reason: 'it quits the browser' },
	{ binding: 'Mod+L', platforms: both, reason: 'the browser goes to the address bar' },
	{ binding: 'Mod+Tab', platforms: both, reason: 'the system switches apps or tabs' },
	{ binding: 'Mod+Shift+Tab', platforms: both, reason: 'the system switches apps or tabs' },
	{ binding: 'Ctrl+Tab', platforms: ['mac'], reason: 'the browser switches tabs' },
	{ binding: 'Ctrl+Shift+Tab', platforms: ['mac'], reason: 'the browser switches tabs' },
	{ binding: 'Mod+H', platforms: ['mac'], reason: 'macOS hides the app' },
	{ binding: 'Mod+M', platforms: ['mac'], reason: 'macOS minimizes the window' },
	{ binding: 'Mod+Space', platforms: ['mac'], reason: 'macOS opens Spotlight' },
	{ binding: 'Alt+F4', platforms: ['windows'], reason: 'Windows closes the window' },
	{ binding: 'Alt+Tab', platforms: ['windows'], reason: 'Windows switches apps' },
]

/** Keys that work but clash with something people may use: shown as a warning, not refused. */
export const WARN_KEYS: ReservedKey[] = [
	{ binding: 'Alt+Shift+T', platforms: ['windows'], reason: 'Chrome on Windows uses it to focus its toolbar' },
	{ binding: 'Alt+Shift+I', platforms: ['windows'], reason: 'Chrome on Windows uses it to send feedback' },
	{ binding: 'Alt+Shift+A', platforms: ['windows'], reason: 'Chrome on Windows uses it to focus a dialog' },
]

function find(list: ReservedKey[], binding: string, platform: Platform): ReservedKey | undefined {
	const want = normalBinding(binding, platform)
	return list.find((r) => r.platforms.includes(platform) && normalBinding(r.binding, platform) === want)
}

/** Why the browser or system keeps a key on a platform, or null when it's free. */
export function reservedReason(binding: string, platform: Platform, reserved: ReservedKey[] = RESERVED_KEYS): string | null {
	return find(reserved, binding, platform)?.reason ?? null
}

/** What a key might clash with on a platform (Chrome's Shift+Alt+T on Windows), or null. */
export function keyWarning(binding: string, platform: Platform, warn: ReservedKey[] = WARN_KEYS): string | null {
	return find(warn, binding, platform)?.reason ?? null
}

/** Physical keys whose symbol doesn't follow from the code's name. */
const SYMBOL_OF: Record<string, string> = {
	Equal: '=',
	Minus: '-',
	BracketLeft: '[',
	BracketRight: ']',
	Slash: '/',
	Comma: ',',
	Period: '.',
	Backslash: '\\',
	Semicolon: ';',
	Quote: "'",
	Backquote: '`',
}

/** Keys that can be a shortcut's key by name. */
const NAMED = /^(Enter|Backspace|Delete|Insert|Home|End|PageUp|PageDown|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|F([1-9]|1[0-9]|2[0-4]))$/

/** Keys that never become a shortcut, with why. */
const NEVER: Record<string, string> = {
	Tab: 'Tab moves between controls',
	Escape: 'Esc cancels',
	CapsLock: 'Caps Lock is a lock key',
	NumLock: 'Num Lock is a lock key',
	ScrollLock: 'Scroll Lock is a lock key',
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'OS', 'Hyper', 'Super', 'Fn', 'FnLock'])

/**
 * The key part of a binding, from a press: a–z / 0–9 as typed, else the physical key, else a
 * named key or the typed symbol. Null when it can't be a shortcut's key (a dead key, IME).
 */
export function recordedKey(e: Pick<KeyEventLike, 'key' | 'code' | 'shiftKey' | 'altKey'>): string | null {
	if (e.key === ' ' || e.code === 'Space') return 'Space'
	const typed = e.key.length === 1 ? e.key.toLowerCase() : ''
	if (/^[a-z0-9]$/.test(typed) && !e.altKey) return typed.toUpperCase()
	const physical = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(e.code)
	if (physical) return physical[1] ?? physical[2]
	if ((e.shiftKey || e.altKey || typed === '') && SYMBOL_OF[e.code]) return SYMBOL_OF[e.code]
	if (NAMED.test(e.key)) return e.key
	if (typed && !/\s/.test(typed) && e.key !== 'Dead' && e.key !== 'Unidentified') return e.key
	return null
}

export type Recorded =
	/** A modifier alone so far: keep listening. */
	| { kind: 'wait' }
	/** Esc on its own: stop recording, change nothing. */
	| { kind: 'cancel' }
	/** Not a shortcut, with the line to show. */
	| { kind: 'refused'; reason: string }
	| { kind: 'binding'; binding: string }

export type RecordOptions = {
	/** The machine the key was pressed on: ⌘ is `Mod` on a Mac, Ctrl elsewhere. */
	mac: boolean
	/** The platform the binding is for (whose reserved keys apply). Defaults to the machine's. */
	platform?: Platform
	/** Keys to refuse. Defaults to RESERVED_KEYS (an app in its own window can pass fewer). */
	reserved?: ReservedKey[]
	/** Who has these keys already, if anyone: a key that's taken is refused. */
	taken?: (binding: string) => string | null | undefined
}

/** A key press, read as a shortcut to record (Recorded). */
export function recordKey(e: KeyEventLike, options: RecordOptions): Recorded {
	const { mac } = options
	const platform = options.platform ?? (mac ? 'mac' : 'windows')
	if (MODIFIER_KEYS.has(e.key)) return { kind: 'wait' }
	const anyMod = e.metaKey || e.ctrlKey || e.altKey || e.shiftKey
	if (e.key === 'Escape' && !anyMod) return { kind: 'cancel' }
	if (isAltGr(e)) return { kind: 'refused', reason: 'AltGr types characters, so it can’t be part of a shortcut.' }
	if (NEVER[e.key]) return { kind: 'refused', reason: `${NEVER[e.key]}, so it can’t be a shortcut.` }
	if (!mac && e.metaKey) return { kind: 'refused', reason: 'The Windows key belongs to Windows. Use Ctrl or Alt.' }
	if (!(e.metaKey || e.ctrlKey || e.altKey)) {
		return { kind: 'refused', reason: mac ? 'Add ⌘, ⌥ or ⌃: a key on its own would type.' : 'Add Ctrl or Alt: a key on its own would type.' }
	}
	const key = recordedKey(e)
	if (!key) return { kind: 'refused', reason: 'That key can’t be part of a shortcut.' }
	const mods: string[] = []
	if (mac) {
		if (e.metaKey) mods.push('Mod')
		if (e.ctrlKey) mods.push('Ctrl')
	} else if (e.ctrlKey) mods.push('Mod')
	if (e.altKey) mods.push('Alt')
	if (e.shiftKey) mods.push('Shift')
	const binding = [...mods, key].join('+')
	const shown = formatKey(binding, platform === 'mac')
	const kept = reservedReason(binding, platform, options.reserved)
	if (kept) return { kind: 'refused', reason: `${shown} can’t be used: ${kept}.` }
	const owner = options.taken?.(binding)
	if (owner) return { kind: 'refused', reason: `${shown} is already used by “${owner}”.` }
	return { kind: 'binding', binding }
}
