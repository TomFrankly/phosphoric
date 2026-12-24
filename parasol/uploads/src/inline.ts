/**
 * A picture kept inside the document itself, as a `data:` URL: what a picker does with an uploaded
 * picture when the app has nowhere to store files (no `onupload`). An object URL would be gone
 * after a reload; a data URL is saved with the page.
 *
 * Only a raster picture, read from its bytes (never its name or the type it came with): PNG, JPEG,
 * GIF, WebP, AVIF, BMP or ICO. Never an SVG, which is text that can carry scripts and links, or
 * anything else a browser might run. And only a small one: the URL is the file's bytes in base64,
 * a third larger, saved in the document and sent with every save of it, so a big photo would make
 * every page that shows it heavy (and fill a browser's few megabytes of local storage).
 */
import { bytesOf } from './read';
import { sniffType, type SniffedType } from './sniff';

/** The largest picture kept inline: 1 MB (1,000,000 bytes, as formatBytes and Finder count), about 1.33 MB as a data URL. */
export const INLINE_PICTURE_MAX_BYTES = 1000 * 1000;

/** The raster pictures a data URL may hold: drawn by the browser, never run. */
export const INLINE_PICTURE_TYPES: readonly SniffedType[] = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/bmp', 'image/x-icon'];

/**
 * `blob` as a `data:` URL typed by what its bytes are, or null when it isn't a raster picture (an
 * SVG, a page, a file named `.png` that isn't one) or is over `maxBytes`. Check files with
 * `takeFiles({ kinds: ['image'], maxBytes })` first, which says why one is turned away; this checks
 * again, so a data URL is never made of anything else.
 */
export async function pictureDataUrl(blob: Blob, maxBytes = INLINE_PICTURE_MAX_BYTES): Promise<string | null> {
	if (!blob.size || blob.size > maxBytes) return null;
	const bytes = await bytesOf(blob);
	const type = sniffType(bytes);
	if (!type || !INLINE_PICTURE_TYPES.includes(type)) return null;
	let binary = '';
	for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return `data:${type};base64,${btoa(binary)}`;
}
