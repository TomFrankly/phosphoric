/**
 * On a touch screen the format bar sits just above the on-screen keyboard, centered on the visible
 * area, as Notion's and Google Docs' apps put theirs. Over the selection it would sit
 * on the system's own Cut / Copy / Paste menu and the selection handles, and the keyboard would
 * cover it whenever the selection is low on the page.
 *
 * The visible area is the visual viewport: when the keyboard is up it is shorter than the window
 * (iOS keeps the window's height and only the visual viewport shrinks), and it scrolls inside the
 * window. A `position: fixed` element is placed in the window's coordinates, so the dock adds the
 * visual viewport's offset.
 *
 * In a native shell (a web view in an iOS or Android app) the keyboard covers the page and the
 * visual viewport keeps the window's height. The shell reports the keyboard's height instead
 * (`setKeyboardInset`, @parasolui/ui/viewport), and the visible area ends that much higher.
 */
import { keyboardInset } from '@parasolui/ui/viewport';


/** True on a device whose main pointer is a finger. */
export const touchScreen = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** The gap between the bar and the keyboard's top (or the screen's bottom). */
const GAP = 8;

type Area = { left: number; top: number; width: number; height: number };

const read = (): Area => {
	const vv = typeof window === 'undefined' ? null : window.visualViewport;
	const full = globalThis.innerHeight ?? 0;
	const covered = keyboardInset.current || overlay()?.boundingRect.height || 0;
	// Where the visual viewport did shrink for the keyboard, the reported height isn't taken off again.
	if (vv) return { left: vv.offsetLeft, top: vv.offsetTop, width: vv.width, height: covered && vv.height >= full - 1 ? Math.max(0, vv.height - covered) : vv.height };
	return { left: 0, top: 0, width: globalThis.innerWidth ?? 0, height: Math.max(0, full - covered) };
};

/**
 * The visible area, kept up to date while a component that reads it is mounted. Read on first use,
 * not as it's made: reading the visual viewport while a page mounts forces its first layout
 * early. With `active`, it follows the window only while `active()` is true (a menu docked on a
 * touch screen only), so a prop can turn it on and off.
 */
export function visibleArea(active: () => boolean = () => true) {
	let area = $state<Area | null>(null);
	$effect(() => {
		if (!active()) return;
		const vv = window.visualViewport;
		const update = () => (area = read());
		vv?.addEventListener('resize', update);
		vv?.addEventListener('scroll', update);
		window.addEventListener('resize', update);
		const keyboard = overlay();
		keyboard?.addEventListener('geometrychange', update);
		return () => {
			vv?.removeEventListener('resize', update);
			vv?.removeEventListener('scroll', update);
			window.removeEventListener('resize', update);
			keyboard?.removeEventListener('geometrychange', update);
		};
	});
	return {
		get current() {
			// A shell's report comes with no viewport event: read again while there is one.
			return keyboardInset.current ? (void area, read()) : (area ?? read());
		},
	};
}

/** Where a bar this size sits above the keyboard: `left` and `top` in window pixels. */
export function dockAboveKeyboard(area: Area, width: number, height: number) {
	return {
		left: Math.max(area.left + GAP, area.left + (area.width - width) / 2),
		top: area.top + area.height - height - GAP,
	};
}

/**
 * True where the app has turned on the VirtualKeyboard API's `overlaysContent` (Chrome and Edge on
 * Android): the keyboard then covers the page without shrinking the visual viewport, and
 * `env(keyboard-inset-height)` is its height. Safari and Firefox have no such API.
 */
export function keyboardOverlaid(): boolean {
	return !!overlay();
}

type VirtualKeyboard = EventTarget & { overlaysContent: boolean; boundingRect: DOMRect };
/** The VirtualKeyboard API where the app has it cover the page, else null. */
function overlay(): VirtualKeyboard | null {
	const keyboard = typeof navigator === 'undefined' ? null : (navigator as Navigator & { virtualKeyboard?: VirtualKeyboard }).virtualKeyboard;
	return keyboard?.overlaysContent ? keyboard : null;
}
