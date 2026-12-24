/**
 * Shortcuts as key caps, one cap per key (design rule 16). Every place the app shows a shortcut
 * renders it with `ShortcutKeys.svelte`, which splits it here. Pure: unit tested in
 * shortcut-keys.test.ts.
 */

/** The modifier symbols a combo may start with ('⌃⌥D', '⌘↵', '⌥↑'). */
const MODIFIER_SYMBOLS = new Set(['⌃', '⌥', '⇧', '⌘'])

/** Keys that read better spelled out or as a symbol than upper-cased. */
const NAMED: Record<string, string> = {
	space: 'Space',
	esc: 'esc',
	escape: 'esc',
	enter: '↵',
	return: '↵',
}

/** One key as its cap: letters upper case ('r' → 'R'), named keys spelled out. */
export function keyCap(key: string): string {
	const named = NAMED[key.toLowerCase()]
	if (named) return named
	return key.length === 1 ? key.toUpperCase() : key
}

/**
 * The keys of a shortcut, one cap each:
 * - an array is already split: ['⌃', '⇧', 'P'];
 * - 'Alt+R', 'Ctrl+Alt+D', 'Ctrl+↵' split on '+';
 * - '⌥R', '⌃⌥D', '⌘↵' split their leading modifier symbols off the key;
 * - anything else ('esc', '↵', 'M') is one key.
 */
export function shortcutKeys(combo: string | readonly string[] | null | undefined): string[] {
	if (!combo) return []
	if (Array.isArray(combo)) return combo.filter(Boolean).map((key) => keyCap(String(key)))
	const text = String(combo).trim()
	if (!text) return []
	if (text.length > 1 && text.includes('+') && !text.endsWith('++')) {
		const parts = text.split('+').map((part) => part.trim())
		if (parts.every(Boolean)) return parts.map(keyCap)
	}
	const chars = Array.from(text)
	const caps: string[] = []
	let i = 0
	while (i < chars.length - 1 && MODIFIER_SYMBOLS.has(chars[i])) caps.push(chars[i++])
	if (i === 0) return [keyCap(text)]
	caps.push(keyCap(chars.slice(i).join('')))
	return caps
}

/**
 * A chord shortcut (Shift plus Control on a Mac, Alt elsewhere) for the key it's on: ['⌃', '⇧', 'P'].
 */
export function chordKeys(key: string, mac: boolean): string[] {
	return [...(mac ? ['⌃', '⇧'] : ['Alt', 'Shift']), keyCap(key)]
}

/** Whether keys read the Mac way (⌘, ⌃), from the popup's OS, else the browser's platform. */
export function isMacOs(os?: string): boolean {
	if (os === 'mac') return true
	if (os && os !== 'unknown') return false
	return /Mac|iPhone|iPad/i.test(globalThis.navigator?.platform ?? '')
}

/** A cap's modifier, Mac symbol or spelled out. */
const MODIFIER_OF: Record<string, 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'> = {
	'⌥': 'altKey',
	alt: 'altKey',
	option: 'altKey',
	'⌃': 'ctrlKey',
	ctrl: 'ctrlKey',
	control: 'ctrlKey',
	'⌘': 'metaKey',
	cmd: 'metaKey',
	meta: 'metaKey',
	'⇧': 'shiftKey',
	shift: 'shiftKey',
}

/** Caps whose KeyboardEvent.key is spelled differently. */
const EVENT_KEY_OF: Record<string, string> = {
	'↑': 'ArrowUp',
	'↓': 'ArrowDown',
	'←': 'ArrowLeft',
	'→': 'ArrowRight',
	'↵': 'Enter',
	esc: 'Escape',
	Space: ' ',
}

/**
 * Whether a keydown is the shortcut a key cap shows ('⌥↑', 'Alt+R', '⌃⌥D'): the same
 * modifiers, exactly, and the same key. Letters and digits match on the physical key, since
 * Option changes the typed character on a Mac.
 */
export function matchesShortcut(
	combo: string | readonly string[] | null | undefined,
	event: Pick<KeyboardEvent, 'key' | 'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>,
): boolean {
	const caps = shortcutKeys(combo)
	if (!caps.length) return false
	const wanted = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false }
	for (const cap of caps.slice(0, -1)) {
		const modifier = MODIFIER_OF[cap] ?? MODIFIER_OF[cap.toLowerCase()]
		if (!modifier) return false
		wanted[modifier] = true
	}
	for (const modifier of Object.keys(wanted) as (keyof typeof wanted)[]) {
		if (wanted[modifier] !== !!event[modifier]) return false
	}
	const key = caps[caps.length - 1]
	if (/^[A-Z]$/.test(key)) return event.code === `Key${key}`
	if (/^[0-9]$/.test(key)) return event.code === `Digit${key}`
	return event.key === (EVENT_KEY_OF[key] ?? key)
}
