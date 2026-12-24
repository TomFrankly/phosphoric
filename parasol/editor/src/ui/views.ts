/**
 * The page's node views that need the UI kit: a picture (the media extension's view) that a
 * double-click opens in the kit's lightbox (rule 96), its controls' tooltips, the mention chip
 * (mention-view.ts), the page block (page-view.ts) and a callout's kind menu (callout-head.svelte.ts).
 * The `pageViews` extension adds them to an editor; without it pictures have no lightbox or
 * tooltips, mentions are plain chips and a click on a callout's kind steps to the next kind.
 *
 * ImageView dresses the media extension's PictureView, so extensions load without Svelte.
 */
import type { Node } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import { lightbox } from '@parasolui/ui/lightbox';
import { shellTooltip } from '@parasolui/ui/desktop';
import type { Extension } from '../core/extension';
import { CalloutView } from '../extensions/callout';
import { defaults, type MediaPaths } from '../core/services';
import { EmbedView, PictureView } from '../extensions/media';
import { MentionView } from './mention-view';
import { PageView } from './page-view';
import { calloutMenuHead } from './callout-head.svelte';
import { pictureBar } from './picture-bar.svelte';
import { viewPicture } from './view-picture';
import { embedBar } from './embed-bar.svelte';

declare module '../core/options' {
	interface EditorOptions {
		/**
		 * A picture's bar: the kit's ActionBar with Caption, Expand, Link, Copy image and Download
		 * and a ⋯ menu (Alt text, Duplicate, Delete), in place of the lone Caption button; and a
		 * video page's, with Caption, Open in YouTube and a ⋯ menu (Copy link, Duplicate, Delete).
		 * Off by default.
		 */
		pictureBar?: boolean;
	}
}

/** A finger's tap opens a picture on the whole screen, and leaves the caret and the keyboard alone. Holding it is touch-hold.ts's. */
function tapOpens(img: HTMLImageElement): () => void {
	const TAP_MS = 300;
	const SLOP = 10;
	let from: { x: number; y: number; at: number } | null = null;
	const down = (e: TouchEvent): void => {
		from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp } : null;
	};
	const up = (e: TouchEvent) => {
		const { clientX, clientY } = e.changedTouches[0];
		const tap = from && e.timeStamp - from.at < TAP_MS && Math.hypot(clientX - from.x, clientY - from.y) < SLOP;
		from = null;
		if (!tap || !img.naturalWidth || !e.cancelable) return;
		// No click: it would put the caret here, and the keyboard over the picture.
		e.preventDefault();
		if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
		viewPicture(img);
	};
	img.addEventListener('touchstart', down, { passive: true });
	img.addEventListener('touchend', up);
	return () => {
		img.removeEventListener('touchstart', down);
		img.removeEventListener('touchend', up);
	};
}

/**
 * A picture (the media extension's view) that a double-click opens in the kit's lightbox, with
 * tooltips on its controls; with `bar`, the picture's bar (picture-bar.svelte.ts) in place of the
 * lone Caption button.
 */
export class ImageView extends PictureView {
	constructor(node: Node, view: EditorView, getPos: () => number | undefined, paths: MediaPaths = defaults.mediaPaths, bar = false) {
		super(node, view, getPos, paths, {
			picture: (img: HTMLImageElement): (() => void) => {
				const double = lightbox()(img);
				const tap = tapOpens(img);
				return (): void => {
					if (typeof double === 'function') double();
					tap();
				};
			},
			tip: (el, text) => shellTooltip({ text })(el),
			...(bar && { bar: pictureBar }),
		});
	}
}

export const pageViews: Extension = {
	name: 'page-views',
	requires: ['media', 'mention'],
	nodeViews: ({ schema, services, options }) => ({
		image: (node, view, getPos) => new ImageView(node, view, getPos, services.mediaPaths, !!options.pictureBar),
		// A video page with a caption and its bar, where pictures have theirs.
		...(options.pictureBar && schema.nodes.embed && { embed: (node: Node, view: EditorView, getPos: () => number | undefined) => new EmbedView(node, services.embeds, services.playback, services.mediaPaths, { view, getPos, bar: embedBar }) }),
		mention: (node) => new MentionView(node, services.mentions),
		// A page block, where the editor has them (extensions/page): its page's icon and title, live.
		...(schema.nodes.page && { page: (node: Node) => new PageView(node, services.pages, services.mediaPaths) }),
		// A callout, where the editor has them (extensions/callout): its kind changes from the kit's menu.
		...(schema.nodes.callout && { callout: (node: Node, view: EditorView, getPos: () => number | undefined) => new CalloutView(node, view, getPos, calloutMenuHead) }),
	}),
};
