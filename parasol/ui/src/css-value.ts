/**
 * Values from data on their way into a `style:` directive. Svelte writes a component's first style
 * as one string of CSS, so a value holding `;` ends its own declaration and starts another
 * (`position: fixed` over the page, a `url(…)` that calls out). These let only a color through.
 *
 *   <i style:background={cssColor(item.color)}></i>
 *   <i style:--dot={hueVar(item.hue)}></i>
 */
import { isHue } from './icon-value/value'

/** A hue's CSS variable: its solid color, or its `text` or `tint` role. Gray for anything that isn't one of the kit's hues. */
export const hueVar = (hue: unknown, role?: 'text' | 'tint'): string => `var(--parasol-hue-${isHue(hue) ? hue : 'gray'}${role ? `-${role}` : ''})`

/** What a color or a gradient is written with: no `;`, `:`, quote, brace, backslash or line end. */
const PLAIN = /^[\w#%.,/()*+ -]+$/
/** Functions that load something or read the page. */
const LOADS = /(?:url|src|image|image-set|cross-fade|element|attr|env)\(/i

/** `value` when it reads as a CSS color or gradient (`#fa0`, `var(--x)`, `color-mix(…)`), else undefined. */
export function cssColor(value: unknown): string | undefined {
	if (typeof value !== 'string' || !PLAIN.test(value) || LOADS.test(value)) return undefined
	let open = 0
	for (const c of value) {
		if (c === '(') open++
		else if (c === ')' && --open < 0) return undefined
	}
	return open ? undefined : value
}

/** `src` as a CSS `url("…")`: whatever would end the string is percent-encoded. */
export const cssUrl = (src: string): string => `url("${src.replace(/["\\\n\r\f]/g, encodeURIComponent)}")`
