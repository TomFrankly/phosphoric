/**
 * What you can do with an icon in the IconPicker's menu (right-click, ⇧F10), beside what
 * SourceBrowser adds for every picker (Look closer, Select, "Open on Lucide", Copy attribution)
 * and what each source adds for its own (Recent: Remove from Recent). An app adds its own for
 * every IconPicker once, at its root, the way it sets the sources:
 *
 *   setIconActions([{ id: 'app.useForAll', label: 'Use for every page', icon: 'lucide:files', section: 'more', run: (it) => setAll(it.value) }])
 *
 * and one picker can add more with its `actions`.
 */
import { buildIcon, loadIcon } from '@iconify/svelte'
import { copyText, openLink, type ItemAction } from '../source-browser/actions'
import type { IconItem } from './sources'

/**
 * An icon from a set as an SVG file's text, 24 high: in `color` (any CSS colour) when given, else
 * `currentColor`, so it takes the colour of the text it's put in. Null when the icon can't be had.
 */
export async function iconSvg(name: string, color?: string): Promise<string | null> {
	try {
		const data = await loadIcon(name)
		const built = buildIcon(data, { height: 24 })
		const attrs = Object.entries({ xmlns: 'http://www.w3.org/2000/svg', ...built.attributes })
			.map(([k, v]) => `${k}="${String(v)}"`)
			.join(' ')
		const body = color ? built.body.replace(/currentColor/g, color) : built.body
		return `<svg ${attrs}>${body}</svg>`
	} catch {
		return null
	}
}

/** The IconPicker's own: copy the icon's name, its SVG, the emoji, a picture's address; open a picture. */
export function iconActions(o: { color?: (item: IconItem) => string | undefined } = {}): ItemAction<IconItem>[] {
	return [
		{
			id: 'icon.copyName',
			label: 'Copy icon name',
			icon: 'lucide:copy',
			section: 'copy',
			when: (it) => it.value.type === 'icon',
			run: async (it, c) => {
				if (it.value.type !== 'icon') return
				c.say((await copyText(it.value.name)) ? `Copied ${it.value.name}` : 'Couldn’t copy the name')
			},
		},
		{
			id: 'icon.copySvg',
			label: 'Copy SVG',
			icon: 'lucide:code-xml',
			section: 'copy',
			when: (it) => it.value.type === 'icon',
			run: async (it, c) => {
				if (it.value.type !== 'icon') return
				const svg = await iconSvg(it.value.name, o.color?.(it))
				c.say(svg && (await copyText(svg)) ? 'SVG copied' : 'Couldn’t copy the SVG')
			},
		},
		{
			id: 'icon.copyEmoji',
			label: 'Copy emoji',
			icon: 'lucide:copy',
			section: 'copy',
			when: (it) => it.value.type === 'emoji',
			run: async (it, c) => {
				if (it.value.type !== 'emoji') return
				c.say((await copyText(it.value.emoji)) ? `Copied ${it.value.emoji}` : 'Couldn’t copy the emoji')
			},
		},
		{
			id: 'icon.copyUrl',
			label: 'Copy image URL',
			icon: 'lucide:link',
			section: 'copy',
			when: (it) => it.value.type === 'picture' && /^(https:|\/(?!\/))/.test(it.value.src),
			run: async (it, c) => {
				if (it.value.type !== 'picture') return
				const url = new URL(it.value.src, location.href).href
				c.say((await copyText(url)) ? 'Image URL copied' : 'Couldn’t copy the address')
			},
		},
		{
			id: 'icon.openImage',
			label: 'Open image in new tab',
			icon: 'lucide:external-link',
			section: 'open',
			when: (it) => it.value.type === 'picture' && /^https:/.test(it.value.src),
			run: (it) => void (it.value.type === 'picture' && openLink(it.value.src)),
		},
	]
}

let appActions: ItemAction<IconItem>[] = []

/** Actions the app adds to every IconPicker's menu, set once at its root. */
export function setIconActions(actions: ItemAction<IconItem>[]): void {
	appActions = [...actions]
}

/** The app's own IconPicker actions (`setIconActions`). */
export const appIconActions = (): ItemAction<IconItem>[] => appActions
