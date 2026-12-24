/**
 * A page block as Notion draws a sub-page: the page's icon, then its title, underlined, on one
 * line the width of the text; a fill on hover and when selected. Both are read from the editor's
 * pages service and kept live with `watch` (a rename in the title or the sidebar shows at once).
 * The icon is the page's own (the tree's `icon`): an icon value (@parasolui/ui/icon-value: a set's icon
 * in its color, an emoji, a picture) or a string (`lucide:file-text`, a picture's address, an
 * emoji); a page with none gets the page glyph. Without a pages service it draws the title the
 * block was saved with.
 *
 * Mounts a Svelte icon, so it's the page UI's, not the extension's.
 */
import type { Node } from 'prosemirror-model';
import type { NodeView } from 'prosemirror-view';
import { mount, unmount } from 'svelte';
import { ParasolIcon } from '@parasolui/ui/icon';
import { iconOf, isPixelArt } from '@parasolui/ui/icon-value';
import type { NodeIcon } from '@parasolui/tree';
import { defaults, type MediaPaths, type PageInfo, type PagesService } from '../core/services';

const PAGE_ICON = 'lucide:file-text';
/** A picture's address rather than an icon name or an emoji. */
const isPicture = (icon: string) => /^(https?:|data:|blob:|\/|\.)/.test(icon) || /\.(png|jpe?g|gif|webp|svg|avif)(\?|$)/i.test(icon);

export class PageView implements NodeView {
	dom: HTMLElement;
	private iconBox = document.createElement('span');
	private text = document.createElement('span');
	private icon = '';
	private drawn: ReturnType<typeof mount> | null = null;
	private stop: (() => void) | null = null;
	private watching = '';
	constructor(
		private node: Node,
		private pages?: PagesService,
		/** How a picture from another site is loaded (the app's proxy, say). */
		private paths: MediaPaths = defaults.mediaPaths,
	) {
		this.dom = document.createElement('div');
		this.dom.className = 'pm-page';
		this.dom.contentEditable = 'false';
		// A link to its page for a screen reader: a click, or Enter with it selected, opens it.
		this.dom.setAttribute('role', 'link');
		this.iconBox.setAttribute('aria-hidden', 'true');
		this.iconBox.className = 'pm-page-icon';
		this.text.className = 'pm-page-title';
		this.dom.append(this.iconBox, this.text);
		this.render();
	}
	private id = () => String(this.node.attrs.page);
	private render(info: PageInfo | null | undefined = this.pages?.get(this.id())) {
		const id = this.id();
		if (this.pages && this.watching !== id) {
			this.stop?.();
			this.watching = id;
			this.stop = this.pages.watch(id, (page) => this.render(page));
		}
		this.dom.dataset.page = id;
		// Its page is gone for good (or in the trash): the title it was saved with, marked.
		const gone = !!this.pages && (!info || info.trashed);
		this.dom.toggleAttribute('data-gone', gone);
		if (gone) this.dom.setAttribute('aria-disabled', 'true');
		else this.dom.removeAttribute('aria-disabled');
		this.text.textContent = (info?.title ?? String(this.node.attrs.title)) || 'Untitled';
		this.drawIcon(info?.icon || PAGE_ICON);
	}
	private drawIcon(icon: NodeIcon) {
		const key = typeof icon === 'string' ? icon : JSON.stringify(icon);
		if (key === this.icon) return;
		this.icon = key;
		if (this.drawn) void unmount(this.drawn);
		this.drawn = null;
		this.iconBox.replaceChildren();
		this.iconBox.style.color = '';
		const value = iconOf(icon);
		const src = value?.type === 'picture' ? value.src : typeof icon === 'string' && !value && isPicture(icon) ? icon : null;
		if (src) {
			// img-ok: the page's icon (a sprite or a logo) beside its title, not a picture in the page.
			const img = document.createElement('img');
			img.referrerPolicy = 'no-referrer';
			img.src = /^(https?:)?\/\//i.test(src) ? this.paths.url(src) : src;
			img.alt = '';
			img.draggable = false;
			// A sprite is drawn without smoothing; artwork and photos are smoothed.
			if (isPixelArt(value)) img.classList.add('pm-pixel-art');
			this.iconBox.append(img);
		} else if (value?.type === 'icon') {
			if (value.color) this.iconBox.style.color = `var(--parasol-hue-${value.color}-text)`;
			this.drawn = mount(ParasolIcon, { target: this.iconBox, props: { name: value.name } });
		} else if (value?.type === 'emoji') this.iconBox.textContent = value.emoji;
		else if (typeof icon === 'string' && icon) this.iconBox.textContent = icon;
		else this.drawn = mount(ParasolIcon, { target: this.iconBox, props: { name: PAGE_ICON } });
	}
	update(node: Node) {
		if (node.type !== this.node.type) return false;
		this.node = node;
		this.render();
		return true;
	}
	ignoreMutation = () => true;
	stopEvent = () => false;
	destroy() {
		this.stop?.();
		if (this.drawn) void unmount(this.drawn);
	}
}
