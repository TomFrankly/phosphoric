/**
 * Keys as data (`Mod-Shift-s`) as a menu or a tooltip shows them (`⌘⇧S`), as the old format bar
 * wrote them by hand.
 *
 * New in the restructure.
 */
const GLYPHS: Record<string, string> = { Mod: '⌘', Meta: '⌘', Cmd: '⌘', Ctrl: '⌃', Control: '⌃', Shift: '⇧', Alt: '⌥', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: '↵', Backspace: '⌫' };

export function keyLabel(keys: string): string {
	const parts = keys.split(/-(?!$)/);
	const key = parts.pop() ?? '';
	return parts.map((p) => GLYPHS[p] ?? p).join('') + (GLYPHS[key] ?? (key.length === 1 ? key.toUpperCase() : key));
}
