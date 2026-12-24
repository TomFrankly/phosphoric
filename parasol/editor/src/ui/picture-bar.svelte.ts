/**
 * A picture's bar in the page editor: PictureBar.svelte (the kit's ActionBar with Caption,
 * Alt text and Download, and the alt text flyout), mounted into the frame the media extension's
 * PictureView draws, when PageEditor's `pictureBar` is on (ui/views.ts). It loads with the first
 * picture shown, apart from the page: the bar only shows on hover or focus.
 */
import { mount, unmount } from 'svelte';
import type { PictureControl, PictureDress, PictureLook } from '../extensions/media';
import { lazy } from '@parasolui/ui/lazy';
import { setBlockActions, type BlockActions } from './block-actions';

/** The bar's code. */
export const pictureBarCode = lazy(() => import('./PictureBar.svelte'), 'The image’s bar', { pick: (m) => m.default });

export const pictureBar: NonNullable<PictureDress['bar']> = (frame: HTMLElement, control: PictureControl) => {
	const props = $state<{ look: PictureLook; control: PictureControl; anchor: HTMLElement }>({ look: control.look(), control, anchor: frame });
	let drawn: BlockActions | null = null;
	let gone = false;
	const draw = (PictureBar: NonNullable<typeof pictureBarCode.current>): BlockActions => {
		const bar = mount(PictureBar, { target: frame, props });
		setBlockActions(frame, bar);
		// Its events are its own, not the editor's (PictureView.stopEvent).
		frame.querySelector('.parasol-action-bar')?.setAttribute('data-picture-bar', '');
		return bar;
	};
	if (pictureBarCode.current) drawn = draw(pictureBarCode.current);
	else pictureBarCode.load().then((PictureBar): void => {
		if (!gone) drawn = draw(PictureBar);
	}, (err) => console.error("The picture's bar didn't load", err));
	return {
		update: (look) => {
			const now = props.look;
			if ((Object.keys(look) as (keyof PictureLook)[]).some((k) => now[k] !== look[k])) props.look = look;
		},
		destroy: () => {
			gone = true;
			if (drawn) void unmount(drawn);
		},
	};
};
