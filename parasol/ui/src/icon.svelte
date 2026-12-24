<!--
  Icons for shadcn components. Upstream shadcn-svelte imports @lucide/svelte; the kit draws
  every icon through here, by Iconify name, so an app can ship its icons with it.
  The app supplies the set (icons.ts): `#app-icons` loads its icon data (an extension can alias
  it to its own icon module, so the popup never fetches one), and its names type `name` (IconName). A name that arrives as data (a flow's icon,
  a plugin's, a user's pick, a tabler: name) is a plain string, so it can't be checked by `tsc`;
  the extension's app-icons.test.ts fails on any quoted 'lucide:*' name missing from its bundle.
  Iconify's width, height, color and style pass through to the <svg>.
  A bundled icon is drawn here, as the same <svg> Iconify's component would draw from the same
  props, whatever data-*, aria-* or other attributes it's given: that component costs its own
  effects and block anchors per icon, and re-spreads its attributes whenever a prop is read again.
  An icon still to fetch, one whose body has ids, or one given one of Iconify's own settings (flip,
  rotate, inline, mode) goes to Iconify's component, as does a name not in `prefix:name` form
  given attributes.
  Brand marks (simple-icons:) fill their whole 24 box, while Lucide strokes keep a 2px margin, so
  a brand mark beside Lucide icons looks too big: it is drawn at 85% to match their weight.
-->
<script lang="ts" module>
	import { buildIcon, getIcon, type IconifyIcon } from '@iconify/svelte'

	/** A bundled icon as ParasolIcon's own <svg> draws it: Iconify's classes, size, viewBox and body, and its data to size it again. */
	type BuiltIcon = { classes: string; width: string; height: string; viewBox: string; body: string; data: IconifyIcon }

	const built = new Map<string, BuiltIcon>()

	/** Props Iconify's component reads as settings (render mode, flip, rotate, inline, its load callback): an icon given one is left to it. */
	const ICONIFY_SETTINGS = new Set(['icon', 'mode', 'ssr', 'onLoad', 'inline', 'flip', 'hFlip', 'vFlip', 'rotate'])

	const leftToIconify = (key: string) => ICONIFY_SETTINGS.has(key) || key.startsWith('on:')

	/** A `prefix:name` name, whose classes builtIcon makes as Iconify does; other forms (`prefix-name`, `@provider:…`) are left to Iconify. */
	const prefixName = (name: string) => !name.startsWith('@') && name.indexOf(':') !== -1 && name.indexOf(':') === name.lastIndexOf(':')

	/** The <svg>'s class as Iconify makes it: the caller's class only if it's a string. */
	const svgClass = (klass: unknown, icon: BuiltIcon) => (typeof klass === 'string' ? `${klass} ${icon.classes}`.trim() : icon.classes)

	/** A width or height Iconify sizes the icon by (a non-empty string or nonzero number), else null for the icon's own. */
	const sizeOf = (value: unknown) => (value === null || (value && (typeof value === 'string' || typeof value === 'number')) ? value : null) as string | number | null

	/**
	 * The <svg>'s attributes for `icon` given the props Iconify's component would get, as its render
	 * makes them: `color` joins `style`, `width`/`height` size it (the other side follows the icon's
	 * aspect), `aria-hidden` stays unless it's given as something other than true, and every other
	 * defined prop is an attribute.
	 */
	function svgAttributes(icon: BuiltIcon, props: Record<string, unknown>): Record<string, unknown> {
		const attrs: Record<string, unknown> = { xmlns: 'http://www.w3.org/2000/svg', 'aria-hidden': true, role: 'img' }
		let style = typeof props.style === 'string' ? props.style : ''
		for (const [key, value] of Object.entries(props)) {
			if (value === undefined || key === 'style' || key === 'width' || key === 'height') continue
			if (key === 'color') style += `${style.length > 0 && style.trim().slice(-1) !== ';' ? ';' : ''}color: ${value}; `
			else if (key === 'aria-hidden' || key === 'ariaHidden') {
				if (value !== true && value !== 'true') delete attrs['aria-hidden']
			} else attrs[key] = value
		}
		const width = sizeOf(props.width)
		const height = sizeOf(props.height)
		Object.assign(attrs, width === null && height === null ? { width: icon.width, height: icon.height, viewBox: icon.viewBox } : buildIcon(icon.data, { width, height }).attributes)
		if (style !== '') attrs.style = style
		return attrs
	}

	/**
	 * The icon `name` ready to draw, once its data is loaded (bundled with the app, or fetched
	 * earlier), else null and ParasolIcon leaves it to Iconify's component, which fetches it. Built once
	 * per name. An icon whose body has ids (a gradient, a mask) or xlink references is left to
	 * Iconify too, which makes the ids unique per copy and adds the xlink namespace.
	 */
	function builtIcon(name: string): BuiltIcon | null {
		const hit = built.get(name)
		if (hit) return hit
		const data = getIcon(name)
		if (!data || data.body.includes('id=') || data.body.includes('xlink:')) return null
		const out = buildIcon(data)
		const prefix = name.includes(':') ? name.slice(0, name.indexOf(':')) : ''
		const icon: BuiltIcon = {
			classes: prefix ? `iconify iconify--${prefix}` : 'iconify',
			width: String(out.attributes.width),
			height: String(out.attributes.height),
			viewBox: out.attributes.viewBox,
			body: out.body,
			data,
		}
		built.set(name, icon)
		return icon
	}
