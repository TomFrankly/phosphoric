/**
 * An icon as a value: what a page, a row or a folder keeps as its icon, and what `Icon` draws.
 * One shape for every kind, as Notion's API has:
 *
 *   { type: 'icon', name: 'lucide:house', color: 'blue' }   an icon from a set (Iconify's set:name)
 *   { type: 'emoji', emoji: '🚀' }                           an emoji, drawn as text
 *   { type: 'picture', src: 'https://…/logo.png' }           a picture (uploaded or linked)
 *
 * The model stays permissive: any Iconify name, any emoji, any https / data / blob address. An
 * app that wants less (no pictures, only its own set) narrows the picker's sources, not the value.
 *
 * A plain string is an icon too (`iconOf`), so a text property can hold one: "lucide:house",
 * "🚀" or an address. `iconText` writes one back (it drops the colour).
 */
import { HUES, type Hue } from '@parasolui/tokens/hues'


export type IconValue =
	| { type: 'icon'; /** An Iconify name, set and icon: "lucide:house", "tabler:home". */ name: string; /** A hue from @parasolui/tokens; the set's own colour when left out. */ color?: Hue }
	| {
			type: 'emoji'
			/** The emoji itself: "🚀". */
			emoji: string
			/** Its name, when known ("Rocket"): read out and shown in tooltips. */
			label?: string
			/** A hue for the tile an app draws behind it (IconPicker's `backgrounds`); no tile when left out. */
			background?: Hue
	  }
	| { type: 'picture'; /** An https, data: or blob: address, or a path on the app's own site ("/sprites/25.png"). */ src: string; title?: string }

/**
 * What may hold an icon as stored (a node's `icon` in @parasolui/tree, a data view's icon field): a value,
 * a string, or any object shaped like one. Drawn (Icon) and read (iconOf) after checking, so a
 * wrong one draws nothing.
 */
export type IconLike = IconValue | string | { type: string; [key: string]: unknown } | null | undefined

/** An Iconify name: a set prefix and an icon name ("lucide:house", "simple-icons:github"). */
const ICONIFY_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*:[a-z0-9]+(?:[-_][a-z0-9]+)*$/
/** Addresses a picture icon may have, and a path on the app's own site. http: is left out: a page served over https can't show it without a warning. */
const PICTURE_SRC = /^(?:https:\/\/|data:image\/|blob:|\/(?![/\\]))/i
/** Text that is drawn as an emoji: pictographs, flags, keycaps, joined sequences. */
const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[#*0-9]️?⃣)/u

export const isHue = (v: unknown): v is Hue => typeof v === 'string' && (HUES as readonly string[]).includes(v)

/** Whether `text` is one emoji (a joined family, a flag and a keycap count as one). */
export function isEmoji(text: string): boolean {
	const t = text.trim()
	if (!t || t.length > 32 || !EMOJI.test(t)) return false
	const Segmenter = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter
	return Segmenter ? [...new Segmenter(undefined, { granularity: 'grapheme' }).segment(t)].length === 1 : true
}

/**
 * Anything that may be an icon, as one: a value (checked), or a string ("lucide:house", "🚀", an
 * address). Null for anything else, so stored data that went wrong draws nothing rather than
 * breaking the row.
 */
export function iconOf(input: unknown): IconValue | null {
	if (typeof input === 'string') {
		const t = input.trim()
		if (ICONIFY_NAME.test(t)) return { type: 'icon', name: t }
		if (PICTURE_SRC.test(t)) return { type: 'picture', src: t }
		if (isEmoji(t)) return { type: 'emoji', emoji: t }
		return null
	}
	if (!input || typeof input !== 'object') return null
	const v = input as Record<string, unknown>
	if (v.type === 'icon' && typeof v.name === 'string' && ICONIFY_NAME.test(v.name)) return isHue(v.color) ? { type: 'icon', name: v.name, color: v.color } : { type: 'icon', name: v.name }
	if (v.type === 'emoji' && typeof v.emoji === 'string' && isEmoji(v.emoji))
		return { type: 'emoji', emoji: v.emoji, ...(typeof v.label === 'string' && { label: v.label }), ...(isHue(v.background) && { background: v.background }) }
	if (v.type === 'picture' && typeof v.src === 'string' && PICTURE_SRC.test(v.src)) return typeof v.title === 'string' ? { type: 'picture', src: v.src, title: v.title } : { type: 'picture', src: v.src }
	return null
}

/** The icon as one string, for a text property: its Iconify name, the emoji or the address. The colour (and an emoji's background) isn't kept. */
export function iconText(icon: IconValue): string {
	return icon.type === 'icon' ? icon.name : icon.type === 'emoji' ? icon.emoji : icon.src
}

/**
 * What the icon is, apart from its colour: the same key for the same icon in any colour, and for an
 * emoji written with or without the character that asks for its emoji look (U+FE0F).
 */
export const iconKey = (icon: IconValue): string => `${icon.type}:${icon.type === 'emoji' ? icon.emoji.replace(/\uFE0F/g, '') : iconText(icon)}`

/** Whether two values are the same icon, colour aside. */
export const sameIcon = (a: IconValue | null | undefined, b: IconValue | null | undefined): boolean => !!a && !!b && iconKey(a) === iconKey(b)

/** "house-plus" → "House plus". */
export const nameLabel = (name: string): string => {
	const words = name.replace(/[-_]+/g, ' ').trim()
	return words ? words[0].toUpperCase() + words.slice(1) : name
}

/** The icon's name for a screen reader or a tooltip: "House", "Rocket", "Picture". */
export function iconLabel(icon: IconValue): string {
	if (icon.type === 'icon') return nameLabel(icon.name.slice(icon.name.indexOf(':') + 1))
	if (icon.type === 'emoji') return icon.label ?? icon.emoji
	return icon.title || 'Image'
}
