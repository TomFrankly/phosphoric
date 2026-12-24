/** The rich-text guide's example: pictures from other sites, loaded through the app's own server. */
// #region paths
import { isClipUrl, type MediaPaths } from '@parasolui/editor/schema';

/** The app's own route, which fetches a picture from another site and sends it on. */
const ROUTE = '/api/picture';

/** The full address, when it's an http(s) one on another host. `//example.com/a.png` is one too. */
function elsewhere(src: string): string | null {
	if (!URL.canParse(src, location.href)) return null;
	const { protocol, host, href } = new URL(src, location.href);
	return /^https?:$/.test(protocol) && host !== location.host ? href : null;
}

export const mediaPaths: MediaPaths = {
	// What the page stores, as the address the browser loads.
	url: (src) => {
		const other = elsewhere(src);
		// The app's own files, data: and blob: addresses load as they are, and so do clips: the route sends pictures only.
		if (!other || isClipUrl(src)) return src;
		return `${ROUTE}?url=${encodeURIComponent(other)}`;
	},
	// The other way: a copied picture is stored by its own address, not the route's.
	path: (url) => {
		if (!URL.canParse(url, location.href)) return url;
		const { host, pathname, searchParams } = new URL(url, location.href);
		const src = host === location.host && pathname === ROUTE ? searchParams.get('url') : null;
		return (src && elsewhere(src)) || url;
	},
};
// #endregion