</script>

<script lang="ts">
	import Icon from '@iconify/svelte'
	import '#app-icons'
	import type { IconName } from './icons'

	let {
		name,
		class: className = '',
		label,
		...rest
	}: {
		/** The icon's Iconify name, `prefix:name` ("lucide:folder"). */
		name: IconName | (string & {})
		/** Classes added to the <svg>. */
		class?: string
		/**
		 * What the icon stands for, when nothing beside it says so: a screen reader reads it as an
		 * image with this name (role="img", aria-label). Without it the icon is hidden from them.
		 */
		label?: string
		/** The icon's width (px, or a CSS length as a string); the height follows its shape unless set. Default: the icon's own. */
		width?: string | number
		/** The icon's height (px, or a CSS length as a string); the width follows its shape unless set. Default: the icon's own. */
		height?: string | number
		/** The icon's color, added to its style. */
		color?: string
		/** Inline styles for the <svg>. */
		style?: string
		/** Passed to the <svg>, e.g. data-icon="inline-start" for Button padding. */
		[attr: `data-${string}` | `aria-${string}`]: string | undefined
	} = $props()

	const klass = $derived(name.startsWith('simple-icons:') ? `${className} parasol-brand-icon`.trim() : className)
	const passed = $derived(Object.keys(rest))
	const fast = $derived(passed.length && (passed.some(leftToIconify) || !prefixName(name)) ? null : builtIcon(name))
	const attrs = $derived(fast && passed.length ? svgAttributes(fast, { class: klass, 'aria-hidden': label ? false : 'true', 'aria-label': label, ...rest }) : null)
</script>

<!-- With nothing passed through, the attributes are plain strings, the cheapest for a list to redraw. -->
{#if attrs && fast}
	<svg {...attrs} class={svgClass(klass, fast)}>{@html fast.body}</svg>
{:else if fast}
	<svg xmlns="http://www.w3.org/2000/svg" aria-hidden={label ? undefined : 'true'} aria-label={label} role="img" class={`${klass} ${fast.classes}`.trim()} width={fast.width} height={fast.height} viewBox={fast.viewBox}>{@html fast.body}</svg>
{:else}
	<Icon icon={name} class={klass} aria-hidden={label ? false : 'true'} aria-label={label} {...rest} />
{/if}

<style>
	:global(.parasol-brand-icon) {
		scale: 0.85;
	}
</style>
