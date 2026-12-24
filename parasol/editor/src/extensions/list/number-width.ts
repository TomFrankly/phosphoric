/**
 * How wide the page's numbers are, for the room a numbered row gives its number (editor-doc.css:
 * `--pm-number`, two digits and the period, and `--pm-digit`, each digit more). Fonts differ, and
 * the same font is wider where the system rounds each letter to a whole pixel, so the width is
 * measured from two hidden samples beside the editor, one pair for the whole page. A ResizeObserver
 * reports them after the browser's own layout and before it paints: no layout is forced, the first
 * paint already has the room, and a font that loads later, a new size or a weight is followed.
 */
import type { PluginView } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

const SAMPLES = [
	['pm-number-sample', '--pm-number'],
	['pm-digit-sample', '--pm-digit'],
] as const;

export function numberWidth(view: EditorView): PluginView {
	const host = view.dom.parentElement;
	if (!host || typeof ResizeObserver !== 'function') return {};
	const names = new Map<Element, string>();
	const observer = new ResizeObserver((entries) => {
		for (const { target, contentRect } of entries) if (contentRect.width) host.style.setProperty(names.get(target)!, `${contentRect.width}px`);
	});
	for (const [className, name] of SAMPLES) {
		const el = document.createElement('span');
		el.className = `pm-sample ${className}`;
		el.setAttribute('aria-hidden', 'true');
		names.set(el, name);
		host.append(el);
		observer.observe(el);
	}
	return {
		destroy() {
			observer.disconnect();
			for (const [el, name] of names) {
				el.remove();
				host.style.removeProperty(name);
			}
		},
	};
}
