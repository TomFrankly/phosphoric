import { openLightbox } from '@parasolui/ui/lightbox';
import { downloadPicture, pictureHost } from '@parasolui/ui/picture';

/** A picture on the whole screen: the shell's own viewer where the app has one, else the lightbox. */
export function viewPicture(img: HTMLImageElement, file = img.src): void {
	const host = pictureHost();
	if (host?.view) host.view(img, () => void downloadPicture({ src: file, title: img.alt }));
	else openLightbox(img);
}
