/**
 * Where a caret offset in a textarea is on screen, and which offset is nearest a point on its last
 * line: a textarea can't measure its own text, so a hidden copy of it (same box, font and wrapping)
 * is laid over it and measured with a Range. For the page title's Up and Down (ui/title-flow.ts).
 */

const COPIED = [
	'boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
	'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderStyle',
	'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant', 'fontStretch', 'letterSpacing',
	'wordSpacing', 'lineHeight', 'textTransform', 'textIndent', 'tabSize', 'overflowWrap', 'wordBreak',
] as const;

/** A caret's place: its left edge and its line's top, in viewport pixels. */
export interface CaretPoint {
	left: number;
	top: number;
}

/** Runs `measure` with a hidden copy of the field laid exactly over it, then takes the copy away. */
function withMirror<T>(field: HTMLTextAreaElement, measure: (text: Text, at: (offset: number) => CaretPoint) => T): T {
	const style = getComputedStyle(field);
	const box = field.getBoundingClientRect();
	const mirror = document.createElement('div');
	for (const key of COPIED) mirror.style[key] = style[key];
	Object.assign(mirror.style, { position: 'fixed', left: `${box.left}px`, top: `${box.top}px`, boxSizing: 'border-box', width: `${box.width}px`, visibility: 'hidden', whiteSpace: 'pre-wrap', pointerEvents: 'none', borderColor: 'transparent' });
	const text = document.createTextNode(field.value);
	mirror.append(text);
	document.body.append(mirror);
	const range = document.createRange();
	const len = field.value.length;
	const at = (offset: number): CaretPoint => {
		// The edge of the character before the offset (its right) or after it (its left): a collapsed
		// range can measure as nothing at a line's end. After a space, the next character's left: a
		// space that wraps stays at the end of the line above, and the caret after it starts the next.
		const after = offset < len && (offset === 0 || /\s/.test(field.value[offset - 1]));
		if (offset > 0 && !after) {
			range.setStart(text, offset - 1);
			range.setEnd(text, offset);
			const rects = range.getClientRects();
			const r = rects[rects.length - 1] ?? range.getBoundingClientRect();
			return { left: r.right, top: r.top };
		}
		if (len > 0) {
			range.setStart(text, offset);
			range.setEnd(text, offset + 1);
			const r = range.getClientRects()[0] ?? range.getBoundingClientRect();
			return { left: r.left, top: r.top };
		}
		const r = mirror.getBoundingClientRect();
		return { left: r.left + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth), top: r.top + parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth) };
	};
	try {
		return measure(text, at);
	} finally {
		mirror.remove();
	}
}

/** Two tops this close are one line. */
const SAME_LINE = 2;

/** The caret at `offset`, on screen. */
export function caretPoint(field: HTMLTextAreaElement, offset: number): CaretPoint {
	return withMirror(field, (_, at) => at(offset));
}

/** The caret at `offset` is on the field's last line (Down leaves the field from there). */
export function onLastLine(field: HTMLTextAreaElement, offset: number): boolean {
	return withMirror(field, (_, at) => Math.abs(at(offset).top - at(field.value.length).top) <= SAME_LINE);
}

/** The offset on the field's last line nearest `x` (Up from below lands there). */
export function offsetOnLastLine(field: HTMLTextAreaElement, x: number): number {
	const len = field.value.length;
	return withMirror(field, (_, at) => {
		const last = at(len).top;
		let best = len;
		let distance = Infinity;
		for (let i = len; i >= 0; i--) {
			const p = at(i);
			if (Math.abs(p.top - last) > SAME_LINE) break;
			const d = Math.abs(p.left - x);
			if (d < distance) ((distance = d), (best = i));
		}
		return best;
	});
}
